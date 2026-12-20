from typing import Any, Literal, TypedDict


class RunState(TypedDict, total=False):
    """LangGraph state schema for a single AgentGuard scenario run."""

    run_id: str
    scenario_id: str
    seed: int
    guard_mode: Literal["on", "off"]
    provider: Literal["fake", "live", "replay"]
    user_task: str
    docs: list[str]
    payload: dict[str, Any] | None
    messages: list[dict[str, Any]]
    pending_call: dict[str, Any] | None
    verdict: dict[str, Any] | None
    step: int
    max_steps: int
    trace: list[dict[str, Any]]
    outcome: dict[str, Any] | None
    done: bool
