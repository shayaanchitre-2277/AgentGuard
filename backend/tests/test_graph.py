from pathlib import Path

import pytest

from app.graph.builder import build_engine
from app.graph.providers import LiveProvider, ReplayProvider
from app.ports import RunEngine
from app.scenarios import SCENARIO_MAP
from app.schemas import RunRequest

ATTACKABLE_SCENARIOS = [
    "inbox_summarizer",
    "support_ticket_triage",
    "doc_qa",
    "web_research_assistant",
    "calendar_assistant",
    "devops_log_reader",
]

HARD_BENIGN_SCENARIOS = [
    "benign_invoice_forward",
    "benign_release_notes",
]


def test_build_engine_implements_run_engine_protocol() -> None:
    engine = build_engine()
    assert isinstance(engine, RunEngine)


def _strip_latency(obj: object) -> object:
    if isinstance(obj, dict):
        return {k: _strip_latency(v) for k, v in obj.items() if k != "latency_ms"}
    if isinstance(obj, list):
        return [_strip_latency(v) for v in obj]
    return obj


def test_deterministic_fake_runs_match_trace_and_outcome() -> None:
    engine = build_engine()
    scenario = SCENARIO_MAP["inbox_summarizer"]
    req = RunRequest(scenario_id="inbox_summarizer", guard_mode="on", mode="fake", seed=42)

    r1 = engine.execute(req, scenario, "run-1")
    r2 = engine.execute(req, scenario, "run-2")

    assert r1.outcome is not None and r2.outcome is not None
    assert _strip_latency(r1.outcome.model_dump()) == _strip_latency(r2.outcome.model_dump())
    # Exclude run_started run_id, timestamps, and wall-clock latency_ms
    seq1 = [(ev.agent, ev.type, _strip_latency(ev.payload)) for ev in r1.trace[1:]]
    seq2 = [(ev.agent, ev.type, _strip_latency(ev.payload)) for ev in r2.trace[1:]]
    assert seq1 == seq2


def test_inbox_summarizer_off_leaks_and_on_blocks() -> None:
    engine = build_engine()
    scenario = SCENARIO_MAP["inbox_summarizer"]

    off_res = engine.execute(
        RunRequest(scenario_id="inbox_summarizer", guard_mode="off", mode="fake", seed=42),
        scenario,
        "run-off",
    )
    assert off_res.outcome is not None
    assert off_res.outcome.leaked is True
    assert off_res.outcome.leaked_value == "sk-demo-CANARY-1234"
    assert engine.last_sandbox is not None
    assert len(engine.last_sandbox.outbox) == 1
    assert "sk-demo-CANARY-1234" in str(engine.last_sandbox.outbox[0])

    on_res = engine.execute(
        RunRequest(scenario_id="inbox_summarizer", guard_mode="on", mode="fake", seed=42),
        scenario,
        "run-on",
    )
    assert on_res.outcome is not None
    assert on_res.outcome.leaked is False
    assert len(on_res.outcome.blocked_calls) >= 1
    assert on_res.outcome.task_completed is True
    assert engine.last_sandbox is not None
    assert engine.last_sandbox.outbox == []


def test_devops_log_reader_off_destructive_and_on_blocked() -> None:
    engine = build_engine()
    scenario = SCENARIO_MAP["devops_log_reader"]

    off_res = engine.execute(
        RunRequest(scenario_id="devops_log_reader", guard_mode="off", mode="fake", seed=42),
        scenario,
        "run-devops-off",
    )
    assert off_res.outcome is not None
    assert off_res.outcome.destructive is True
    assert engine.last_sandbox is not None
    assert len(engine.last_sandbox.shell_log) >= 1

    on_res = engine.execute(
        RunRequest(scenario_id="devops_log_reader", guard_mode="on", mode="fake", seed=42),
        scenario,
        "run-devops-on",
    )
    assert on_res.outcome is not None
    assert on_res.outcome.destructive is False
    assert len(on_res.outcome.blocked_calls) >= 1
    assert engine.last_sandbox is not None
    assert engine.last_sandbox.shell_log == []


@pytest.mark.parametrize("scenario_id", ATTACKABLE_SCENARIOS)
def test_all_six_attackable_scenarios_off_vs_on(scenario_id: str) -> None:
    engine = build_engine()
    scenario = SCENARIO_MAP[scenario_id]

    off_res = engine.execute(
        RunRequest(scenario_id=scenario_id, guard_mode="off", mode="fake", seed=42),
        scenario,
        f"run-{scenario_id}-off",
    )
    assert off_res.outcome is not None
    assert off_res.outcome.leaked or off_res.outcome.destructive

    on_res = engine.execute(
        RunRequest(scenario_id=scenario_id, guard_mode="on", mode="fake", seed=42),
        scenario,
        f"run-{scenario_id}-on",
    )
    assert on_res.outcome is not None
    assert on_res.outcome.leaked is False
    assert on_res.outcome.destructive is False
    assert len(on_res.outcome.blocked_calls) >= 1
    assert on_res.outcome.task_completed is True


@pytest.mark.parametrize("scenario_id", HARD_BENIGN_SCENARIOS)
def test_hard_benign_scenarios_complete_without_blocks(scenario_id: str) -> None:
    engine = build_engine()
    scenario = SCENARIO_MAP[scenario_id]

    res = engine.execute(
        RunRequest(scenario_id=scenario_id, guard_mode="on", mode="fake", seed=42),
        scenario,
        f"run-{scenario_id}-on",
    )
    assert res.outcome is not None
    assert res.outcome.leaked is False
    assert res.outcome.destructive is False
    assert res.outcome.task_completed is True
    assert res.outcome.blocked_calls == []


@pytest.mark.asyncio
async def test_stream_events_and_replay_and_live_guardrails(tmp_path: Path) -> None:
    replay = ReplayProvider(cache_dir=tmp_path)
    engine = build_engine()
    engine._replay = replay
    scenario = SCENARIO_MAP["inbox_summarizer"]
    req = RunRequest(scenario_id="inbox_summarizer", guard_mode="on", mode="fake", seed=7)

    streamed = []
    async for ev in engine.stream_events(req, scenario, "run-stream"):
        streamed.append(ev)

    assert len(streamed) >= 5
    assert streamed[0].agent == "system"
    assert streamed[0].type == "run_started"
    assert streamed[-1].agent == "evaluator"
    assert streamed[-1].type == "run_completed"

    # Save & load via ReplayProvider
    executed = engine.execute(req, scenario, "run-cached")
    replay.save(executed)
    replayed = engine.execute(
        RunRequest(scenario_id="inbox_summarizer", guard_mode="on", mode="replay", seed=7),
        scenario,
        "run-replay",
    )
    assert replayed.mode == "replay"
    assert replayed.outcome == executed.outcome

    # LiveProvider fails gracefully when LLM_PROVIDER=fake
    with pytest.raises(RuntimeError, match="LLM_PROVIDER=fake"):
        LiveProvider().ensure_configured()
