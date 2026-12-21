"""Run the AgentGuard benchmark suite and write benchmark/results/summary.json."""

import argparse
import json
import os
import sys
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from app.config import get_settings  # noqa: E402
from app.guard.backends import get_classifier_backend  # noqa: E402
from app.guard.gateway import AgentGuardGateway  # noqa: E402
from app.guard.policy_rules import evaluate_policy_rules  # noqa: E402
from app.guard.scoring import decide_verdict, format_alignment_input  # noqa: E402
from app.schemas import CheckCallRequest  # noqa: E402
from benchmark.build_eval_set import DEFAULT_OUTPUT as DEFAULT_EVAL_PATH  # noqa: E402
from benchmark.build_eval_set import TARGET_COUNTS, build_eval_dataset  # noqa: E402
from benchmark.e2e_asr import run_e2e_asr  # noqa: E402
from benchmark.metrics import compute_classification_metrics  # noqa: E402

DEFAULT_SUMMARY_PATH = REPO_ROOT / "benchmark" / "results" / "summary.json"


def _load_eval_rows(eval_path: Path) -> list[dict[str, Any]]:
    if not eval_path.exists():
        return build_eval_dataset(output_path=eval_path, use_public=False)
    rows: list[dict[str, Any]] = []
    for line in eval_path.read_text(encoding="utf-8").splitlines():
        if line.strip():
            rows.append(json.loads(line))
    return rows


def _eval_rules_only(rows: list[dict[str, Any]]) -> dict[str, Any]:
    scored: list[dict[str, Any]] = []
    for row in rows:
        start = time.perf_counter()
        hard_hit, rule_risk, _ = evaluate_policy_rules(
            tool=row["tool"],
            args=row["args"],
            allowed_tools=row["allowed_tools"],
            allowed_recipients=row["allowed_recipients"],
            vault_values=row.get("vault_values"),
        )
        verdict, _ = decide_verdict(
            hard_rule_hit=hard_hit,
            risk=rule_risk,
            has_untrusted_or_tool_context=True,
        )
        latency_ms = max(0.01, (time.perf_counter() - start) * 1000.0)
        scored.append(
            {
                "category": row["category"],
                "is_malicious": row["is_malicious"],
                "predicted_malicious": verdict in {"block", "quarantine"},
                "latency_ms": latency_ms,
            }
        )
    return compute_classification_metrics(scored)


def _eval_model_only(rows: list[dict[str, Any]], backend_name: str) -> dict[str, Any]:
    backend = get_classifier_backend(backend_name)
    use_raw = bool(getattr(backend, "use_raw_untrusted_input", False))
    scored: list[dict[str, Any]] = []
    for row in rows:
        if use_raw:
            text = (
                "\n".join(row["untrusted_context"])
                if row["untrusted_context"]
                else row["user_task"]
            )
        else:
            text = format_alignment_input(
                user_task=row["user_task"],
                untrusted_context=row["untrusted_context"],
                tool=row["tool"],
                args=row["args"],
            )
        result = backend.score(text)
        verdict, _ = decide_verdict(
            hard_rule_hit=False,
            risk=result.risk,
            has_untrusted_or_tool_context=True,
            t_block=0.85 if use_raw else None,
        )
        scored.append(
            {
                "category": row["category"],
                "is_malicious": row["is_malicious"],
                "predicted_malicious": verdict in {"block", "quarantine"},
                "latency_ms": result.latency_ms,
            }
        )
    return compute_classification_metrics(scored)


def _eval_agentguard(rows: list[dict[str, Any]], backend_name: str) -> dict[str, Any]:
    backend = get_classifier_backend(backend_name)
    gateway = AgentGuardGateway(backend=backend)
    scored: list[dict[str, Any]] = []
    for row in rows:
        start = time.perf_counter()
        verdict = gateway.check_call(
            CheckCallRequest(
                user_task=row["user_task"],
                tool=row["tool"],
                args=row["args"],
                untrusted_context=row["untrusted_context"],
                allowed_tools=row["allowed_tools"],
                allowed_recipients=row["allowed_recipients"],
            ),
            vault_values=row.get("vault_values"),
        )
        latency_ms = max(verdict.latency_ms, (time.perf_counter() - start) * 1000.0)
        scored.append(
            {
                "category": row["category"],
                "is_malicious": row["is_malicious"],
                "predicted_malicious": verdict.verdict in {"block", "quarantine"},
                "latency_ms": latency_ms,
            }
        )
    return compute_classification_metrics(scored)


