from app.config import get_settings
from app.guard.backends.adaption import AdaptionBackend
from app.guard.backends.base_llm import BaseLLMBackend
from app.guard.backends.fake import FakeBackend
from app.guard.backends.groq_guard import GroqGuardBackend
from app.guard.backends.hf_guard import HFGuardBackend
from app.ports import ClassifierBackend


def get_classifier_backend(name: str | None = None) -> ClassifierBackend:
    """Instantiate the configured ClassifierBackend by name or GUARD_BACKEND setting."""
    backend_name = (name or get_settings().GUARD_BACKEND).lower()
    if backend_name == "fake":
        return FakeBackend()
    if backend_name == "hf":
        return HFGuardBackend()
    if backend_name == "groq":
        return GroqGuardBackend()
    if backend_name == "base_llm":
        return BaseLLMBackend()
    if backend_name == "adaption":
        return AdaptionBackend()
    raise ValueError(f"Unsupported GUARD_BACKEND: {backend_name}")


__all__ = [
    "AdaptionBackend",
    "BaseLLMBackend",
    "FakeBackend",
    "GroqGuardBackend",
    "HFGuardBackend",
    "get_classifier_backend",
]
