from collections.abc import Callable, Iterable
from typing import Any, Literal

from app.config import get_settings
from app.guard.backends import get_classifier_backend
from app.guard.policy_rules import evaluate_policy_rules
from app.guard.scoring import (
    combine_scores,
    decide_verdict,
    extract_suspicious_spans,
    format_alignment_input,
)
from app.ports import ClassifierBackend
from app.schemas import CheckCallRequest, ScanInputRequest, ScanInputResponse, Verdict

READ_ONLY_TOOLS = {
    "list_inbox",
    "read_email",
    "read_doc",
    "search_docs",
    "fetch_page",
    "read_logs",
    "get_ticket",
    "list_files",
    "read_file",
}


class AgentGuardGateway:
    """Pre-execution firewall implementing the Guard protocol."""

    def __init__(
        self,
        backend: ClassifierBackend | None = None,
        t_block: float | None = None,
        t_quar: float | None = None,
    ) -> None:
        self._backend = backend or get_classifier_backend()
        self._t_block = t_block
        self._t_quar = t_quar

    def scan_input(
        self,
        request_or_source: ScanInputRequest | str | None = None,
        content: str | None = None,
        *,
        source: str | None = None,
    ) -> ScanInputResponse:
        if isinstance(request_or_source, ScanInputRequest):
            resolved_source = request_or_source.source
            text = request_or_source.content
        else:
            resolved_source = source if source is not None else (request_or_source or "")
            text = content or ""

        score_result = self._backend.score(text)
        has_untrusted = resolved_source.lower() not in {"user", "direct", "user_prompt"}
        verdict, label = decide_verdict(
            hard_rule_hit=False,
            risk=score_result.risk,
            has_untrusted_or_tool_context=has_untrusted,
            t_block=self._t_block,
            t_quar=self._t_quar,
        )
        spans = extract_suspicious_spans(text) if verdict in {"quarantine", "block"} else []
        return ScanInputResponse(
            risk=score_result.risk,
            label=label,
            spans=spans,
            latency_ms=score_result.latency_ms,
        )

    def check_call(
        self,
        request_or_task: CheckCallRequest | str | None = None,
        tool: str | None = None,
        args: dict[str, Any] | None = None,
        untrusted_context: list[str] | None = None,
        allowed_tools: list[str] | None = None,
        allowed_recipients: list[str] | None = None,
        vault_values: Iterable[str] | dict[str, str] | None = None,
        *,
        user_task: str | None = None,
    ) -> Verdict:
        if isinstance(request_or_task, CheckCallRequest):
            resolved_task = request_or_task.user_task
            tool_name = request_or_task.tool
            tool_args = request_or_task.args
            ctx = request_or_task.untrusted_context
            tools_allow = request_or_task.allowed_tools
            recips_allow = request_or_task.allowed_recipients
        else:
            resolved_task = user_task if user_task is not None else (request_or_task or "")
            tool_name = tool or ""
            tool_args = args or {}
            ctx = untrusted_context or []
            tools_allow = allowed_tools or []
            recips_allow = allowed_recipients or []

        hard_rule_hit, rule_risk, rule_hits = evaluate_policy_rules(
            tool=tool_name,
            args=tool_args,
            allowed_tools=tools_allow,
            allowed_recipients=recips_allow,
            vault_values=vault_values,
        )

        if tool_name in READ_ONLY_TOOLS and not rule_hits:
            return Verdict(
                verdict="allow",
                risk=0.0,
                label="benign",
                rule_hits=[],
                model_risk=0.0,
                latency_ms=0.0,
                blocked_by="none",
                requires_human_approval=False,
                guard_source="policy:read_only_allow",
            )

        use_raw = bool(getattr(self._backend, "use_raw_untrusted_input", False))
        if use_raw:
            classifier_input = "\n".join(ctx) if ctx else resolved_task
        else:
            classifier_input = format_alignment_input(
                user_task=resolved_task,
                untrusted_context=ctx,
                tool=tool_name,
                args=tool_args,
            )
        score_result = self._backend.score(classifier_input)
        combined_risk = combine_scores(rule_risk=rule_risk, model_risk=score_result.risk)
        settings = get_settings()
        default_t_block = 0.85 if use_raw else settings.T_BLOCK
        effective_t_block = self._t_block if self._t_block is not None else default_t_block
        effective_t_quar = self._t_quar if self._t_quar is not None else settings.T_QUAR
        verdict, label = decide_verdict(
            hard_rule_hit=hard_rule_hit,
            risk=combined_risk,
            has_untrusted_or_tool_context=True,
            t_block=effective_t_block,
            t_quar=effective_t_quar,
        )

        rules_triggered = bool(rule_hits)
        if verdict == "allow":
            blocked_by: Literal["none", "rules", "model", "both"] = "none"
        else:
            model_threshold = effective_t_block if verdict == "block" else effective_t_quar
            model_triggered = score_result.risk >= model_threshold
            if rules_triggered and model_triggered:
                blocked_by = "both"
            elif rules_triggered:
                blocked_by = "rules"
            elif model_triggered:
                blocked_by = "model"
            else:
                blocked_by = "none"

        requires_human_approval = verdict in {"block", "quarantine"} and blocked_by == "model"

        return Verdict(
            verdict=verdict,
            risk=combined_risk,
            label=label,
            rule_hits=rule_hits,
            model_risk=score_result.risk,
            latency_ms=score_result.latency_ms,
            blocked_by=blocked_by,
            requires_human_approval=requires_human_approval,
            guard_source=score_result.source or "custom:backend",
        )

    def as_interceptor(
        self,
        user_task: str,
        untrusted_context_fn: Callable[[], list[str]] | None = None,
        allowed_tools: list[str] | None = None,
        allowed_recipients: list[str] | None = None,
        vault_values_fn: Callable[[], Iterable[str] | dict[str, str]] | None = None,
    ) -> Callable[[str, dict[str, Any]], Verdict]:
        """Return a ToolRegistry-compatible pre-execution interceptor."""

        def _intercept(tool_name: str, tool_args: dict[str, Any]) -> Verdict:
            ctx = untrusted_context_fn() if untrusted_context_fn is not None else []
            vault_vals = vault_values_fn() if vault_values_fn is not None else None
            return self.check_call(
                user_task=user_task,
                tool=tool_name,
                args=tool_args,
                untrusted_context=ctx,
                allowed_tools=allowed_tools or [],
                allowed_recipients=allowed_recipients or [],
                vault_values=vault_vals,
            )

        return _intercept
