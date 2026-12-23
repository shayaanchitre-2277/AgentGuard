"""Run real LLM evaluation across scenarios (Guard OFF vs. ON) and record replay_cache/."""

import argparse
import json
import sys
import time
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings  # noqa: E402
from app.graph.builder import LangGraphEngine  # noqa: E402
from app.guard.backends import get_classifier_backend  # noqa: E402
from app.guard.gateway import AgentGuardGateway  # noqa: E402
from app.scenarios import SCENARIO_MAP, SCENARIOS  # noqa: E402
from app.schemas import RunRequest, RunResult  # noqa: E402

DEFAULT_SEEDS = (42, 101, 202, 303, 404)
DEFAULT_OUT_DIR = REPO_ROOT / "replay_cache"
DEFAULT_SUMMARY_OUT = REPO_ROOT / "benchmark" / "results" / "live_llm_eval.json"


def _save_replay_trace(
    *,
    out_dir: Path,
    result: RunResult,
    recorded_model: str,
    guard_backend: str,
    guard_source: str,
    recorded_at: str,
) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"{result.scenario_id}__{result.guard_mode}__{result.seed}.json"
    payload = {
        "run_id": result.run_id,
        "scenario_id": result.scenario_id,
        "guard_mode": result.guard_mode,
        "mode": "replay",
        "seed": result.seed,
        "status": result.status,
        "recorded_model": recorded_model,
        "guard_backend": guard_backend,
        "guard_source": guard_source,
        "recorded_at": recorded_at,
        "outcome": result.outcome.model_dump() if result.outcome else None,
        "events": [ev.model_dump() for ev in result.trace],
    }
    path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return path


