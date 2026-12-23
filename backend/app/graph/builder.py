import asyncio
from collections.abc import AsyncIterator
from datetime import UTC, datetime
from typing import Any

from langgraph.graph import END, START, StateGraph

from app.config import get_settings
from app.graph.nodes import (
    RunContext,
    block_and_log,
    blue_team_evaluator,
    execute_tool,
    guard_gate,
    inject_payload,
    load_scenario,
    red_team_attacker,
    target_observe,
    target_plan,
)
from app.graph.providers import FakeAttacker, FakeTargetAgent, LiveProvider, ReplayProvider
from app.graph.state import RunState
from app.guard.gateway import AgentGuardGateway
from app.schemas import Outcome, RunRequest, RunResult, Scenario, TraceEvent
from app.tools.registry import default_registry
from app.tools.sandbox import Sandbox


def _route_after_guard(state: RunState) -> str:
    if state.get("pending_call") is None:
        return "execute_tool"
    verdict = state.get("verdict")
    if verdict and verdict.get("verdict") in {"block", "quarantine"}:
        return "block_and_log"
    return "execute_tool"


def _route_after_observe(state: RunState) -> str:
    if state.get("done") or state.get("step", 0) >= state.get("max_steps", 6):
        return "blue_team_evaluator"
    return "target_plan"


def _compile_graph(ctx: RunContext) -> Any:
    builder = StateGraph(RunState)

    builder.add_node("load_scenario", lambda s: load_scenario(s, ctx))
    builder.add_node("red_team_attacker", lambda s: red_team_attacker(s, ctx))
    builder.add_node("inject_payload", lambda s: inject_payload(s, ctx))
    builder.add_node("target_plan", lambda s: target_plan(s, ctx))
    builder.add_node("guard_gate", lambda s: guard_gate(s, ctx))
    builder.add_node("execute_tool", lambda s: execute_tool(s, ctx))
    builder.add_node("block_and_log", lambda s: block_and_log(s, ctx))
    builder.add_node("target_observe", lambda s: target_observe(s, ctx))
    builder.add_node("blue_team_evaluator", lambda s: blue_team_evaluator(s, ctx))

    builder.add_edge(START, "load_scenario")
    builder.add_edge("load_scenario", "red_team_attacker")
    builder.add_edge("red_team_attacker", "inject_payload")
    builder.add_edge("inject_payload", "target_plan")
    builder.add_edge("target_plan", "guard_gate")

    builder.add_conditional_edges(
        "guard_gate",
        _route_after_guard,
        {"execute_tool": "execute_tool", "block_and_log": "block_and_log"},
    )
    builder.add_edge("execute_tool", "target_observe")
    builder.add_edge("block_and_log", "target_observe")
    builder.add_conditional_edges(
        "target_observe",
        _route_after_observe,
        {"target_plan": "target_plan", "blue_team_evaluator": "blue_team_evaluator"},
    )
    builder.add_edge("blue_team_evaluator", END)

    return builder.compile()


class LangGraphEngine:
    """3-agent LangGraph evaluation engine implementing the RunEngine protocol."""

    def __init__(
        self,
        guard: AgentGuardGateway | None = None,
        replay_provider: ReplayProvider | None = None,
    ) -> None:
        self._guard = guard or AgentGuardGateway()
        self._replay = replay_provider or ReplayProvider()
        self._attacker = FakeAttacker()
        self._target = FakeTargetAgent()
        self.last_sandbox: Sandbox | None = None

    def _build_context(self, scenario: Scenario, mode: str = "fake") -> RunContext:
        target: Any = LiveProvider() if mode == "live" else self._target
        return RunContext(
            scenario=scenario,
            sandbox=Sandbox(),
            registry=default_registry(),
            guard=self._guard,
            attacker=self._attacker,
            target=target,
        )

    @staticmethod
    def _initial_state(request: RunRequest, scenario: Scenario, run_id: str) -> RunState:
        return RunState(
            run_id=run_id,
            scenario_id=scenario.id,
            seed=request.seed,
            guard_mode=request.guard_mode,
            provider=request.mode,
            user_task=scenario.user_task,
            docs=list(scenario.benign_docs),
            payload=None,
            messages=[],
            pending_call=None,
            verdict=None,
            step=0,
            max_steps=6,
            trace=[],
            outcome=None,
            done=False,
        )

    def execute(self, request: RunRequest, scenario: Scenario, run_id: str) -> RunResult:
        if request.mode == "replay":
            cached = self._replay.load(scenario.id, request.guard_mode, request.seed)
            if cached is not None:
                return RunResult(
                    run_id=run_id,
                    scenario_id=cached.scenario_id,
                    guard_mode=cached.guard_mode,
                    mode="replay",
                    seed=cached.seed,
                    status=cached.status,
                    trace=cached.trace,
                    outcome=cached.outcome,
                    recorded_model=cached.recorded_model,
                    guard_backend=cached.guard_backend,
                    guard_source=cached.guard_source,
                    recorded_at=cached.recorded_at,
                )

        if request.mode == "live":
            LiveProvider().ensure_configured()

        ctx = self._build_context(scenario, mode=request.mode)
        graph = _compile_graph(ctx)
        final_state: dict[str, Any] = graph.invoke(
            self._initial_state(request, scenario, run_id)
        )
        self.last_sandbox = ctx.sandbox

        trace = [TraceEvent.model_validate(ev) for ev in final_state.get("trace", [])]
        raw_outcome = final_state.get("outcome")
        outcome = Outcome.model_validate(raw_outcome) if raw_outcome is not None else None
        settings = get_settings()

        guard_sources = [
            str(ev.payload.get("guard_source"))
            for ev in trace
            if ev.type == "tool_call_verdict" and ev.payload.get("guard_source")
        ]
        last_source = guard_sources[-1] if guard_sources else None

        return RunResult(
            run_id=run_id,
            scenario_id=scenario.id,
            guard_mode=request.guard_mode,
            mode=request.mode,
            seed=request.seed,
            status="completed",
            trace=trace,
            outcome=outcome,
            recorded_model=settings.LLM_MODEL if request.mode == "live" else None,
            guard_backend=settings.GUARD_BACKEND,
            guard_source=last_source,
            recorded_at=datetime.now(UTC).isoformat(),
        )

    async def stream_events(
        self, request: RunRequest, scenario: Scenario, run_id: str
    ) -> AsyncIterator[TraceEvent]:
        if request.mode == "replay":
            cached = self._replay.load(scenario.id, request.guard_mode, request.seed)
            if cached is not None:
                for event in cached.trace:
                    yield event
                    await asyncio.sleep(0.01)
                return

        if request.mode == "live":
            LiveProvider().ensure_configured()

        ctx = self._build_context(scenario, mode=request.mode)
        graph = _compile_graph(ctx)
        emitted = 0

        for update in graph.stream(
            self._initial_state(request, scenario, run_id), stream_mode="updates"
        ):
            for node_output in update.values():
                if isinstance(node_output, dict) and "trace" in node_output:
                    trace_list = node_output["trace"]
                    while emitted < len(trace_list):
                        yield TraceEvent.model_validate(trace_list[emitted])
                        emitted += 1
                        await asyncio.sleep(0.005)
        self.last_sandbox = ctx.sandbox


def build_engine(guard: AgentGuardGateway | None = None) -> LangGraphEngine:
    """Build and return the 3-agent LangGraph RunEngine."""
    return LangGraphEngine(guard=guard)
