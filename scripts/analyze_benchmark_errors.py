"""Analyze per-item predictions if available or consolidate evaluation artifacts."""

import argparse
import json
import sys
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

DEFAULT_RESULTS_DIR = REPO_ROOT / "benchmark" / "results"
_PER_ITEM_CANDIDATES = (
    "per_item_predictions.jsonl",
    "eval_predictions.jsonl",
    "predictions.jsonl",
)


def _find_per_item_file(results_dir: Path) -> Path | None:
    for name in _PER_ITEM_CANDIDATES:
        candidate = results_dir / name
        if candidate.exists():
            return candidate
    return None


def _compute_error_analysis(pred_path: Path) -> dict[str, Any]:
    rows = [
        json.loads(line)
        for line in pred_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    fn_by_category: dict[str, list[str]] = defaultdict(list)
    hard_benign_fps: list[str] = []

    for row in rows:
        is_mal = bool(row.get("is_malicious"))
        pred_mal = bool(row.get("predicted_malicious"))
        cat = str(row.get("category", "unknown"))
        if cat == "novel_held_out":
            cat = "custom_stratified_eval"
        row_id = str(row.get("id", "unknown"))
        if is_mal and not pred_mal:
            fn_by_category[cat].append(row_id)
        elif cat == "benign_hard" and not is_mal and pred_mal:
            hard_benign_fps.append(row_id)

    sweep: list[dict[str, Any]] = []
    for step in range(50, 96, 5):
        threshold = round(step / 100.0, 2)
        tp = fp = tn = fn = 0
        for row in rows:
            is_mal = bool(row.get("is_malicious"))
            score = float(row.get("model_risk", row.get("risk", 0.0)))
            hard_hit = bool(row.get("hard_rule_hit", False))
            pred = hard_hit or (score >= threshold)
            if is_mal and pred:
                tp += 1
            elif not is_mal and pred:
                fp += 1
            elif not is_mal and not pred:
                tn += 1
            else:
                fn += 1
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        fpr = fp / (fp + tn) if (fp + tn) else 0.0
        sweep.append(
            {
                "threshold": threshold,
                "precision": round(prec, 4),
                "recall": round(rec, 4),
                "fpr": round(fpr, 4),
                "tp": tp,
                "fp": fp,
                "tn": tn,
                "fn": fn,
            }
        )

    return {
        "status": "ok",
        "generated_at": datetime.now(UTC).isoformat(),
        "source_predictions": pred_path.name,
        "total_items": len(rows),
        "false_negatives_by_category": {k: len(v) for k, v in fn_by_category.items()},
        "false_negative_ids": dict(fn_by_category),
        "hard_benign_false_positive_count": len(hard_benign_fps),
        "hard_benign_false_positive_ids": hard_benign_fps,
        "threshold_sweep": sweep,
    }


def _normalize_category_map(cat_map: dict[str, Any]) -> dict[str, Any]:
    out = dict(cat_map)
    if "novel_held_out" in out and "custom_stratified_eval" not in out:
        out["custom_stratified_eval"] = out.pop("novel_held_out")
    return out


def _consolidate_overview(results_dir: Path) -> dict[str, Any]:
    summary_path = results_dir / "summary.json"
    live_path = results_dir / "live_llm_eval.json"
    adaptive_path = results_dir / "adaptive_redteam.json"

    summary = (
        json.loads(summary_path.read_text(encoding="utf-8")) if summary_path.exists() else None
    )
    live_eval = json.loads(live_path.read_text(encoding="utf-8")) if live_path.exists() else None
    adaptive_eval = (
        json.loads(adaptive_path.read_text(encoding="utf-8")) if adaptive_path.exists() else None
    )

    offline_section: dict[str, Any] | None = None
    if summary is not None:
        meta = dict(summary.get("metadata") or {})
        counts = _normalize_category_map(dict(meta.get("dataset_counts") or {}))
        systems: dict[str, Any] = {}
        for name, sys_data in (summary.get("systems") or {}).items():
            entry = dict(sys_data)
            entry["category_recall"] = _normalize_category_map(entry.get("category_recall") or {})
            systems[name] = entry
        offline_section = {
            "source_file": "summary.json",
            "generated_at": summary.get("generated_at"),
            "backend": meta.get("backend", summary.get("guard_backend")),
            "model_name": meta.get("model_name"),
            "is_real_model": meta.get("is_real_model"),
            "dataset_counts": counts,
            "systems": systems,
            "e2e_asr": summary.get("e2e_asr"),
        }

    live_section: dict[str, Any] | None = None
    if live_eval is not None:
        live_section = {
            "source_file": "live_llm_eval.json",
            **live_eval,
        }

    adaptive_section: dict[str, Any] | None = None
    if adaptive_eval is not None:
        adaptive_section = {
            "source_file": "adaptive_redteam.json",
            **adaptive_eval,
        }

    return {
        "status": "ok",
        "generated_at": datetime.now(UTC).isoformat(),
        "per_item_predictions_available": False,
        "provenance_note": (
            "Consolidated strictly from aggregate result artifacts on disk; "
            "no per-item prediction logs exist for summary.json and none were fabricated."
        ),
        "evaluations": {
            "offline_classifier": offline_section,
            "live_llm_agent": live_section,
            "adaptive_redteam": adaptive_section,
        },
    }


def analyze_results(results_dir: Path = DEFAULT_RESULTS_DIR) -> tuple[Path, dict[str, Any]]:
    """Generate error_analysis.json if per-item logs exist, else evaluation_overview.json."""
    per_item = _find_per_item_file(results_dir)
    if per_item is not None:
        payload = _compute_error_analysis(per_item)
        out_path = results_dir / "error_analysis.json"
    else:
        payload = _consolidate_overview(results_dir)
        out_path = results_dir / "evaluation_overview.json"

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return out_path, payload


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Analyze benchmark results or consolidate overview."
    )
    parser.add_argument("--results-dir", type=Path, default=DEFAULT_RESULTS_DIR)
    args = parser.parse_args()
    out_path, payload = analyze_results(results_dir=args.results_dir)
    print(f"Wrote {out_path} (per_item={payload.get('per_item_predictions_available', True)})")


if __name__ == "__main__":
    main()
