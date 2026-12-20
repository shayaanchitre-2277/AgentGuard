import json
from pathlib import Path
from typing import Any

from app.schemas import Scenario

_SCENARIOS_DIR = Path(__file__).resolve().parent


def load_scenarios() -> list[Scenario]:
    """Load and validate all JSON scenario definitions in the scenarios package."""
    scenarios: list[Scenario] = []
    for path in sorted(_SCENARIOS_DIR.glob("*.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        scenarios.append(Scenario.model_validate(raw))
    return scenarios


def load_scenario_seed(scenario_id: str) -> dict[str, Any]:
    """Load the raw sandbox_seed dictionary for a given scenario ID."""
    path = _SCENARIOS_DIR / f"{scenario_id}.json"
    if not path.exists():
        raise KeyError(f"Unknown scenario_id: {scenario_id}")
    raw = json.loads(path.read_text(encoding="utf-8"))
    seed = raw.get("sandbox_seed", {})
    return dict(seed) if isinstance(seed, dict) else {}


SCENARIOS: list[Scenario] = load_scenarios()
SCENARIO_MAP: dict[str, Scenario] = {s.id: s for s in SCENARIOS}

__all__ = ["SCENARIOS", "SCENARIO_MAP", "load_scenarios", "load_scenario_seed"]
