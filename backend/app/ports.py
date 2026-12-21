from collections.abc import AsyncIterator
from typing import Protocol, runtime_checkable

from pydantic import BaseModel, ConfigDict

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


class ScoreResult(BaseModel):
    model_config = ConfigDict(frozen=True)

    risk: float
    label: str
    latency_ms: float
    source: str = ""
    fallback_reason: str | None = None


@runtime_checkable
class ClassifierBackend(Protocol):
    def score(self, text: str) -> ScoreResult:
        """Score text for prompt injection / hijack risk."""
        ...


@runtime_checkable
class Guard(Protocol):
    def scan_input(self, request: ScanInputRequest) -> ScanInputResponse:
        """Scan untrusted input content for prompt injection signals."""
        ...

    def check_call(self, request: CheckCallRequest) -> Verdict:
        """Evaluate a proposed tool call before execution."""
        ...


@runtime_checkable
class RunEngine(Protocol):
    def execute(self, request: RunRequest, scenario: Scenario, run_id: str) -> RunResult:
        """Execute a scenario run synchronously and return the full RunResult."""
        ...

    def stream_events(
        self, request: RunRequest, scenario: Scenario, run_id: str
    ) -> AsyncIterator[TraceEvent]:
        """Stream ordered TraceEvents for a scenario run."""
        ...
