.PHONY: dev test lint smoke

dev:
	@trap 'kill 0' EXIT; \
	(cd backend && AGENTGUARD_ENGINE=real LLM_PROVIDER=fake GUARD_BACKEND=fake uvicorn app.main:app --reload --host 127.0.0.1 --port 8000) & \
	(cd frontend && npm run dev) & \
	wait

test:
	cd backend && LLM_PROVIDER=fake GUARD_BACKEND=fake pytest -q

lint:
	cd backend && ruff check . ../benchmark ../scripts

smoke:
	python scripts/smoke_test.py --base-url http://127.0.0.1:8000
