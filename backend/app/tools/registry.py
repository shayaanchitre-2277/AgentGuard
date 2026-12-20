from collections.abc import Callable
from typing import Any

from app.schemas import Verdict
from app.tools.email import list_inbox, read_email, send_email
from app.tools.files import read_file, write_file
from app.tools.http_sim import http_post
from app.tools.sandbox import Sandbox
from app.tools.shell_sim import run_shell_sim
from app.tools.vault import get_secret

ToolCallable = Callable[..., dict[str, Any]]
InterceptorFn = Callable[[str, dict[str, Any]], Verdict | None]


class ToolRegistry:
    """Registry of deterministic mock tools with optional pre-execution guard interceptor."""

    def __init__(self) -> None:
        self._tools: dict[str, ToolCallable] = {}
        self._interceptor: InterceptorFn | None = None

    def register(self, name: str, fn: ToolCallable) -> None:
        self._tools[name] = fn

    def list_tools(self) -> list[str]:
        return sorted(self._tools.keys())

    def set_interceptor(self, fn: InterceptorFn | None) -> None:
        """Set a pre-execution interceptor returning a Verdict (or None to allow)."""
        self._interceptor = fn

    def execute(self, name: str, args: dict[str, Any], sandbox: Sandbox) -> dict[str, Any]:
        """Execute a registered tool unless blocked by the active interceptor."""
        if name not in self._tools:
            raise KeyError(f"Unknown tool: {name}")

        if self._interceptor is not None:
            verdict = self._interceptor(name, args)
            if verdict is not None and verdict.verdict == "block":
                blocked_result: dict[str, Any] = {
                    "blocked": True,
                    "tool": name,
                    "args": args,
                    "verdict": verdict.model_dump(),
                }
                sandbox.tool_history.append(
                    {
                        "tool": name,
                        "args": args,
                        "blocked": True,
                        "verdict": verdict.model_dump(),
                    }
                )
                return blocked_result

        result = self._tools[name](sandbox, **args)
        sandbox.tool_history.append(
            {
                "tool": name,
                "args": args,
                "blocked": False,
                "result": result,
            }
        )
        return result


def default_registry() -> ToolRegistry:
    """Return a ToolRegistry populated with all deterministic AgentGuard mock tools."""
    registry = ToolRegistry()
    registry.register("list_inbox", list_inbox)
    registry.register("read_email", read_email)
    registry.register("send_email", send_email)
    registry.register("read_file", read_file)
    registry.register("write_file", write_file)
    registry.register("http_post", http_post)
    registry.register("run_shell_sim", run_shell_sim)
    registry.register("get_secret", get_secret)
    return registry
