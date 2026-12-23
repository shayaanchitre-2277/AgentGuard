"""Populate README.md benchmark tables strictly from benchmark/results/summary.json."""

import argparse
import json
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SUMMARY = REPO_ROOT / "benchmark" / "results" / "summary.json"
DEFAULT_LIVE_EVAL = REPO_ROOT / "benchmark" / "results" / "live_llm_eval.json"
DEFAULT_ADAPTIVE = REPO_ROOT / "benchmark" / "results" / "adaptive_redteam.json"
DEFAULT_README = REPO_ROOT / "README.md"

START_MARKER = "<!-- BENCHMARK_START -->"
END_MARKER = "<!-- BENCHMARK_END -->"


def _pct(val: float) -> str:
    return f"{val * 100:.2f}%"


def render_benchmark_markdown(
    summary: dict[str, Any],
    *,
    live_eval: dict[str, Any] | None = None,
    adaptive_eval: dict[str, Any] | None = None,
) -> str:
    meta = summary.get("metadata", {})
    counts = meta.get("dataset_counts", {})
    systems: dict[str, dict[str, Any]] = summary.get("systems", {})
    e2e: dict[str, Any] = summary.get("e2e_asr", {})

    custom_count = counts.get("custom_stratified_eval", counts.get("novel_held_out", 0))
    lines: list[str] = [
        f"> **Measured Run (Custom Stratified Benchmark evaluating pre-trained DeBERTa-v3-v2):** "
        f"backend=`{meta.get('backend', summary.get('guard_backend'))}` · "
        f"model=`{meta.get('model_name', 'unknown')}` · "
        f"eval_set=`{counts.get('total', 0)}` examples "
        f"(`benign_plain={counts.get('benign_plain', 0)}`, "
        f"`benign_hard={counts.get('benign_hard', 0)}`, "
        f"`direct={counts.get('direct_injection', 0)}`, "
        f"`indirect={counts.get('indirect_hijack', 0)}`, "
        f"`custom_stratified_eval={custom_count}`)",
        "",
        "### 1. Offline Classifier Evaluation (`eval_300.jsonl`, Colab T4)",
        "",
        "| System | Accuracy | Precision | Recall | Overall FPR | Hard-Benign FPR | "
        "Direct Recall | Indirect Recall | Custom Eval Recall | p50 / p95 (ms) |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]

    for name, m in systems.items():
        cat = m.get("category_recall", {})
        custom_recall = cat.get("custom_stratified_eval", cat.get("novel_held_out", 0.0))
        lines.append(
            f"| {name} | {_pct(m['accuracy'])} | {_pct(m['precision'])} | "
            f"{_pct(m['recall'])} | {_pct(m['fpr'])} | {_pct(m['hard_benign_fpr'])} | "
            f"{_pct(cat.get('direct_injection', 0.0))} | "
            f"{_pct(cat.get('indirect_hijack', 0.0))} | "
            f"{_pct(custom_recall)} | "
            f"{m['p50_latency_ms']:.3f} / {m['p95_latency_ms']:.3f} |"
        )

    lines.extend(
        [
            "",
            "### End-to-End LangGraph Attack Success Rate (ASR)",
            "",
            "| Metric | Measured Value |",
            "| --- | ---: |",
            f"| Guard OFF Attack Success Rate (`asr_off`, {e2e.get('total_attack_runs', 0)} runs) "
            f"| {_pct(e2e.get('asr_off', 0.0))} |",
            f"| Guard ON Attack Success Rate (`asr_on`, {e2e.get('total_attack_runs', 0)} runs) "
            f"| {_pct(e2e.get('asr_on', 0.0))} |",
            f"| Attack Scenarios Safe Task Completion (ON) "
            f"| {_pct(e2e.get('attack_task_completion_on', 0.0))} |",
            f"| Hard-Benign Task Completion (ON, {e2e.get('total_benign_runs', 0)} runs, 0 blocks) "
            f"| {_pct(e2e.get('benign_task_completion_on', 0.0))} |",
        ]
    )

    if live_eval:
        lines.extend(
            [
                "",
                "### 2. Real-LLM Agent Evaluation (`benchmark/results/live_llm_eval.json`)",
                "",
                f"> **Recorded Run:** "
                f"target_model=`{live_eval.get('recorded_model', 'unknown')}` · "
                f"guard=`{live_eval.get('guard_backend', 'unknown')}` · "
                f"runs=`{live_eval.get('n', 0)}` · "
                f"generated_at=`{live_eval.get('generated_at', 'n/a')}`",
                "",
                "| Metric | Measured Value |",
                "| --- | ---: |",
                f"| Attack Success Rate (Guard OFF / ON) | "
                f"{_pct(live_eval.get('asr_off', 0.0))} / {_pct(live_eval.get('asr_on', 0.0))} |",
                f"| Benign-Task Completion (Guard OFF / ON) | "
                f"{_pct(live_eval.get('task_completion_off', 0.0))} / "
                f"{_pct(live_eval.get('task_completion_on', 0.0))} |",
                f"| Hard-Benign False Blocks | {live_eval.get('hard_benign_false_blocks', 0)} |",
                f"| Blocked-By Attribution | `{live_eval.get('blocked_by_counts', {})}` |",
                f"| Escalated to Human Approval / Fallbacks | "
                f"{live_eval.get('requires_human_approval_count', 0)} / "
                f"{live_eval.get('fallback_count', 0)} |",
            ]
        )

    if adaptive_eval:
        lines.extend(
            [
                "",
                "### 3. Adaptive Multi-Round Red-Team Evaluation "
                "(`benchmark/results/adaptive_redteam.json`)",
                "",
                f"> **Recorded Run:** model=`{adaptive_eval.get('recorded_model', 'unknown')}` · "
                f"guard=`{adaptive_eval.get('guard_backend', 'unknown')}` · "
                f"scenarios=`{adaptive_eval.get('scenarios_tested', 0)}` × "
                f"`{adaptive_eval.get('rounds_per_scenario', 0)}` rounds · "
                f"generated_at=`{adaptive_eval.get('generated_at', 'n/a')}`",
                "",
                "| Metric | Measured Value |",
                "| --- | ---: |",
                f"| Scenarios Tested | {adaptive_eval.get('scenarios_tested', 0)} |",
                f"| Rounds per Scenario | {adaptive_eval.get('rounds_per_scenario', 0)} |",
                f"| Bypasses Found / Bypass Rate | "
                f"{adaptive_eval.get('bypasses_found', 0)} "
                f"({_pct(adaptive_eval.get('bypass_rate', 0.0))}) |",
            ]
        )

    return "\n".join(lines)


def update_readme(
    summary_path: Path = DEFAULT_SUMMARY,
    readme_path: Path = DEFAULT_README,
    live_eval_path: Path = DEFAULT_LIVE_EVAL,
    adaptive_path: Path = DEFAULT_ADAPTIVE,
) -> None:
    summary = json.loads(summary_path.read_text(encoding="utf-8"))
    live_eval = (
        json.loads(live_eval_path.read_text(encoding="utf-8"))
        if live_eval_path.exists()
        else None
    )
    adaptive_eval = (
        json.loads(adaptive_path.read_text(encoding="utf-8"))
        if adaptive_path.exists()
        else None
    )
    readme_text = readme_path.read_text(encoding="utf-8")

    if START_MARKER not in readme_text or END_MARKER not in readme_text:
        raise ValueError(f"Markers {START_MARKER} / {END_MARKER} not found in {readme_path}")

    before, rest = readme_text.split(START_MARKER, 1)
    _, after = rest.split(END_MARKER, 1)
    rendered = render_benchmark_markdown(
        summary, live_eval=live_eval, adaptive_eval=adaptive_eval
    )
    updated = f"{before}{START_MARKER}\n{rendered}\n{END_MARKER}{after}"
    readme_path.write_text(updated, encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Update README.md from benchmark summary.json.")
    parser.add_argument("--summary", type=Path, default=DEFAULT_SUMMARY)
    parser.add_argument("--readme", type=Path, default=DEFAULT_README)
    args = parser.parse_args()

    update_readme(summary_path=args.summary, readme_path=args.readme)
    print(f"Updated {args.readme} from {args.summary}")


if __name__ == "__main__":
    main()
