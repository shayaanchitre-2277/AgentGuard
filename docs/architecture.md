# AgentGuard Architecture (Phase 1)

AgentGuard is a contract-first monorepo for evaluating and defending tool-using AI agents against direct prompt injection and indirect prompt hijacking.

## Structure

- `backend/` — FastAPI + Pydantic v2 + SQLAlchemy (SQLite) API, ports/contracts, and stub engine/guard.
- `frontend/` — Vite + React + TypeScript + Tailwind CSS dashboard for scenario execution and live SSE trace inspection.
- `ml/payload_library/` — Reserved for prompt-injection payload datasets and classifier artifacts.
- `benchmark/results/charts/` — Reserved for benchmark outputs and evaluation charts.
