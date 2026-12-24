import json
from collections.abc import AsyncIterator
from typing import Any

import httpx
import pytest

from app.config import get_settings
from app.db import configure_db
from app.main import app
from app.schemas import TraceEvent


@pytest.fixture(autouse=True)
def _offline_env_and_db(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.api.routes import reset_rate_limiter

    monkeypatch.setenv("LLM_PROVIDER", "fake")
    monkeypatch.setenv("GUARD_BACKEND", "fake")
    monkeypatch.setenv("AGENTGUARD_ENGINE", "real")
    get_settings.cache_clear()
    reset_rate_limiter()
    configure_db("sqlite:///:memory:")


@pytest.fixture()
async def async_client() -> AsyncIterator[httpx.AsyncClient]:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


def parse_sse_events(raw_sse: str) -> tuple[list[TraceEvent], dict[str, Any] | None]:
    events: list[TraceEvent] = []
    done_payload: dict[str, Any] | None = None

    for block in raw_sse.strip().split("\n\n"):
        if not block.strip():
            continue
        lines = block.splitlines()
        is_done = any(line.startswith("event: done") for line in lines)
        for line in lines:
            if line.startswith("data: "):
                data = json.loads(line[len("data: ") :])
                if is_done:
                    done_payload = data
                else:
                    events.append(TraceEvent.model_validate(data))

    return events, done_payload
