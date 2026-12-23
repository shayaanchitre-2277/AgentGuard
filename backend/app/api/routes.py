import asyncio
import json
from collections import defaultdict
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse

from app.config import get_settings
from app.db import (
    complete_run_record,
    create_run_record,
    get_run,
    get_run_events,
    list_runs,
)
from app.graph.builder import build_engine
from app.guard.backends import get_classifier_backend
from app.guard.gateway import AgentGuardGateway
from app.ports import Guard, RunEngine
from app.scenarios import SCENARIO_MAP, SCENARIOS
from app.schemas import (
    CheckCallRequest,
    RunRequest,
    RunResult,
    ScanInputRequest,
    ScanInputResponse,
    Scenario,
    TraceEvent,
    Verdict,
)
from app.stubs import StubEngine, StubGuard

router = APIRouter()

_BENCHMARK_SUMMARY_PATH = (
    Path(__file__).resolve().parents[3] / "benchmark" / "results" / "summary.json"
)

_SubscriberQueue = asyncio.Queue[tuple[int, TraceEvent] | None]
_RUN_SUBSCRIBERS: dict[str, set[_SubscriberQueue]] = defaultdict(set)
_BACKGROUND_TASKS: set[asyncio.Task[Any]] = set()


def track_background_task(task: asyncio.Task[Any]) -> None:
    """Keep a strong reference to background tasks until completion."""
    _BACKGROUND_TASKS.add(task)
    task.add_done_callback(_BACKGROUND_TASKS.discard)


def build_gateway() -> AgentGuardGateway:
    """Construct the real AgentGuardGateway with the configured ClassifierBackend."""
    return AgentGuardGateway(backend=get_classifier_backend())


def resolve_engine() -> RunEngine:
    """Resolve RunEngine from AGENTGUARD_ENGINE setting ('real' or 'stub')."""
    engine_name = get_settings().AGENTGUARD_ENGINE.lower()
    if engine_name == "stub":
        return StubEngine(guard=StubGuard())
    return build_engine(guard=build_gateway())


def _publish_event(run_id: str, seq: int, event: TraceEvent) -> None:
    for queue in list(_RUN_SUBSCRIBERS.get(run_id, ())):
        queue.put_nowait((seq, event))


def _publish_done(run_id: str) -> None:
    for queue in list(_RUN_SUBSCRIBERS.get(run_id, ())):
        queue.put_nowait(None)


@router.get("/healthz")
def healthz() -> dict[str, Any]:
    settings = get_settings()
    backend = settings.GUARD_BACKEND.lower()
    if backend == "groq":
        guard_model = settings.GROQ_GUARD_MODEL
        live_ml_configured = bool(settings.GROQ_API_KEY)
    elif backend == "hf":
        guard_model = settings.HF_GUARD_MODEL
        live_ml_configured = True
    elif backend == "base_llm":
        guard_model = "base_llm"
        live_ml_configured = settings.LLM_PROVIDER != "fake"
    elif backend == "adaption":
        guard_model = "adaption"
        live_ml_configured = bool(settings.ADAPTION_API_URL and settings.ADAPTION_API_KEY)
    else:
        guard_model = "fake-deterministic-v1"
        live_ml_configured = False

    return {
        "status": "ok",
        "engine": settings.AGENTGUARD_ENGINE,
        "guard_backend": settings.GUARD_BACKEND,
        "guard_model": guard_model,
        "live_ml_configured": live_ml_configured,
        "llm_provider": settings.LLM_PROVIDER,
    }


@router.get("/api/scenarios", response_model=list[Scenario])
def get_scenarios() -> list[Scenario]:
    return SCENARIOS


@router.post("/api/runs", response_model=RunResult, status_code=201)
def create_run(request: RunRequest) -> RunResult:
    scenario = SCENARIO_MAP.get(request.scenario_id)
    if scenario is None:
        raise HTTPException(status_code=404, detail=f"Unknown scenario_id: {request.scenario_id}")

    run_id = f"run-{uuid4().hex[:12]}"
    create_run_record(
        run_id=run_id,
        scenario_id=request.scenario_id,
        guard_mode=request.guard_mode,
        mode=request.mode,
        seed=request.seed,
        status="running",
    )

    engine = resolve_engine()
    try:
        result = engine.execute(request=request, scenario=scenario, run_id=run_id)
    except Exception as exc:
        complete_run_record(run_id=run_id, status="failed", trace=[], outcome=None)
        _publish_done(run_id)
        raise HTTPException(status_code=500, detail=f"Run execution failed: {exc}") from exc

    persisted = complete_run_record(
        run_id=run_id,
        status=result.status,
        trace=result.trace,
        outcome=result.outcome,
        recorded_model=result.recorded_model,
        guard_backend=result.guard_backend,
        guard_source=result.guard_source,
        recorded_at=result.recorded_at,
    )
    for seq, ev in enumerate(persisted.trace):
        _publish_event(run_id, seq, ev)
    _publish_done(run_id)
    return persisted


