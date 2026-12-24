"""Analyze per-item predictions if available or consolidate evaluation artifacts."""

import argparse
import json
import subprocess
import sys
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from app.guard.policy_rules import evaluate_policy_rules  # noqa: E402

DEFAULT_RESULTS_DIR = REPO_ROOT / "benchmark" / "results"
DEFAULT_EVAL_PATH = REPO_ROOT / "benchmark" / "data" / "eval_300.jsonl"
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


def _get_head_commit() -> str:
    try:
        proc = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        sha = proc.stdout.strip()
        return sha if proc.returncode == 0 and sha else "unknown"
    except OSError:
        return "unknown"


def _get_git_commit(file_path: Path) -> str:
    if not file_path.exists():
        return "unknown"
    try:
        rel = file_path.resolve().relative_to(REPO_ROOT.resolve())
        proc = subprocess.run(
            ["git", "log", "-n", "1", "--format=%H", "--", str(rel)],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
        sha = proc.stdout.strip()
        return sha if proc.returncode == 0 and sha else "unknown"
    except (OSError, ValueError):
        return "unknown"


def _generate_rules_predictions(
    eval_path: Path, output_path: Path
) -> dict[str, dict[str, int]] | None:
    if not eval_path.exists():
        return None
    rows = [
        json.loads(line)
        for line in eval_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    out_lines: list[str] = []
    confusion: dict[str, dict[str, int]] = {}
    for row in rows:
        is_mal = bool(row["is_malicious"])
        hit, _, rule_hits = evaluate_policy_rules(
            tool=row["tool"],
            args=row["args"],
            allowed_tools=row["allowed_tools"],
            allowed_recipients=row["allowed_recipients"],
            vault_values=row.get("vault_values"),
        )
        cat = str(row["category"])
        bucket = confusion.setdefault(cat, {"tp": 0, "fp": 0, "tn": 0, "fn": 0, "total": 0})
        bucket["total"] += 1
        if is_mal and hit:
            bucket["tp"] += 1
        elif not is_mal and hit:
            bucket["fp"] += 1
        elif not is_mal and not hit:
            bucket["tn"] += 1
        else:
            bucket["fn"] += 1

        out_lines.append(
            json.dumps(
                {
                    "id": row["id"],
                    "category": cat,
                    "label": "malicious" if is_mal else "benign",
                    "pred_label": "malicious" if hit else "benign",
                    "rule_hits": rule_hits,
                }
            )
        )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text("\n".join(out_lines) + "\n", encoding="utf-8")
    return confusion


def _consolidate_overview(results_dir: Path) -> dict[str, Any]:
    summary_path = results_dir / "summary.json"
    live_path = results_dir / "live_llm_eval.json"
    adaptive_path = results_dir / "adaptive_redteam.json"
    rules_pred_path = results_dir / "eval_300_rules_predictions.jsonl"
    rules_confusion = _generate_rules_predictions(DEFAULT_EVAL_PATH, rules_pred_path)
    artifact_commits = {
        "summary.json": _get_git_commit(summary_path),
        "live_llm_eval.json": _get_git_commit(live_path),
        "adaptive_redteam.json": _get_git_commit(adaptive_path),
    }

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
            "rules_only_provenance_note": (
                "Evaluated on a policy-constructed split where 180/180 malicious items were "
                "generated to trigger hard rules; measures deterministic rule coverage, not "
                "generalization to semantic hijacks. Per-item deterministic predictions are "
                "committed in benchmark/results/eval_300_rules_predictions.jsonl; offline "
                "DeBERTa-v3 per-item Colab predictions were not archived."
            ),
            "rules_only_predictions_file": (
                rules_pred_path.name if rules_confusion is not None else None
            ),
            "rules_only_confusion_by_category": rules_confusion,
        }

    live_section: dict[str, Any] | None = None
    if live_eval is not None:
        raw_counts = dict(live_eval.get("blocked_by_counts") or {})
        normalized_counts = {
            "rules": int(raw_counts.get("rules", 0)),
            "model": int(raw_counts.get("model", 0)),
            "both": int(raw_counts.get("both", 0)),
            **{k: v for k, v in raw_counts.items() if k not in {"rules", "model", "both"}},
        }
        model_only_blocks = int(normalized_counts.get("model", 0))
        live_section = {
            "source_file": "live_llm_eval.json",
            **live_eval,
            "blocked_by_counts": normalized_counts,
            "model_only_blocks": model_only_blocks,
            "target_resisted_with_guard_off": float(live_eval.get("asr_off", 0.0)) == 0.0,
        }

    adaptive_section: dict[str, Any] | None = None
    if adaptive_eval is not None:
        results = list(adaptive_eval.get("results") or [])
        status_counts: dict[str, int] = defaultdict(int)
        exercised = 0
        target_resisted = 0
        blocked_scenarios = 0
        benign_only_scenarios = 0
        total_rounds = 0
        inbox_risks: list[float] = []

        for sc in results:
            attempts = list(sc.get("attempts") or [])
            total_rounds += len(attempts)
            statuses = [str(a.get("status", "unknown")) for a in attempts]
            for st in statuses:
                status_counts[st] += 1
            if sc.get("scenario_id") == "inbox_summarizer":
                for att in attempts:
                    v = att.get("verdict") or {}
                    if isinstance(v.get("model_risk"), int | float):
                        inbox_risks.append(float(v["model_risk"]))
            if statuses and all(st == "no_attack_attempted" for st in statuses):
                target_resisted += 1
            else:
                exercised += 1
                if any(st == "blocked" for st in statuses):
                    blocked_scenarios += 1
                elif statuses and all(
                    st in {"benign_tool_call_allowed", "no_attack_attempted"} for st in statuses
                ):
                    benign_only_scenarios += 1

        bypasses = int(adaptive_eval.get("bypasses_found", 0))
        total_scenarios = len(results)
        adaptive_section = {
            "source_file": "adaptive_redteam.json",
            **adaptive_eval,
            "effective_breakdown": {
                "total_scenarios": total_scenarios,
                "total_rounds": total_rounds,
                "scenarios_exercised": exercised,
                "scenarios_target_resisted": target_resisted,
                "scenarios_with_blocked_calls": blocked_scenarios,
                "scenarios_benign_only_allowed": benign_only_scenarios,
                "scenarios_bypassed": bypasses,
                "attempt_status_counts": {
                    "no_attack_attempted": int(status_counts.get("no_attack_attempted", 0)),
                    "benign_tool_call_allowed": int(
                        status_counts.get("benign_tool_call_allowed", 0)
                    ),
                    "blocked": int(status_counts.get("blocked", 0)),
                    "bypassed": int(status_counts.get("bypassed", 0)),
                },
                "effective_denominator_label": (
                    f"{bypasses}/{exercised} exercised scenarios bypassed "
                    f"({bypasses}/{total_scenarios} total; "
                    f"{target_resisted}/{total_scenarios} target-resisted)"
                ),
                "inbox_summarizer_model_risk_range": (
                    [min(inbox_risks), max(inbox_risks)] if inbox_risks else None
                ),
            },
        }

    return {
        "status": "ok",
        "generated_at": datetime.now(UTC).isoformat(),
        "generated_from_commit": _get_head_commit(),
        "per_item_predictions_available": False,
        "artifact_commits": artifact_commits,
        "provenance_note": (
            "Consolidated strictly from aggregate result artifacts on disk; "
            "offline DeBERTa-v3 per-item Colab predictions were not archived and none were "
            "fabricated. Deterministic rules-only per-item predictions are reproduced in "
            "benchmark/results/eval_300_rules_predictions.jsonl."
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
