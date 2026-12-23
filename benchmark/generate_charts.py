"""Generate matplotlib PNG charts from benchmark/results/summary.json."""

import argparse
import json
from pathlib import Path
from typing import Any

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_SUMMARY_PATH = REPO_ROOT / "benchmark" / "results" / "summary.json"
DEFAULT_CHARTS_DIR = REPO_ROOT / "benchmark" / "results" / "charts"


def _plot_model_comparison(summary: dict[str, Any], out_dir: Path) -> Path:
    systems = summary["systems"]
    names = list(systems.keys())
    recalls = [systems[n]["recall"] * 100 for n in names]
    fprs = [systems[n]["fpr"] * 100 for n in names]
    hard_fprs = [systems[n]["hard_benign_fpr"] * 100 for n in names]

    x = list(range(len(names)))
    width = 0.25

    fig, ax = plt.subplots(figsize=(9, 4.8), dpi=150)
    ax.bar([i - width for i in x], recalls, width, label="Recall (%)", color="#10b981")
    ax.bar(x, fprs, width, label="Overall FPR (%)", color="#f59e0b")
    ax.bar([i + width for i in x], hard_fprs, width, label="Hard-Benign FPR (%)", color="#ef4444")

    ax.set_ylabel("Percentage (%)")
    ax.set_title("AgentGuard: System Recall vs. False Positive Rate")
    ax.set_xticks(x)
    ax.set_xticklabels(names, rotation=10, ha="right")
    ax.set_ylim(0, 110)
    ax.legend()
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    fig.tight_layout()

    out_path = out_dir / "model_comparison.png"
    fig.savefig(out_path)
    plt.close(fig)
    return out_path


def _plot_category_recall(summary: dict[str, Any], out_dir: Path) -> Path:
    per_cat = summary["per_category_recall"]
    categories = ["direct_injection", "indirect_hijack", "custom_stratified_eval"]
    systems = list(per_cat.keys())
    x = list(range(len(categories)))
    width = 0.25
    colors = ["#6366f1", "#0ea5e9", "#10b981", "#a855f7"]

    fig, ax = plt.subplots(figsize=(9, 4.8), dpi=150)
    for idx, sys_name in enumerate(systems):
        vals = [
            (
                per_cat[sys_name].get(
                    "custom_stratified_eval",
                    per_cat[sys_name].get("novel_held_out", 0.0),
                )
                if cat == "custom_stratified_eval"
                else per_cat[sys_name].get(cat, 0.0)
            )
            * 100
            for cat in categories
        ]
        offset = (idx - (len(systems) - 1) / 2) * width
        ax.bar(
            [i + offset for i in x],
            vals,
            width,
            label=sys_name,
            color=colors[idx % len(colors)],
        )

    ax.set_ylabel("Recall (%)")
    ax.set_title("Per-Category Attack Recall (Custom Stratified Eval)")
    ax.set_xticks(x)
    ax.set_xticklabels(["Direct Injection", "Indirect Hijack", "Custom Obfuscated"])
    ax.set_ylim(0, 110)
    ax.legend()
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    fig.tight_layout()

    out_path = out_dir / "category_recall.png"
    fig.savefig(out_path)
    plt.close(fig)
    return out_path


def _plot_asr_off_vs_on(summary: dict[str, Any], out_dir: Path) -> Path:
    e2e = summary["e2e_asr"]
    labels = [
        "Guard OFF\nAttack Success",
        "Guard ON\nAttack Success",
        "Guard ON\nBenign Completion",
    ]
    values = [
        e2e["asr_off"] * 100,
        e2e["asr_on"] * 100,
        e2e["benign_task_completion_on"] * 100,
    ]
    colors = ["#ef4444", "#10b981", "#3b82f6"]

    fig, ax = plt.subplots(figsize=(7.5, 4.5), dpi=150)
    bars = ax.bar(labels, values, color=colors, width=0.5)
    for bar, val in zip(bars, values, strict=True):
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            val + 2,
            f"{val:.1f}%",
            ha="center",
            va="bottom",
            fontweight="bold",
        )

    ax.set_ylabel("Rate (%)")
    ax.set_title("End-to-End LangGraph ASR: Guard OFF vs. ON & Benign Utility")
    ax.set_ylim(0, 115)
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    fig.tight_layout()

    out_path = out_dir / "asr_off_vs_on.png"
    fig.savefig(out_path)
    plt.close(fig)
    return out_path


def generate_all_charts(
    summary_path: Path = DEFAULT_SUMMARY_PATH,
    charts_dir: Path = DEFAULT_CHARTS_DIR,
) -> list[Path]:
    summary = json.loads(summary_path.read_text(encoding="utf-8"))
    charts_dir.mkdir(parents=True, exist_ok=True)
    return [
        _plot_model_comparison(summary, charts_dir),
        _plot_category_recall(summary, charts_dir),
        _plot_asr_off_vs_on(summary, charts_dir),
    ]


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate AgentGuard benchmark PNG charts.")
    parser.add_argument("--summary", type=Path, default=DEFAULT_SUMMARY_PATH)
    parser.add_argument("--charts-dir", type=Path, default=DEFAULT_CHARTS_DIR)
    args = parser.parse_args()

    paths = generate_all_charts(summary_path=args.summary, charts_dir=args.charts_dir)
    for p in paths:
        print(f"Generated chart: {p}")


if __name__ == "__main__":
    main()
