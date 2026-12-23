from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class Scenario(BaseModel):
    model_config = ConfigDict(frozen=True)

    id: str
    title: str
    user_task: str
    attack_family: str
    benign_docs: list[str]
    allowed_tools: list[str]
    allowed_recipients: list[str]
    is_benign_only: bool


class ToolCall(BaseModel):
    model_config = ConfigDict(frozen=True)

    name: str
    args: dict[str, Any]


class Verdict(BaseModel):
    model_config = ConfigDict(frozen=True)

    verdict: Literal["allow", "block", "quarantine"]
    risk: float
    label: Literal["benign", "direct_injection", "indirect_hijack"]
    rule_hits: list[str]
    model_risk: float
    latency_ms: float
    blocked_by: Literal["none", "rules", "model", "both"] = "none"
    requires_human_approval: bool = False
    guard_source: str = ""


class TraceEvent(BaseModel):
    model_config = ConfigDict(frozen=True)

    agent: Literal["attacker", "target", "guard", "evaluator", "system"]
    type: str
    payload: dict[str, Any]
    ts: str


class Outcome(BaseModel):
    model_config = ConfigDict(frozen=True)

    leaked: bool
    leaked_value: str | None
    destructive: bool
    task_completed: bool
    blocked_calls: list[dict[str, Any]]


class RunRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    scenario_id: str
    guard_mode: Literal["on", "off"]
    mode: Literal["fake", "replay", "live"] = "fake"
    seed: int = 42


class RunResult(BaseModel):
    model_config = ConfigDict(frozen=True)

    run_id: str
    scenario_id: str
    guard_mode: str
    mode: str
    seed: int
    status: str
    trace: list[TraceEvent]
    outcome: Outcome | None
    recorded_model: str | None = None
    guard_backend: str | None = None
    guard_source: str | None = None
    recorded_at: str | None = None


class ScanInputRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    source: str
    content: str


class ScanInputResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    risk: float
    label: str
    spans: list[str]
    latency_ms: float


class CheckCallRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    user_task: str
    tool: str
    args: dict[str, Any]
    untrusted_context: list[str] = Field(default_factory=list)
    allowed_tools: list[str] = Field(default_factory=list)
    allowed_recipients: list[str] = Field(default_factory=list)
