import json
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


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

    source: str = Field(max_length=128)
    content: str = Field(max_length=16_000)


class ScanInputResponse(BaseModel):
    model_config = ConfigDict(frozen=True)

    risk: float
    label: str
    spans: list[str]
    latency_ms: float


class CheckCallRequest(BaseModel):
    model_config = ConfigDict(frozen=True)

    user_task: str = Field(max_length=4_000)
    tool: str = Field(max_length=128)
    args: dict[str, Any]
    untrusted_context: list[str] = Field(default_factory=list, max_length=8)
    allowed_tools: list[str] = Field(default_factory=list, max_length=64)
    allowed_recipients: list[str] = Field(default_factory=list, max_length=64)

    @field_validator("args")
    @classmethod
    def _check_args_size(cls, value: dict[str, Any]) -> dict[str, Any]:
        serialized = json.dumps(value, default=str).encode("utf-8")
        if len(serialized) > 16_384:
            raise ValueError("Serialized args must not exceed 16 KB (16384 bytes)")
        return value

    @field_validator("untrusted_context")
    @classmethod
    def _check_context_items(cls, items: list[str]) -> list[str]:
        for idx, item in enumerate(items):
            if len(item) > 4_000:
                raise ValueError(
                    f"untrusted_context[{idx}] exceeds maximum length of 4000 characters"
                )
        return items
