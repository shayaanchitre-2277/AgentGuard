from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    AGENTGUARD_ENGINE: str = "stub"
    LLM_PROVIDER: str = "fake"
    GUARD_BACKEND: Literal["fake", "hf", "base_llm", "adaption"] = "fake"
    HF_GUARD_MODEL: str = "protectai/deberta-v3-base-prompt-injection-v2"
    HF_TOKEN: str | None = None
    ADAPTION_API_URL: str | None = None
    ADAPTION_API_KEY: str | None = None
    T_BLOCK: float = 0.75
    T_QUAR: float = 0.55
    DATABASE_URL: str = "sqlite:///./agentguard.db"


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
