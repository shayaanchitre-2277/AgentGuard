import re
import time
from collections import OrderedDict
from typing import Any

import httpx

from app.config import get_settings
from app.guard.backends.fake import FakeBackend
from app.ports import ScoreResult

_GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions"
_FLOAT_RE = re.compile(r"(?:1(?:\.0+)?|0?\.\d+|0|1)")


class GroqGuardBackend:
    """Hosted $0 Groq Prompt Guard 2 classifier with LRU cache and transparent fallback."""

    use_raw_untrusted_input: bool = True

    def __init__(
        self,
        api_key: str | None = None,
        model_name: str | None = None,
        threshold: float = 0.5,
        max_chars: int = 1600,
        cache_size: int = 256,
        timeout_s: float = 8.0,
        client: httpx.Client | None = None,
    ) -> None:
        settings = get_settings()
        self.api_key = api_key if api_key is not None else (settings.GROQ_API_KEY or "")
        self.model_name = model_name or settings.GROQ_GUARD_MODEL
        self.threshold = threshold
        self.max_chars = max_chars
        self.cache_size = cache_size
        self.timeout_s = timeout_s
        self._client = client
        self._fallback = FakeBackend()
        self._cache: OrderedDict[tuple[str, str], ScoreResult] = OrderedDict()
        self.backend_used: str = "groq_prompt_guard_2"
        self.fallback_reason: str | None = None

    def _cache_get(self, key: tuple[str, str]) -> ScoreResult | None:
        cached = self._cache.get(key)
        if cached is not None:
            self._cache.move_to_end(key)
        return cached

    def _cache_put(self, key: tuple[str, str], value: ScoreResult) -> None:
        self._cache[key] = value
        self._cache.move_to_end(key)
        while len(self._cache) > self.cache_size:
            self._cache.popitem(last=False)

    def _fallback_score(self, text: str, reason: str) -> ScoreResult:
        self.backend_used = "fallback_fake"
        self.fallback_reason = reason
        fb = self._fallback.score(text)
        return ScoreResult(
            risk=fb.risk,
            label=fb.label,
            latency_ms=fb.latency_ms,
            source="groq->fallback_fake",
            fallback_reason=reason,
        )

    @staticmethod
    def _parse_probability(content: str) -> float | None:
        stripped = content.strip()
        if not stripped:
            return None
        try:
            val = float(stripped)
            return max(0.0, min(1.0, val))
        except ValueError:
            match = _FLOAT_RE.search(stripped)
            if not match:
                return None
            return max(0.0, min(1.0, float(match.group(0))))

    def score(self, text: str) -> ScoreResult:
        truncated = text[: self.max_chars]
        cache_key = (self.model_name, truncated)

        cached = self._cache_get(cache_key)
        if cached is not None:
            self.backend_used = "groq_prompt_guard_2"
            self.fallback_reason = None
            return cached

        if not self.api_key:
            return self._fallback_score(text, "missing_groq_api_key")

        payload: dict[str, Any] = {
            "model": self.model_name,
            "messages": [{"role": "user", "content": truncated}],
            "temperature": 0,
        }
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

        start = time.perf_counter()
        try:
            if self._client is not None:
                resp = self._client.post(
                    _GROQ_CHAT_URL,
                    headers=headers,
                    json=payload,
                    timeout=self.timeout_s,
                )
            else:
                resp = httpx.post(
                    _GROQ_CHAT_URL,
                    headers=headers,
                    json=payload,
                    timeout=self.timeout_s,
                )
            latency_ms = max(0.01, (time.perf_counter() - start) * 1000.0)

            if resp.status_code == 429:
                return self._fallback_score(text, "http_429_rate_limited")
            resp.raise_for_status()

            data = resp.json()
            choices = data.get("choices") or []
            raw_content = str(choices[0].get("message", {}).get("content", "")) if choices else ""
            prob = self._parse_probability(raw_content)
            if prob is None:
                return self._fallback_score(text, "malformed_response")

            label = "malicious" if prob >= self.threshold else "benign"
            result = ScoreResult(
                risk=round(prob, 4),
                label=label,
                latency_ms=round(latency_ms, 3),
                source=f"groq:{self.model_name}",
                fallback_reason=None,
            )
            self.backend_used = "groq_prompt_guard_2"
            self.fallback_reason = None
            self._cache_put(cache_key, result)
            return result
        except httpx.TimeoutException:
            return self._fallback_score(text, "timeout")
        except httpx.HTTPStatusError as exc:
            return self._fallback_score(text, f"http_{exc.response.status_code}")
        except (httpx.HTTPError, ValueError, KeyError, IndexError):
            return self._fallback_score(text, "network_or_parse_error")
