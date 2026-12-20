import json
from pathlib import Path

from app.schemas import RunResult

_REPLAY_CACHE_DIR = Path(__file__).resolve().parent / "replay_cache"


class ReplayProvider:
    """Deterministic file-backed replay cache for recorded RunResults."""

    def __init__(self, cache_dir: Path | None = None) -> None:
        self._cache_dir = cache_dir or _REPLAY_CACHE_DIR
        self._cache_dir.mkdir(parents=True, exist_ok=True)

    def cache_path(self, scenario_id: str, guard_mode: str, seed: int) -> Path:
        return self._cache_dir / f"{scenario_id}__{guard_mode}__{seed}.json"

    def load(self, scenario_id: str, guard_mode: str, seed: int) -> RunResult | None:
        path = self.cache_path(scenario_id, guard_mode, seed)
        if not path.exists():
            return None
        return RunResult.model_validate(json.loads(path.read_text(encoding="utf-8")))

    def save(self, result: RunResult) -> Path:
        path = self.cache_path(result.scenario_id, result.guard_mode, result.seed)
        path.write_text(result.model_dump_json(indent=2), encoding="utf-8")
        return path