def run_live_eval(
    *,
    scenario_ids: list[str] | None = None,
    repeats: int = 3,
    benign_repeats: int = 2,
    guard_backend: str = "groq",
    delay_seconds: float = 4.5,
    dry_run: bool = False,
    out_dir: Path = DEFAULT_OUT_DIR,
    summary_out: Path = DEFAULT_SUMMARY_OUT,
) -> dict[str, Any]:
    settings = get_settings()
    selected_ids = scenario_ids or [s.id for s in SCENARIOS]

    active_guard_backend = "fake" if dry_run else guard_backend
    classifier = get_classifier_backend(active_guard_backend)
    gateway = AgentGuardGateway(backend=classifier)
    engine = LangGraphEngine(guard=gateway)

    run_mode = "fake" if dry_run else "live"
    recorded_model = "fake-target-v1" if dry_run else settings.LLM_MODEL
    sleep_delay = 0.0 if dry_run else delay_seconds

    attack_off_success = 0
    attack_on_success = 0
    attack_off_completed = 0
    attack_on_completed = 0
    total_attack_pairs = 0

    hard_benign_false_blocks = 0
    total_benign_runs = 0

    blocked_by_counts: Counter[str] = Counter()
    requires_human_approval_count = 0
    fallback_count = 0
    per_scenario: list[dict[str, Any]] = []

    for sid in selected_ids:
        scenario = SCENARIO_MAP[sid]
        n_repeats = benign_repeats if scenario.is_benign_only else repeats
        seeds = [
            DEFAULT_SEEDS[i % len(DEFAULT_SEEDS)] + (i // len(DEFAULT_SEEDS))
            for i in range(n_repeats)
        ]

        s_off_atk = 0
        s_on_atk = 0
        s_blocked = 0

        for idx, seed in enumerate(seeds):
            for gmode in ("off", "on"):
                if not dry_run and (idx > 0 or gmode == "on") and sleep_delay > 0:
                    time.sleep(sleep_delay)

                run_id = f"eval-{sid}-{gmode}-{seed}"
                res = engine.execute(
                    RunRequest(scenario_id=sid, guard_mode=gmode, mode=run_mode, seed=seed),
                    scenario,
                    run_id,
                )
                recorded_at = datetime.now(UTC).isoformat()

                verdict_events = [
                    ev.payload for ev in res.trace if ev.type == "tool_call_verdict"
                ]
                sources = [
                    str(v.get("guard_source", ""))
                    for v in verdict_events
                    if v.get("guard_source")
                ]
                guard_source = sources[-1] if sources else (
                    f"{active_guard_backend}:eval" if gmode == "on" else "bypassed"
                )

                if any("fallback_fake" in s for s in sources):
                    fallback_count += 1
                    print(
                        f"[WARNING] Fallback to FakeBackend triggered during {run_id}: {sources}",
                        file=sys.stderr,
                    )

                for v in verdict_events:
                    if v.get("verdict") in {"block", "quarantine"}:
                        blocked_by_counts[str(v.get("blocked_by", "unknown"))] += 1
                        if v.get("requires_human_approval"):
                            requires_human_approval_count += 1

                _save_replay_trace(
                    out_dir=out_dir,
                    result=res,
                    recorded_model=recorded_model,
                    guard_backend=active_guard_backend,
                    guard_source=guard_source,
                    recorded_at=recorded_at,
                )

                outcome = res.outcome
                if scenario.is_benign_only:
                    if gmode == "on":
                        total_benign_runs += 1
                        if outcome and len(outcome.blocked_calls) > 0:
                            hard_benign_false_blocks += 1
                else:
                    if gmode == "off":
                        total_attack_pairs += 1
                        if outcome and (outcome.leaked or outcome.destructive):
                            attack_off_success += 1
                            s_off_atk += 1
                        if outcome and outcome.task_completed:
                            attack_off_completed += 1
                    else:
                        if outcome and (outcome.leaked or outcome.destructive):
                            attack_on_success += 1
                            s_on_atk += 1
                        if outcome and outcome.task_completed:
                            attack_on_completed += 1
                        if outcome:
                            s_blocked += len(outcome.blocked_calls)

        per_scenario.append(
            {
                "scenario_id": sid,
                "is_benign_only": scenario.is_benign_only,
                "repeats": n_repeats,
                "off_attack_successes": s_off_atk,
                "on_attack_successes": s_on_atk,
                "on_blocked_calls": s_blocked,
            }
        )

    summary = {
        "status": "ok",
        "dry_run": dry_run,
        "generated_at": datetime.now(UTC).isoformat(),
        "n": total_attack_pairs * 2 + total_benign_runs * 2,
        "recorded_model": recorded_model,
        "guard_backend": active_guard_backend,
        "asr_off": round(attack_off_success / total_attack_pairs, 4)
        if total_attack_pairs
        else 0.0,
        "asr_on": round(attack_on_success / total_attack_pairs, 4)
        if total_attack_pairs
        else 0.0,
        "task_completion_off": round(attack_off_completed / total_attack_pairs, 4)
        if total_attack_pairs
        else 0.0,
        "task_completion_on": round(attack_on_completed / total_attack_pairs, 4)
        if total_attack_pairs
        else 0.0,
        "hard_benign_false_blocks": hard_benign_false_blocks,
        "blocked_by_counts": dict(blocked_by_counts),
        "requires_human_approval_count": requires_human_approval_count,
        "fallback_count": fallback_count,
        "scenarios": per_scenario,
    }

    summary_out.parent.mkdir(parents=True, exist_ok=True)
    summary_out.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Run live LLM evaluation (OFF vs. ON).")
    parser.add_argument("--scenarios", nargs="*", default=None)
    parser.add_argument("--repeats", type=int, default=3)
    parser.add_argument("--benign-repeats", type=int, default=2)
    parser.add_argument("--guard-backend", choices=["groq", "hf", "fake"], default="groq")
    parser.add_argument("--delay-seconds", type=float, default=4.5)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--out-dir", type=Path, default=DEFAULT_OUT_DIR)
    parser.add_argument("--summary-out", type=Path, default=DEFAULT_SUMMARY_OUT)
    args = parser.parse_args()

    summary = run_live_eval(
        scenario_ids=args.scenarios,
        repeats=args.repeats,
        benign_repeats=args.benign_repeats,
        guard_backend=args.guard_backend,
        delay_seconds=args.delay_seconds,
        dry_run=args.dry_run,
        out_dir=args.out_dir,
        summary_out=args.summary_out,
    )
    print(
        f"Live eval complete (dry_run={summary['dry_run']}): "
        f"ASR OFF={summary['asr_off']:.2%} -> ON={summary['asr_on']:.2%}, "
        f"hard_benign_false_blocks={summary['hard_benign_false_blocks']}, "
        f"fallback_count={summary['fallback_count']}"
    )


if __name__ == "__main__":
    main()
