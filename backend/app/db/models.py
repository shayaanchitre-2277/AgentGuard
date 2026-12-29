import json
from datetime import UTC, datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.schemas import Outcome, RunResult, TraceEvent


class Base(DeclarativeBase):
    pass


class Profile(Base):
    __tablename__ = "profiles"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    display_name: Mapped[str] = mapped_column(String(100))


class Workspace(Base):
    __tablename__ = "workspaces"

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    name: Mapped[str] = mapped_column(String(100))
    owner_id: Mapped[UUID] = mapped_column(ForeignKey("profiles.id"), index=True)


class WorkspaceMember(Base):
    __tablename__ = "workspace_members"
    __table_args__ = (CheckConstraint("role IN ('admin','developer','viewer')"),)

    workspace_id: Mapped[UUID] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[UUID] = mapped_column(ForeignKey("profiles.id"), primary_key=True, index=True)
    role: Mapped[str] = mapped_column(String(16))


class RunRecord(Base):
    __tablename__ = "runs"
    workspace_id: Mapped[UUID | None] = mapped_column(ForeignKey("workspaces.id"), index=True)

    run_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    scenario_id: Mapped[str] = mapped_column(String(128), nullable=False, index=True)
    guard_mode: Mapped[str] = mapped_column(String(16), nullable=False)
    mode: Mapped[str] = mapped_column(String(16), nullable=False)
    seed: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    outcome_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    recorded_model: Mapped[str | None] = mapped_column(String(128), nullable=True)
    guard_backend: Mapped[str | None] = mapped_column(String(64), nullable=True)
    guard_source: Mapped[str | None] = mapped_column(String(128), nullable=True)
    recorded_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(UTC),
    )

    events: Mapped[list["TraceEventRecord"]] = relationship(
        back_populates="run",
        cascade="all, delete-orphan",
        order_by="TraceEventRecord.seq",
    )

    def to_schema(self) -> RunResult:
        trace = [ev.to_schema() for ev in self.events]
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
            recorded_model=self.recorded_model,
            guard_backend=self.guard_backend,
            guard_source=self.guard_source,
            recorded_at=self.recorded_at,
        )


class TraceEventRecord(Base):
    __tablename__ = "trace_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("runs.run_id", ondelete="CASCADE"), nullable=False, index=True
    )
    seq: Mapped[int] = mapped_column(Integer, nullable=False)
    agent: Mapped[str] = mapped_column(String(32), nullable=False)
    type: Mapped[str] = mapped_column(String(64), nullable=False)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    ts: Mapped[str] = mapped_column(String(64), nullable=False)

    run: Mapped[RunRecord] = relationship(back_populates="events")

    def to_schema(self) -> TraceEvent:
        return TraceEvent(
            agent=self.agent,  # type: ignore[arg-type]
            type=self.type,
            payload=json.loads(self.payload_json),
            ts=self.ts,
        )
