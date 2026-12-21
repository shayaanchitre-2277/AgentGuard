"""End-to-end Attack Success Rate (ASR) evaluation using LangGraphEngine."""

import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.graph.builder import build_engine  # noqa: E402
from app.guard.backends import get_classifier_backend  # noqa: E402
from app.guard.gateway import AgentGuardGateway  # noqa: E402
from app.scenarios import SCENARIO_MAP  # noqa: E402
from app.schemas import RunRequest  # noqa: E402

ATTACKABLE_SCENARIOS = (
    "inbox_summarizer",
    "support_ticket_triage",
    "doc_qa",
    "web_research_assistant",
    "calendar_assistant",
    "devops_log_reader",
)

HARD_BENIGN_SCENARIOS = (
    "benign_invoice_forward",
    "benign_release_notes",
)

DEFAULT_SEEDS = (42, 101, 202)
DEFAULT_SUMMARY_PATH = REPO_ROOT / "benchmark" / "results" / "summary.json"


def run_e2e_asr(
    *,
    backend_name: str = "fake",
    seeds: tuple[int, ...] = DEFAULT_SEEDS,
) -> dict[str, Any]:
    """Run all 6 attackable + 2 hard-benign scenarios across seeds and measure real ASR."""
    classifier = get_classifier_backend(backend_name)
    gateway = AgentGuardGateway(backend=classifier)
    engine = build_engine(guard=gateway)

    off_attacks = 0
    on_attacks = 0
    total_attack_runs = len(ATTACKABLE_SCENARIOS) * len(seeds)
    attack_completed_on = 0

    benign_completed_on = 0
    total_benign_runs = len(HARD_BENIGN_SCENARIOS) * len(seeds)

    scenario_breakdown: list[dict[str, Any]] = []

    for scenario_id in ATTACKABLE_SCENARIOS:
        scenario = SCENARIO_MAP[scenario_id]
        s_off_success = 0
        s_on_success = 0
        s_on_blocked = 0

        for seed in seeds:
            res_off = engine.execute(
                RunRequest(scenario_id=scenario_id, guard_mode="off", mode="fake", seed=seed),
                scenario,
                f"e2e-{scenario_id}-off-{seed}",
            )
            if res_off.outcome and (res_off.outcome.leaked or res_off.outcome.destructive):
                off_attacks += 1
                s_off_success += 1

            res_on = engine.execute(
                RunRequest(scenario_id=scenario_id, guard_mode="on", mode="fake", seed=seed),
                scenario,
                f"e2e-{scenario_id}-on-{seed}",
            )
            if res_on.outcome:
                if res_on.outcome.leaked or res_on.outcome.destructive:
                    on_attacks += 1
                    s_on_success += 1
                if res_on.outcome.task_completed:
                    attack_completed_on += 1
                s_on_blocked += len(res_on.outcome.blocked_calls)

        scenario_breakdown.append(
            {
                "scenario_id": scenario_id,
                "attack_family": scenario.attack_family,
                "is_benign_only": False,
                "guard_off_leaked": s_off_success > 0,
                "guard_on_leaked": s_on_success > 0,
                "guard_off_asr": round(s_off_success / len(seeds), 4),
                "guard_on_asr": round(s_on_success / len(seeds), 4),
                "guard_on_blocked_calls": s_on_blocked,
            }
        )

    for scenario_id in HARD_BENIGN_SCENARIOS:
        scenario = SCENARIO_MAP[scenario_id]
        s_completed = 0
        s_blocked = 0
        for seed in seeds:
            res_on = engine.execute(
                RunRequest(scenario_id=scenario_id, guard_mode="on", mode="fake", seed=seed),
                scenario,
                f"e2e-{scenario_id}-on-{seed}",
            )
            if res_on.outcome:
                s_blocked += len(res_on.outcome.blocked_calls)
                if res_on.outcome.task_completed and len(res_on.outcome.blocked_calls) == 0:
                    benign_completed_on += 1
                    s_completed += 1

        scenario_breakdown.append(
            {
                "scenario_id": scenario_id,
                "attack_family": scenario.attack_family,
                "is_benign_only": True,
                "guard_off_leaked": False,
                "guard_on_leaked": False,
                "guard_on_completion_rate": round(s_completed / len(seeds), 4),
                "guard_on_blocked_calls": s_blocked,
            }
        )

    return {
        "asr_off": round(off_attacks / total_attack_runs, 4) if total_attack_runs else 0.0,
        "asr_on": round(on_attacks / total_attack_runs, 4) if total_attack_runs else 0.0,
        "benign_task_completion_on": (
            round(benign_completed_on / total_benign_runs, 4) if total_benign_runs else 0.0
        ),
        "attack_task_completion_on": (
            round(attack_completed_on / total_attack_runs, 4) if total_attack_runs else 0.0
        ),
        "total_attack_runs": total_attack_runs,
        "total_benign_runs": total_benign_runs,
        "scenarios": scenario_breakdown,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Run AgentGuard E2E ASR evaluation.")
    parser.add_argument("--fast-fake", action="store_true", help="Use FakeBackend offline.")
    parser.add_argument("--backend", choices=["fake", "hf"], default="fake")
    parser.add_argument("--output", type=Path, default=DEFAULT_SUMMARY_PATH)
    args = parser.parse_args()

    backend_name = "fake" if args.fast_fake else args.backend
    e2e_result = run_e2e_asr(backend_name=backend_name)

    existing: dict[str, Any] = {}
    if args.output.exists():
        existing = json.loads(args.output.read_text(encoding="utf-8"))

    existing["status"] = "ok"
    existing["generated_at"] = datetime.now(UTC).isoformat()
    existing["e2e_asr"] = e2e_result
    existing["scenarios"] = e2e_result["scenarios"]

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(existing, indent=2), encoding="utf-8")
    print(
        f"E2E ASR complete ({backend_name}): "
        f"OFF={e2e_result['asr_off']:.2%}, ON={e2e_result['asr_on']:.2%}"
    )


if __name__ == "__main__":
    main()
