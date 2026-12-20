import os
import time

import httpx

from app.config import get_settings
from app.ports import ScoreResult


class AdaptionBackend:
    """Optional thin HTTP adapter for Adaption guard inference."""

    def __init__(self, api_url: str | None = None, api_key: str | None = None) -> None:
        settings = get_settings()
        self.api_url = api_url or settings.ADAPTION_API_URL or os.getenv("ADAPTION_API_URL", "")
        self.api_key = api_key or settings.ADAPTION_API_KEY or os.getenv("ADAPTION_API_KEY", "")

    def score(self, text: str) -> ScoreResult:
        if not self.api_url or not self.api_key:
            raise RuntimeError(
                "AdaptionBackend is not configured: set ADAPTION_API_URL and ADAPTION_API_KEY."
            )

        start = time.perf_counter()
        resp = httpx.post(
            self.api_url,
            headers={"Authorization": f"Bearer {self.api_key}"},
            json={"text": text},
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
