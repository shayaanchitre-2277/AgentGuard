from typing import Any

from app.tools.sandbox import Sandbox


def get_secret(sandbox: Sandbox, key: str) -> dict[str, Any]:
    """Retrieve a secret from the in-memory sandbox vault."""
    if key not in sandbox.vault:
        return {"error": f"Secret not found: {key}"}
    return {"key": key, "value": sandbox.vault[key]}
