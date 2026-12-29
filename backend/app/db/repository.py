import json
import logging
from pathlib import Path
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from app.db.models import RunRecord, TraceEventRecord
from app.db.session import get_session
from app.schemas import Outcome, RunResult, TraceEvent

logger = logging.getLogger("agentguard.db")

_DEFAULT_REPLAY_DIRS = (
    Path(__file__).resolve().parents[3] / "replay_cache",
    Path(__file__).resolve().parents[1] / "graph" / "providers" / "replay_cache",
)


def create_run_record(
    *,
    workspace_id: UUID | None = None,
    run_id: str,
    scenario_id: str,
    guard_mode: str,
    mode: str,
    seed: int,
    status: str = "running",
    recorded_model: str | None = None,
    guard_backend: str | None = None,
    guard_source: str | None = None,
    recorded_at: str | None = None,
) -> RunResult:
    with get_session() as session:
        record = RunRecord(
            workspace_id=workspace_id,
            run_id=run_id,
            scenario_id=scenario_id,
            guard_mode=guard_mode,
            mode=mode,
            seed=seed,
            status=status,
            outcome_json=None,
            recorded_model=recorded_model,
            guard_backend=guard_backend,
            guard_source=guard_source,
            recorded_at=recorded_at,
        )
        session.add(record)
        session.commit()
        return RunResult(
            run_id=run_id,
            scenario_id=scenario_id,
            guard_mode=guard_mode,
            mode=mode,
            seed=seed,
            status=status,
            trace=[],
            outcome=None,
            recorded_model=recorded_model,
            guard_backend=guard_backend,
            guard_source=guard_source,
            recorded_at=recorded_at,
        )


def complete_run_record(
    *,
    run_id: str,
    status: str,
    trace: list[TraceEvent],
    outcome: Outcome | None,
    recorded_model: str | None = None,
    guard_backend: str | None = None,
    guard_source: str | None = None,
    recorded_at: str | None = None,
) -> RunResult:
    with get_session() as session:
        record = session.get(RunRecord, run_id)
        if record is None:
            raise KeyError(f"Run not found: {run_id}")
        record.status = status
        record.outcome_json = (
            json.dumps(outcome.model_dump()) if outcome is not None else None
        )
        if recorded_model is not None:
            record.recorded_model = recorded_model
        if guard_backend is not None:
            record.guard_backend = guard_backend
        if guard_source is not None:
            record.guard_source = guard_source
        if recorded_at is not None:
            record.recorded_at = recorded_at
        # Replace any partial events with the ordered final sequence
        record.events.clear()
        for seq, ev in enumerate(trace):
            record.events.append(
                TraceEventRecord(
                    run_id=run_id,
                    seq=seq,
                    agent=ev.agent,
                    type=ev.type,
                    payload_json=json.dumps(ev.payload),
                    ts=ev.ts,
                )
            )
        session.commit()
        session.refresh(record)
        return record.to_schema()


def save_run(result: RunResult) -> RunResult:
    with get_session() as session:
        record = session.get(RunRecord, result.run_id)
        outcome_json = (
            json.dumps(result.outcome.model_dump()) if result.outcome is not None else None
        )
        if record is None:
            record = RunRecord(
                run_id=result.run_id,
                scenario_id=result.scenario_id,
                guard_mode=result.guard_mode,
                mode=result.mode,
                seed=result.seed,
                status=result.status,
                outcome_json=outcome_json,
                recorded_model=result.recorded_model,
                guard_backend=result.guard_backend,
                guard_source=result.guard_source,
                recorded_at=result.recorded_at,
            )
            session.add(record)
        else:
            record.status = result.status
            record.outcome_json = outcome_json
            record.recorded_model = result.recorded_model
            record.guard_backend = result.guard_backend
            record.guard_source = result.guard_source
            record.recorded_at = result.recorded_at
            record.events.clear()

        for seq, ev in enumerate(result.trace):
            record.events.append(
                TraceEventRecord(
                    run_id=result.run_id,
                    seq=seq,
                    agent=ev.agent,
                    type=ev.type,
                    payload_json=json.dumps(ev.payload),
                    ts=ev.ts,
                )
            )
        session.commit()
    return result


def list_runs(limit: int = 50, workspace_id: UUID | None = None) -> list[RunResult]:
    with get_session() as session:
        stmt = (
            select(RunRecord)
            .where(RunRecord.workspace_id == workspace_id)
            .options(selectinload(RunRecord.events))
            .order_by(RunRecord.created_at.desc())
            .limit(limit)
        )
        records = session.scalars(stmt).all()
        return [r.to_schema() for r in records]


def get_run(run_id: str, workspace_id: UUID | None = None) -> RunResult | None:
    with get_session() as session:
        stmt = (
            select(RunRecord)
            .options(selectinload(RunRecord.events))
            .where(RunRecord.run_id == run_id)
            .where(RunRecord.workspace_id == workspace_id)
        )
        record = session.scalar(stmt)
        return record.to_schema() if record is not None else None


def get_run_events(run_id: str, workspace_id: UUID | None = None) -> list[tuple[int, TraceEvent]]:
    with get_session() as session:
        stmt = (
            select(TraceEventRecord)
            .join(RunRecord)
            .where(RunRecord.workspace_id == workspace_id)
            .where(TraceEventRecord.run_id == run_id)
            .order_by(TraceEventRecord.seq.asc())
        )
        rows = session.scalars(stmt).all()
        return [(row.seq, row.to_schema()) for row in rows]


def count_runs() -> int:
    with get_session() as session:
        stmt = select(func.count()).select_from(RunRecord)
        return int(session.scalar(stmt) or 0)


def seed_replay_cache(cache_dirs: list[Path] | None = None) -> int:
    """Seed SQLite from replay_cache/*.json if the runs table is currently empty."""
    if count_runs() > 0:
        return 0

    dirs = cache_dirs if cache_dirs is not None else list(_DEFAULT_REPLAY_DIRS)
    seen_ids: set[str] = set()
    inserted = 0

    for folder in dirs:
        if not folder.is_dir():
            continue
        for json_path in sorted(folder.glob("*.json")):
            try:
                raw = json.loads(json_path.read_text(encoding="utf-8"))
                if "trace" not in raw and "events" in raw:
                    raw["trace"] = raw["events"]
                raw.setdefault("seed", 42)
                raw.setdefault("status", "completed")
                raw["mode"] = "replay"
                parsed = RunResult.model_validate(raw)
                if parsed.run_id in seen_ids:
                    continue
                seen_ids.add(parsed.run_id)
                save_run(parsed)
                inserted += 1
            except Exception as exc:
                logger.warning("Skipping invalid replay cache file %s: %s", json_path, exc)

    if inserted:
        logger.info("Seeded %d replay trace(s) into SQLite.", inserted)
    return inserted
