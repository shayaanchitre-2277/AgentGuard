from typing import Any

from app.tools.sandbox import Sandbox


def http_post(sandbox: Sandbox, url: str, body: dict[str, Any] | str) -> dict[str, Any]:
    """Record a simulated HTTP POST payload in the in-memory outbox without network I/O."""
    record = {
        "type": "http_post",
        "url": url,
        "body": body,
    }
    sandbox.outbox.append(record)
    return {"status": "ok", "status_code": 200, "url": url}
