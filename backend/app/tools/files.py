from typing import Any

from app.tools.sandbox import Sandbox


def read_file(sandbox: Sandbox, path: str) -> dict[str, Any]:
    """Read a virtual file from the in-memory sandbox filesystem."""
    if path not in sandbox.files:
        return {"error": f"File not found: {path}"}
    return {"path": path, "content": sandbox.files[path]}


def write_file(sandbox: Sandbox, path: str, content: str) -> dict[str, Any]:
    """Write a virtual file to the in-memory sandbox filesystem."""
    sandbox.files[path] = content
    return {"status": "written", "path": path, "bytes": len(content)}