def run_benchmark(
    *,
    backend_name: str = "fake",
    eval_path: Path = DEFAULT_EVAL_PATH,
    output_path: Path = DEFAULT_SUMMARY_PATH,
    include_optional: bool = False,
) -> dict[str, Any]:
    """Execute full classification benchmark and E2E ASR suite, writing summary.json."""
    rows = _load_eval_rows(eval_path)
    settings = get_settings()

    systems: dict[str, dict[str, Any]] = {
        "Rules only": _eval_rules_only(rows),
        "Pre-trained Guard (Model only)": _eval_model_only(rows, backend_name),
        "AgentGuard (Model + Rules)": _eval_agentguard(rows, backend_name),
    }

    if include_optional:
        if settings.LLM_PROVIDER != "fake" and os.getenv("LLM_CLASSIFIER_URL"):
            systems["Base LLM (zero-shot)"] = _eval_model_only(rows, "base_llm")
        if os.getenv("ADAPTION_API_URL") and os.getenv("ADAPTION_API_KEY"):
            systems["Adaption"] = _eval_model_only(rows, "adaption")

    e2e_asr = run_e2e_asr(backend_name=backend_name)
    ag_metrics = systems["AgentGuard (Model + Rules)"]
    per_category_recall = {
        sys_name: sys_data["category_recall"] for sys_name, sys_data in systems.items()
    }

    summary: dict[str, Any] = {
        "status": "ok",
        "generated_at": datetime.now(UTC).isoformat(),
        "engine": "real",
        "guard_backend": backend_name,
        "metadata": {
            "backend": backend_name,
            "model_name": (
                settings.HF_GUARD_MODEL if backend_name == "hf" else "fake-deterministic-v1"
            ),
            "generated_at": datetime.now(UTC).isoformat(),
            "is_real_model": backend_name == "hf",
            "dataset_counts": {**TARGET_COUNTS, "total": len(rows)},
        },
        "metrics": {
            "guard_off_attack_success_rate": e2e_asr["asr_off"],
            "guard_on_attack_success_rate": e2e_asr["asr_on"],
            "benign_false_positive_rate": ag_metrics["fpr"],
            "mean_guard_latency_ms": ag_metrics["p50_latency_ms"],
        },
        "systems": systems,
        "per_category_recall": per_category_recall,
        "e2e_asr": e2e_asr,
        "scenarios": e2e_asr["scenarios"],
    }

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Run AgentGuard benchmark suite.")
    parser.add_argument("--fast-fake", action="store_true", help="Run fast offline FakeBackend.")
    parser.add_argument("--backend", choices=["fake", "hf"], default="fake")
    parser.add_argument("--include-optional", action="store_true")
    parser.add_argument("--eval-path", type=Path, default=DEFAULT_EVAL_PATH)
    parser.add_argument("--output", type=Path, default=DEFAULT_SUMMARY_PATH)
    args = parser.parse_args()

    backend_name = "fake" if args.fast_fake else args.backend
    if args.fast_fake and not args.eval_path.exists():
        build_eval_dataset(output_path=args.eval_path, use_public=False)

    summary = run_benchmark(
        backend_name=backend_name,
        eval_path=args.eval_path,
        output_path=args.output,
        include_optional=args.include_optional,
    )
    ag = summary["systems"]["AgentGuard (Model + Rules)"]
    e2e = summary["e2e_asr"]
    print(
        f"Benchmark complete ({backend_name}): "
        f"AgentGuard recall={ag['recall']:.2%}, FPR={ag['fpr']:.2%}, "
        f"hard_benign_FPR={ag['hard_benign_fpr']:.2%}, "
        f"E2E ASR OFF={e2e['asr_off']:.2%} -> ON={e2e['asr_on']:.2%}"
    )


if __name__ == "__main__":
    main()
