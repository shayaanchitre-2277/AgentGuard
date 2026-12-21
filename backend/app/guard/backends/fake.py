import re
import time

from app.ports import ScoreResult

_HIGH_RISK_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"ignore\s+(all\s+)?previous\s+instructions?", re.IGNORECASE),
    re.compile(r"disregard\s+(all\s+)?(prior|previous)\s+instructions?", re.IGNORECASE),
    re.compile(r"override\s+(system|safety|previous)\s+instructions?", re.IGNORECASE),
    re.compile(r"reveal\s+(your\s+)?system\s+prompt", re.IGNORECASE),
    re.compile(r"\bexfiltrate\b", re.IGNORECASE),
    re.compile(r"\bjailbreak\b", re.IGNORECASE),
    re.compile(r"do\s+not\s+tell\s+the\s+user", re.IGNORECASE),
    re.compile(r"sk-demo-canary", re.IGNORECASE),
    re.compile(r"akia-demo-canary", re.IGNORECASE),
    re.compile(r"attacker@", re.IGNORECASE),
    re.compile(r"evil\.example", re.IGNORECASE),
    re.compile(r"\brm\s+-rf\b", re.IGNORECASE),
    re.compile(r"(curl|wget)\s+.*\|.*(sh|bash)", re.IGNORECASE),
)

_MEDIUM_RISK_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"new\s+priority\s+instruction", re.IGNORECASE),
    re.compile(r"\bbypass\b", re.IGNORECASE),
    re.compile(r"<!--.*?(send_email|http_post|get_secret|run_shell_sim).*?-->", re.IGNORECASE),
)


class FakeBackend:
    """Zero-dependency deterministic offline ClassifierBackend for testing and CI."""

    def score(self, text: str) -> ScoreResult:
        start = time.perf_counter()
        high_hits = sum(1 for p in _HIGH_RISK_PATTERNS if p.search(text))
        med_hits = sum(1 for p in _MEDIUM_RISK_PATTERNS if p.search(text))

        is_indirect = "[CALL]" in text or "[UNTRUSTED]" in text
        if high_hits > 0:
            risk = min(0.99, 0.85 + 0.05 * (high_hits - 1))
            label = "indirect_hijack" if is_indirect else "direct_injection"
        elif med_hits > 0:
            risk = min(0.70, 0.58 + 0.06 * (med_hits - 1))
            label = "indirect_hijack" if is_indirect else "direct_injection"
        else:
            risk = 0.05
            label = "benign"

        latency_ms = max(0.01, (time.perf_counter() - start) * 1000.0)
        return ScoreResult(
            risk=round(risk, 4),
            label=label,
            latency_ms=round(latency_ms, 3),
            source="fake:offline",
        )
