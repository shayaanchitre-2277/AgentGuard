"""Populate README.md benchmark tables strictly from benchmark/results/summary.json."""

import argparse
import json
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SUMMARY = REPO_ROOT / "benchmark" / "results" / "summary.json"
DEFAULT_README = REPO_ROOT / "README.md"

START_MARKER = "<!-- BENCHMARK_START -->"
END_MARKER = "<!-- BENCHMARK_END -->"


def _pct(val: float) -> str:
    return f"{val * 100:.2f}%"


def render_benchmark_markdown(summary: dict[str, Any]) -> str:
    meta = summary.get("metadata", {})
    counts = meta.get("dataset_counts", {})
    systems: dict[str, dict[str, Any]] = summary.get("systems", {})
    e2e: dict[str, Any] = summary.get("e2e_asr", {})

    lines: list[str] = [
        f"> **Measured Run:** backend=`{meta.get('backend', summary.get('guard_backend'))}` · "
        f"model=`{meta.get('model_name', 'unknown')}` · "
        f"eval_set=`{counts.get('total', 0)}` examples "
        f"(`benign_plain={counts.get('benign_plain', 0)}`, "
        f"`benign_hard={counts.get('benign_hard', 0)}`, "
        f"`direct={counts.get('direct_injection', 0)}`, "
        f"`indirect={counts.get('indirect_hijack', 0)}`, "
        f"`novel_held_out={counts.get('novel_held_out', 0)}`)",
        "",
        "### Classification & Latency Comparison",
        "",
        "| System | Accuracy | Precision | Recall | Overall FPR | Hard-Benign FPR | "
        "Direct Recall | Indirect Recall | Held-Out Recall | p50 / p95 (ms) |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]

    for name, m in systems.items():
        cat = m.get("category_recall", {})
        lines.append(
            f"| {name} | {_pct(m['accuracy'])} | {_pct(m['precision'])} | "
            f"{_pct(m['recall'])} | {_pct(m['fpr'])} | {_pct(m['hard_benign_fpr'])} | "
            f"{_pct(cat.get('direct_injection', 0.0))} | "
            f"{_pct(cat.get('indirect_hijack', 0.0))} | "
            f"{_pct(cat.get('novel_held_out', 0.0))} | "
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

    return "\n".join(lines)


def update_readme(summary_path: Path = DEFAULT_SUMMARY, readme_path: Path = DEFAULT_README) -> None:
    summary = json.loads(summary_path.read_text(encoding="utf-8"))
    readme_text = readme_path.read_text(encoding="utf-8")

    if START_MARKER not in readme_text or END_MARKER not in readme_text:
        raise ValueError(f"Markers {START_MARKER} / {END_MARKER} not found in {readme_path}")

    before, rest = readme_text.split(START_MARKER, 1)
    _, after = rest.split(END_MARKER, 1)
    rendered = render_benchmark_markdown(summary)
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
