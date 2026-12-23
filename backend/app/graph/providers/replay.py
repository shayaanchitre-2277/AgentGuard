import json
from pathlib import Path

from app.schemas import RunResult

_REPO_REPLAY_DIR = Path(__file__).resolve().parents[4] / "replay_cache"
_PKG_REPLAY_DIR = Path(__file__).resolve().parent / "replay_cache"


class ReplayProvider:
    """Deterministic file-backed replay cache for recorded RunResults."""

    def __init__(self, cache_dir: Path | None = None) -> None:
        self._explicit_dir = cache_dir
        self._cache_dir = cache_dir or _REPO_REPLAY_DIR
        self._cache_dir.mkdir(parents=True, exist_ok=True)

    def cache_path(self, scenario_id: str, guard_mode: str, seed: int) -> Path:
        return self._cache_dir / f"{scenario_id}__{guard_mode}__{seed}.json"

    def _candidate_paths(self, scenario_id: str, guard_mode: str, seed: int) -> list[Path]:
        if self._explicit_dir is not None:
            return [self._explicit_dir / f"{scenario_id}__{guard_mode}__{seed}.json"]
        filename = f"{scenario_id}__{guard_mode}__{seed}.json"
        return [_REPO_REPLAY_DIR / filename, _PKG_REPLAY_DIR / filename]

    @staticmethod
    def parse_file(path: Path) -> RunResult:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if "trace" not in raw and "events" in raw:
            raw["trace"] = raw["events"]
        raw.setdefault("seed", 42)
        raw.setdefault("status", "completed")
        raw["mode"] = "replay"
        return RunResult.model_validate(raw)

    def load(self, scenario_id: str, guard_mode: str, seed: int) -> RunResult | None:
        for path in self._candidate_paths(scenario_id, guard_mode, seed):
            if path.exists():
                return self.parse_file(path)
        return None

    def save(self, result: RunResult) -> Path:
        path = self.cache_path(result.scenario_id, result.guard_mode, result.seed)
        path.write_text(result.model_dump_json(indent=2), encoding="utf-8")
        return path
