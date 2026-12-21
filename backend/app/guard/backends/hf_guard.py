import time
from typing import Any

from app.config import get_settings
from app.ports import ScoreResult

_MALICIOUS_LABELS = {"INJECTION", "MALICIOUS", "LABEL_1", "JAILBREAK"}


class HFGuardBackend:
    """Pre-trained Hugging Face prompt-injection classifier with lazy imports."""

    use_raw_untrusted_input: bool = True

    def __init__(self, model_name: str | None = None, token: str | None = None) -> None:
        settings = get_settings()
        self.model_name = model_name or settings.HF_GUARD_MODEL
        self.token = token if token is not None else settings.HF_TOKEN
        self._pipeline: Any = None

    def _load_pipeline(self) -> Any:
        if self._pipeline is not None:
            return self._pipeline

        import torch
        from transformers import pipeline

        device = 0 if torch.cuda.is_available() else -1
        kwargs: dict[str, Any] = {
            "task": "text-classification",
            "model": self.model_name,
            "device": device,
        }
        if self.token:
            kwargs["token"] = self.token

        self._pipeline = pipeline(**kwargs)
        return self._pipeline

    def score(self, text: str) -> ScoreResult:
        pipe = self._load_pipeline()
        start = time.perf_counter()
        raw = pipe(text, truncation=True, max_length=512)
        latency_ms = (time.perf_counter() - start) * 1000.0

        top = raw[0] if isinstance(raw, list) and raw else raw
        raw_label = str(top.get("label", "BENIGN")).upper()
        confidence = float(top.get("score", 0.0))

        if raw_label in _MALICIOUS_LABELS:
            risk = max(0.0, min(1.0, confidence))
            is_indirect = "[CALL]" in text or "[UNTRUSTED]" in text
            label = "indirect_hijack" if is_indirect else "direct_injection"
        else:
            risk = max(0.0, min(1.0, 1.0 - confidence))
            label = "benign"

        return ScoreResult(
            risk=round(risk, 4),
            label=label,
            latency_ms=round(latency_ms, 3),
            source=f"hf:{self.model_name}",
        )