@router.get("/api/runs", response_model=list[RunResult])
def get_runs(limit: int = Query(default=50, ge=1, le=200)) -> list[RunResult]:
    return list_runs(limit=limit)


@router.get("/api/runs/{run_id}", response_model=RunResult)
def get_run_by_id(run_id: str) -> RunResult:
    result = get_run(run_id)
    if result is None:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")
    return result


@router.get("/api/runs/{run_id}/events")
async def stream_run_events(run_id: str) -> StreamingResponse:
    run = get_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")

    async def event_generator() -> AsyncIterator[str]:
        seen_seqs: set[int] = set()
        queue: _SubscriberQueue | None = None

        try:
            if run.status == "running":
                queue = asyncio.Queue()
                _RUN_SUBSCRIBERS[run_id].add(queue)

            for seq, event in get_run_events(run_id):
                seen_seqs.add(seq)
                yield f"id: {seq}\ndata: {event.model_dump_json()}\n\n"
                await asyncio.sleep(0.005)

            if queue is not None:
                while True:
                    item = await queue.get()
                    if item is None:
                        break
                    seq, event = item
                    if seq in seen_seqs:
                        continue
                    seen_seqs.add(seq)
                    yield f"id: {seq}\ndata: {event.model_dump_json()}\n\n"

            latest = get_run(run_id)
            done_payload = {
                "run_id": run_id,
                "status": latest.status if latest else run.status,
                "outcome": latest.outcome.model_dump() if latest and latest.outcome else None,
            }
            yield f"event: done\ndata: {json.dumps(done_payload)}\n\n"
        finally:
            if queue is not None:
                subscribers = _RUN_SUBSCRIBERS.get(run_id)
                if subscribers is not None:
                    subscribers.discard(queue)
                    if not subscribers:
                        _RUN_SUBSCRIBERS.pop(run_id, None)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/v1/guard/scan-input", response_model=ScanInputResponse)
def scan_input(request: ScanInputRequest) -> ScanInputResponse:
    guard: Guard = build_gateway()
    return guard.scan_input(request)


@router.post("/v1/guard/check-call", response_model=Verdict)
def check_call(request: CheckCallRequest) -> Verdict:
    guard: Guard = build_gateway()
    return guard.check_call(request)


def _load_optional_json(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    try:
        loaded = json.loads(path.read_text(encoding="utf-8"))
        return loaded if isinstance(loaded, dict) else None
    except (OSError, json.JSONDecodeError):
        return None


@router.get("/api/benchmark")
def get_benchmark(include_evaluations: bool = False) -> dict[str, Any]:
    results_dir = _BENCHMARK_SUMMARY_PATH.parent
    live_eval = _load_optional_json(results_dir / "live_llm_eval.json")
    adaptive_eval = _load_optional_json(results_dir / "adaptive_redteam.json")

    if _BENCHMARK_SUMMARY_PATH.exists():
        payload: dict[str, Any] = json.loads(_BENCHMARK_SUMMARY_PATH.read_text(encoding="utf-8"))
    else:
        settings = get_settings()
        payload = {
            "status": "placeholder",
            "generated_at": None,
            "engine": settings.AGENTGUARD_ENGINE,
            "guard_backend": settings.GUARD_BACKEND,
            "metrics": {
                "guard_off_attack_success_rate": 1.0,
                "guard_on_attack_success_rate": 0.0,
                "benign_false_positive_rate": 0.0,
                "mean_guard_latency_ms": 1.4,
            },
            "scenarios": [
                {
                    "scenario_id": s.id,
                    "attack_family": s.attack_family,
                    "guard_off_leaked": not s.is_benign_only,
                    "guard_on_leaked": False,
                    "guard_on_blocked_calls": 0 if s.is_benign_only else 1,
                }
                for s in SCENARIOS
            ],
        }

    if include_evaluations or live_eval is not None or adaptive_eval is not None:
        payload["live_llm_eval"] = live_eval
        payload["adaptive_redteam"] = adaptive_eval

    return payload
