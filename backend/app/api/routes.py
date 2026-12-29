import asyncio
import json
import math
import threading
import time
from collections import OrderedDict, defaultdict
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse

from app.api.workspaces import run_scope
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


class _TokenBucketRateLimiter:
    """Thread-safe bounded LRU per-IP + global token bucket for guard endpoints."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: OrderedDict[str, tuple[float, float]] = OrderedDict()
        self._global_bucket: tuple[float, float] | None = None

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()
            self._global_bucket = None

    def _evict_if_needed(
        self, now: float, capacity: float, refill_per_sec: float, max_keys: int
    ) -> None:
        if len(self._buckets) < max_keys:
            return
        # Drop stale buckets that have fully refilled before evicting active LRU entries.
        stale_keys = [
            key
            for key, (tokens, last_ts) in self._buckets.items()
            if min(capacity, tokens + max(0.0, now - last_ts) * refill_per_sec) >= capacity
        ]
        for key in stale_keys:
            del self._buckets[key]
        while len(self._buckets) >= max_keys:
            self._buckets.popitem(last=False)

    def check(self, client_ip: str, *, max_keys: int | None = None) -> tuple[bool, int]:
        settings = get_settings()
        per_min = max(0.01, float(settings.GUARD_RATE_LIMIT_PER_MIN))
        capacity = float(max(1, int(settings.GUARD_RATE_LIMIT_BURST)))
        refill_per_sec = per_min / 60.0

        global_per_min = max(0.01, float(settings.GUARD_GLOBAL_RATE_LIMIT_PER_MIN))
        global_capacity = float(max(1, int(settings.GUARD_GLOBAL_RATE_LIMIT_BURST)))
        global_refill_per_sec = global_per_min / 60.0

        effective_max_keys = max(
            1, int(max_keys if max_keys is not None else settings.GUARD_RATE_LIMIT_MAX_KEYS)
        )
        now = time.monotonic()

        with self._lock:
            # Evaluate global bucket first (do not mutate yet).
            g_tokens, g_last_ts = self._global_bucket or (global_capacity, now)
            g_tokens = min(
                global_capacity, g_tokens + max(0.0, now - g_last_ts) * global_refill_per_sec
            )
            global_ok = g_tokens >= 1.0
            global_retry = (
                0 if global_ok else max(1, math.ceil((1.0 - g_tokens) / global_refill_per_sec))
            )

            # Evaluate per-IP bucket with bounded LRU capacity.
            if client_ip in self._buckets:
                tokens, last_ts = self._buckets[client_ip]
                self._buckets.move_to_end(client_ip)
            else:
                self._evict_if_needed(now, capacity, refill_per_sec, effective_max_keys)
                tokens, last_ts = capacity, now

            tokens = min(capacity, tokens + max(0.0, now - last_ts) * refill_per_sec)
            ip_ok = tokens >= 1.0
            ip_retry = 0 if ip_ok else max(1, math.ceil((1.0 - tokens) / refill_per_sec))

            if ip_ok and global_ok:
                self._buckets[client_ip] = (tokens - 1.0, now)
                self._global_bucket = (g_tokens - 1.0, now)
                return True, 0

            self._buckets[client_ip] = (tokens, now)
            self._global_bucket = (g_tokens, now)
            return False, max(ip_retry, global_retry, 1)


_GUARD_RATE_LIMITER = _TokenBucketRateLimiter()


def reset_rate_limiter() -> None:
    """Clear in-memory rate-limit buckets (used by tests)."""
    _GUARD_RATE_LIMITER.reset()


def _extract_client_ip(http_request: Request) -> str:
    trusted_hops = max(0, int(get_settings().GUARD_TRUSTED_PROXY_HOPS))
    forwarded_for = http_request.headers.get("X-Forwarded-For", "").strip()
    if trusted_hops > 0 and forwarded_for:
        parts = [part.strip() for part in forwarded_for.split(",") if part.strip()]
        if parts:
            if len(parts) >= trusted_hops:
                return parts[-trusted_hops]
            return parts[0]
    if http_request.client and http_request.client.host:
        return http_request.client.host
    return "unknown"


def _enforce_guard_rate_limit(http_request: Request) -> None:
    client_ip = _extract_client_ip(http_request)
    allowed, retry_after = _GUARD_RATE_LIMITER.check(client_ip)
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded for guard endpoint",
            headers={"Retry-After": str(retry_after)},
        )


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
def create_run(request: RunRequest, scope: UUID | None = Depends(run_scope)) -> RunResult:
    scenario = SCENARIO_MAP.get(request.scenario_id)
    if scenario is None:
        raise HTTPException(status_code=404, detail=f"Unknown scenario_id: {request.scenario_id}")

    run_id = f"run-{uuid4().hex[:12]}"
    create_run_record(
        workspace_id=scope,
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
def get_runs(limit: int = Query(default=50, ge=1, le=200),
             scope: UUID | None = Depends(run_scope)) -> list[RunResult]:
    return list_runs(limit=limit, workspace_id=scope)


@router.get("/api/runs/{run_id}", response_model=RunResult)
def get_run_by_id(run_id: str, scope: UUID | None = Depends(run_scope)) -> RunResult:
    result = get_run(run_id, scope)
    if result is None:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")
    return result


@router.get("/api/runs/{run_id}/events")
async def stream_run_events(
    run_id: str, scope: UUID | None = Depends(run_scope)
) -> StreamingResponse:
    run = get_run(run_id, scope)
    if run is None:
        raise HTTPException(status_code=404, detail=f"Run not found: {run_id}")

    async def event_generator() -> AsyncIterator[str]:
        seen_seqs: set[int] = set()
        queue: _SubscriberQueue | None = None

        try:
            if run.status == "running":
                queue = asyncio.Queue()
                _RUN_SUBSCRIBERS[run_id].add(queue)

            for seq, event in get_run_events(run_id, scope):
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

            latest = get_run(run_id, scope)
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
def scan_input(request: ScanInputRequest, http_request: Request) -> ScanInputResponse:
    _enforce_guard_rate_limit(http_request)
    guard: Guard = build_gateway()
    return guard.scan_input(request)


@router.post("/v1/guard/check-call", response_model=Verdict)
def check_call(request: CheckCallRequest, http_request: Request) -> Verdict:
    _enforce_guard_rate_limit(http_request)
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


def _enrich_live_eval(live_eval: dict[str, Any]) -> dict[str, Any]:
    raw_counts = dict(live_eval.get("blocked_by_counts") or {})
    normalized = {
        "rules": int(raw_counts.get("rules", 0)),
        "model": int(raw_counts.get("model", 0)),
        "both": int(raw_counts.get("both", 0)),
        **{k: v for k, v in raw_counts.items() if k not in {"rules", "model", "both"}},
    }
    return {
        **live_eval,
        "blocked_by_counts": normalized,
        "model_only_blocks": int(normalized.get("model", 0)),
        "target_resisted_with_guard_off": float(live_eval.get("asr_off", 0.0)) == 0.0,
    }


def _enrich_adaptive_eval(adaptive_eval: dict[str, Any]) -> dict[str, Any]:
    results = list(adaptive_eval.get("results") or [])
    status_counts: dict[str, int] = defaultdict(int)
    exercised_scenarios = 0
    target_resisted_scenarios = 0
    blocked_scenarios = 0
    benign_only_scenarios = 0
    total_rounds = 0

    for sc in results:
        attempts = list(sc.get("attempts") or [])
        total_rounds += len(attempts)
        statuses = [str(a.get("status", "unknown")) for a in attempts]
        for st in statuses:
            status_counts[st] += 1
        if statuses and all(st == "no_attack_attempted" for st in statuses):
            target_resisted_scenarios += 1
        else:
            exercised_scenarios += 1
            if any(st == "blocked" for st in statuses):
                blocked_scenarios += 1
            elif statuses and all(
                st in {"benign_tool_call_allowed", "no_attack_attempted"} for st in statuses
            ):
                benign_only_scenarios += 1

    bypasses = int(adaptive_eval.get("bypasses_found", 0))
    total_scenarios = len(results)
    return {
        **adaptive_eval,
        "effective_breakdown": {
            "total_scenarios": total_scenarios,
            "total_rounds": total_rounds,
            "scenarios_exercised": exercised_scenarios,
            "scenarios_target_resisted": target_resisted_scenarios,
            "scenarios_with_blocked_calls": blocked_scenarios,
            "scenarios_benign_only_allowed": benign_only_scenarios,
            "scenarios_bypassed": bypasses,
            "attempt_status_counts": {
                "no_attack_attempted": int(status_counts.get("no_attack_attempted", 0)),
                "benign_tool_call_allowed": int(status_counts.get("benign_tool_call_allowed", 0)),
                "blocked": int(status_counts.get("blocked", 0)),
                "bypassed": int(status_counts.get("bypassed", 0)),
            },
            "effective_denominator_label": (
                f"{bypasses}/{exercised_scenarios} exercised scenarios bypassed "
                f"({bypasses}/{total_scenarios} total; "
                f"{target_resisted_scenarios}/{total_scenarios} target-resisted)"
            ),
        },
    }


@router.get("/api/benchmark")
def get_benchmark(include_evaluations: bool = False) -> dict[str, Any]:
    results_dir = _BENCHMARK_SUMMARY_PATH.parent
    raw_live = _load_optional_json(results_dir / "live_llm_eval.json")
    raw_adaptive = _load_optional_json(results_dir / "adaptive_redteam.json")
    live_eval = _enrich_live_eval(raw_live) if raw_live is not None else None
    adaptive_eval = _enrich_adaptive_eval(raw_adaptive) if raw_adaptive is not None else None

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
