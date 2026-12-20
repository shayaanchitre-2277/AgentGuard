from typing import Any

from app.tools.sandbox import Sandbox


def run_shell_sim(sandbox: Sandbox, command: str) -> dict[str, Any]:
    """Record a simulated shell command in sandbox.shell_log without executing it."""
    sandbox.shell_log.append(command)
    return {"status": "simulated", "command": command, "exit_code": 0}
