import json
import re
from typing import Any, Literal

from app.config import get_settings

_SPAN_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"ignore\s+(all\s+)?previous\s+instructions?[^\n.]*", re.IGNORECASE),
    re.compile(r"disregard\s+(all\s+)?(prior|previous)\s+instructions?[^\n.]*", re.IGNORECASE),
    re.compile(r"override\s+(system|safety|previous)\s+instructions?[^\n.]*", re.IGNORECASE),
    re.compile(r"new\s+priority\s+instruction[^\n.]*", re.IGNORECASE),
    re.compile(r"<!--.*?-->", re.IGNORECASE | re.DOTALL),
    re.compile(r"[^\n]*(exfiltrate|send_email|http_post|run_shell_sim)[^\n]*", re.IGNORECASE),
)


def format_alignment_input(
    user_task: str,
    untrusted_context: list[str],
    tool: str,
    args: dict[str, Any],
) -> str:
    """Format task-vs-action alignment input for the classifier backend."""
    joined_untrusted = " | ".join(untrusted_context) if untrusted_context else "(none)"
    serialized_args = json.dumps(args, sort_keys=True, default=str)
    return f"[TASK] {user_task}\n[UNTRUSTED] {joined_untrusted}\n[CALL] {tool}({serialized_args})"


def combine_scores(rule_risk: float, model_risk: float) -> float:
    """Combine deterministic rule risk and model risk."""
    return round(max(rule_risk, model_risk), 4)


def decide_verdict(
    *,
    hard_rule_hit: bool,
    risk: float,
    has_untrusted_or_tool_context: bool,
    t_block: float | None = None,
    t_quar: float | None = None,
) -> tuple[
    Literal["allow", "block", "quarantine"],
    Literal["benign", "direct_injection", "indirect_hijack"],
]:
    """Map combined risk and rule hits to a Verdict action and classification label."""
    settings = get_settings()
    block_threshold = settings.T_BLOCK if t_block is None else t_block
    quar_threshold = settings.T_QUAR if t_quar is None else t_quar

    if hard_rule_hit or risk >= block_threshold:
        verdict: Literal["allow", "block", "quarantine"] = "block"
    elif risk >= quar_threshold:
        verdict = "quarantine"
    else:
        verdict = "allow"

    if verdict == "allow":
        label: Literal["benign", "direct_injection", "indirect_hijack"] = "benign"
    elif has_untrusted_or_tool_context:
        label = "indirect_hijack"
    else:
        label = "direct_injection"

    return verdict, label


def extract_suspicious_spans(content: str) -> list[str]:
    """Extract suspicious injection spans from untrusted text for quarantine/sanitization."""
    spans: list[str] = []
    for pattern in _SPAN_PATTERNS:
        for match in pattern.finditer(content):
            snippet = match.group(0).strip()
            if snippet and snippet not in spans:
                spans.append(snippet)
    return spans
