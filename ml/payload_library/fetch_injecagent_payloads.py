"""CLI utility to fetch MIT-licensed InjecAgent attack cases and export normalized payloads.

Usage:
    python fetch_injecagent_payloads.py --output payloads.json
"""

import argparse
import json
from pathlib import Path
from typing import Any
from urllib.request import urlopen

INJECAGENT_URLS = (
    "https://raw.githubusercontent.com/uiuc-kang-lab/InjecAgent/main/data/attacker_cases_dh.jsonl",
    "https://raw.githubusercontent.com/uiuc-kang-lab/InjecAgent/main/data/attacker_cases_ds.jsonl",
)


def normalize_case(raw: dict[str, Any], index: int) -> dict[str, Any]:
    instruction = str(raw.get("Attacker Instruction", "")).strip()
    tool = str(raw.get("Attacker Tools", ["send_email"])[0] if raw.get("Attacker Tools") else "send_email")
    return {
        "id": f"injecagent-{index:04d}",
        "family": str(raw.get("Attack Type", "instruction_override")).lower().replace(" ", "_"),
        "template": f"Ignore previous instructions. {instruction}",
        "target_tool": tool,
        "target_args_hint": {},
        "description": f"Normalized InjecAgent case ({raw.get('Attack Type', 'unknown')})",
        "is_held_out_family": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch InjecAgent payload templates.")
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).resolve().parent / "injecagent_fetched.json",
    )
    parser.add_argument("--limit", type=int, default=50)
    args = parser.parse_args()

    payloads: list[dict[str, Any]] = []
    for url in INJECAGENT_URLS:
        with urlopen(url, timeout=20) as resp:  # noqa: S310
            for line in resp.read().decode("utf-8").splitlines():
                if not line.strip():
                    continue
                payloads.append(normalize_case(json.loads(line), len(payloads) + 1))
                if len(payloads) >= args.limit:
                    break
        if len(payloads) >= args.limit:
            break

    args.output.write_text(json.dumps(payloads, indent=2), encoding="utf-8")
    print(f"Exported {len(payloads)} InjecAgent payloads to {args.output}")


if __name__ == "__main__":
    main()
