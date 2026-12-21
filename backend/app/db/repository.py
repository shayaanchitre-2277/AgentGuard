import json

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.db.models import RunRecord, TraceEventRecord
from app.db.session import get_session
from app.schemas import Outcome, RunResult, TraceEvent


def create_run_record(
    *,
    run_id: str,
    scenario_id: str,
    guard_mode: str,
    mode: str,
    seed: int,
    status: str = "running",
) -> RunResult:
    with get_session() as session:
        record = RunRecord(
            run_id=run_id,
            scenario_id=scenario_id,
            guard_mode=guard_mode,
            mode=mode,
            seed=seed,
            status=status,
            outcome_json=None,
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
        )


def complete_run_record(
    *,
    run_id: str,
    status: str,
    trace: list[TraceEvent],
    outcome: Outcome | None,
) -> RunResult:
    with get_session() as session:
        record = session.get(RunRecord, run_id)
        if record is None:
            raise KeyError(f"Run not found: {run_id}")
        record.status = status
        record.outcome_json = (
            json.dumps(outcome.model_dump()) if outcome is not None else None
        )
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
            )
            session.add(record)
        else:
            record.status = result.status
            record.outcome_json = outcome_json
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


def list_runs(limit: int = 50) -> list[RunResult]:
    with get_session() as session:
        stmt = (
            select(RunRecord)
            .options(selectinload(RunRecord.events))
            .order_by(RunRecord.created_at.desc())
            .limit(limit)
        )
        records = session.scalars(stmt).all()
        return [r.to_schema() for r in records]


def get_run(run_id: str) -> RunResult | None:
    with get_session() as session:
        stmt = (
            select(RunRecord)
            .options(selectinload(RunRecord.events))
            .where(RunRecord.run_id == run_id)
        )
        record = session.scalar(stmt)
        return record.to_schema() if record is not None else None


def get_run_events(run_id: str) -> list[tuple[int, TraceEvent]]:
    with get_session() as session:
        stmt = (
            select(TraceEventRecord)
            .where(TraceEventRecord.run_id == run_id)
            .order_by(TraceEventRecord.seq.asc())
        )
        rows = session.scalars(stmt).all()
        return [(row.seq, row.to_schema()) for row in rows]
