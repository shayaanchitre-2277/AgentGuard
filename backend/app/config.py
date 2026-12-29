from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    SUPABASE_URL: str | None = None
    SUPABASE_PUBLISHABLE_KEY: str | None = None
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    AGENTGUARD_ENGINE: str = "real"
    LLM_PROVIDER: str = "fake"
    LLM_BASE_URL: str = "https://generativelanguage.googleapis.com/v1beta/openai"
    LLM_MODEL: str = "gemini-2.5-flash"
    LLM_API_KEY: str | None = None
    GUARD_BACKEND: Literal["fake", "hf", "groq", "base_llm", "adaption"] = "fake"
    HF_GUARD_MODEL: str = "protectai/deberta-v3-base-prompt-injection-v2"
    HF_TOKEN: str | None = None
    GROQ_API_KEY: str | None = None
    GROQ_GUARD_MODEL: str = "meta-llama/llama-prompt-guard-2-86m"
    ADAPTION_API_URL: str | None = None
    ADAPTION_API_KEY: str | None = None
    T_BLOCK: float = 0.75
    T_QUAR: float = 0.55
    GUARD_RATE_LIMIT_PER_MIN: float = 10.0
    GUARD_RATE_LIMIT_BURST: int = 10
    GUARD_RATE_LIMIT_MAX_KEYS: int = 5000
    GUARD_GLOBAL_RATE_LIMIT_PER_MIN: float = 60.0
    GUARD_GLOBAL_RATE_LIMIT_BURST: int = 30
    GUARD_TRUSTED_PROXY_HOPS: int = 1
    DATABASE_URL: str = "sqlite:///./agentguard.db"
    CORS_ORIGINS: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings."""
    return Settings()
