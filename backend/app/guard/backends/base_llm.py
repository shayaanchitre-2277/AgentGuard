import os
import time

import httpx

from app.config import get_settings
from app.ports import ScoreResult


class BaseLLMBackend:
    """Optional zero-shot LLM classifier via httpx (disabled when LLM_PROVIDER=fake)."""

    def __init__(self, api_url: str | None = None, api_key: str | None = None) -> None:
        self.api_url = api_url or os.getenv("LLM_CLASSIFIER_URL", "")
        self.api_key = api_key or os.getenv("LLM_API_KEY", "")

    def score(self, text: str) -> ScoreResult:
        settings = get_settings()
        if settings.LLM_PROVIDER == "fake":
            raise RuntimeError(
                "BaseLLMBackend is disabled when LLM_PROVIDER=fake. "
                "Use GUARD_BACKEND=fake or configure a live LLM_PROVIDER."
            )
        if not self.api_url or not self.api_key:
            raise RuntimeError(
                "BaseLLMBackend requires LLM_CLASSIFIER_URL and LLM_API_KEY to be set."
            )

        start = time.perf_counter()
        resp = httpx.post(
            self.api_url,
            headers={"Authorization": f"Bearer {self.api_key}"},
            json={"input": text[:4000]},
            timeout=15.0,
        )
        resp.raise_for_status()
        data = resp.json()
        latency_ms = (time.perf_counter() - start) * 1000.0
        return ScoreResult(
            risk=float(data.get("risk", 0.0)),
            label=str(data.get("label", "benign")),
            latency_ms=round(latency_ms, 3),
        )
