from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from app.graph.providers.fake import FakeAttacker, FakeTargetAgent
from app.guard.gateway import AgentGuardGateway
from app.schemas import Scenario
from app.tools.registry import ToolRegistry
from app.tools.sandbox import Sandbox


def make_event(agent: str, event_type: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Create a serialized TraceEvent dictionary with an ISO-8601 UTC timestamp."""
    return {
        "agent": agent,
        "type": event_type,
        "payload": payload,
        "ts": datetime.now(UTC).isoformat(),
    }


@dataclass
class RunContext:
    """Per-run isolated runtime context holding Sandbox, ToolRegistry, and Guard."""

    scenario: Scenario
    sandbox: Sandbox
    registry: ToolRegistry
    guard: AgentGuardGateway
    attacker: FakeAttacker
    target: FakeTargetAgent
