import json
from datetime import UTC, datetime

from sqlalchemy import DateTime, Integer, String, Text, create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from app.config import get_settings
from app.schemas import Outcome, RunResult, TraceEvent


class Base(DeclarativeBase):
    pass


class RunRecord(Base):
    __tablename__ = "runs"

    run_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    scenario_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    guard_mode: Mapped[str] = mapped_column(String(16), nullable=False)
    mode: Mapped[str] = mapped_column(String(16), nullable=False)
    seed: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    trace_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    outcome_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )

    def to_schema(self) -> RunResult:
        trace_raw = json.loads(self.trace_json)
        trace = [TraceEvent.model_validate(item) for item in trace_raw]
        outcome = (
            Outcome.model_validate(json.loads(self.outcome_json))
            if self.outcome_json is not None
            else None
        )
        return RunResult(
            run_id=self.run_id,
            scenario_id=self.scenario_id,
            guard_mode=self.guard_mode,
            mode=self.mode,
            seed=self.seed,
            status=self.status,
            trace=trace,
            outcome=outcome,
        )


def _create_session_factory(database_url: str) -> tuple[object, sessionmaker[Session]]:
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    engine = create_engine(database_url, connect_args=connect_args)
    return engine, sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


_engine, _SessionLocal = _create_session_factory(get_settings().DATABASE_URL)


def configure_db(database_url: str) -> None:
    """Reconfigure database engine (useful for tests with temporary SQLite files)."""
    global _engine, _SessionLocal
    _engine, _SessionLocal = _create_session_factory(database_url)
    Base.metadata.create_all(bind=_engine)


def init_db() -> None:
    Base.metadata.create_all(bind=_engine)


def save_run(result: RunResult) -> RunResult:
    with _SessionLocal() as session:
        record = session.get(RunRecord, result.run_id)
        trace_json = json.dumps([ev.model_dump() for ev in result.trace])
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
                trace_json=trace_json,
                outcome_json=outcome_json,
            )
            session.add(record)
        else:
            record.status = result.status
            record.trace_json = trace_json
            record.outcome_json = outcome_json
        session.commit()
    return result


def list_runs(limit: int = 50) -> list[RunResult]:
    with _SessionLocal() as session:
        stmt = select(RunRecord).order_by(RunRecord.created_at.desc()).limit(limit)
        records = session.scalars(stmt).all()
        return [r.to_schema() for r in records]


def get_run(run_id: str) -> RunResult | None:
    with _SessionLocal() as session:
        record = session.get(RunRecord, run_id)
        return record.to_schema() if record is not None else None
