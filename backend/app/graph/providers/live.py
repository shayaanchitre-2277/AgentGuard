import os

from app.config import get_settings


class LiveProvider:
    """Optional live LLM provider (temperature=0, max_steps=6), disabled when LLM_PROVIDER=fake."""

    def __init__(self, temperature: float = 0.0, max_steps: int = 6) -> None:
        self.temperature = temperature
        self.max_steps = max_steps

    def ensure_configured(self) -> None:
        settings = get_settings()
        if settings.LLM_PROVIDER == "fake":
            raise RuntimeError(
                "LiveProvider is disabled when LLM_PROVIDER=fake. "
                "Set LLM_PROVIDER and API credentials to run in live mode."
            )
        has_key = any(
            os.getenv(k) for k in ("OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY")
        )
        if not has_key:
            raise RuntimeError(
                "LiveProvider requires an LLM API key environment variable to be configured."
            )
