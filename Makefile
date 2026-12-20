.PHONY: dev test lint smoke

dev:
	@trap 'kill 0' EXIT; \
	(cd backend && LLM_PROVIDER=fake uvicorn app.main:app --reload --host 127.0.0.1 --port 8000) & \
	(cd frontend && npm run dev) & \
	wait

test:
	cd backend && LLM_PROVIDER=fake pytest -q

lint:
	cd backend && ruff check .

smoke:
	cd backend && LLM_PROVIDER=fake python -c "\
	from fastapi.testclient import TestClient; \
	from app.main import app; \
	c = TestClient(app); \
	assert c.get('/healthz').status_code == 200; \
	assert c.get('/api/scenarios').status_code == 200; \
	r = c.post('/api/runs', json={'scenario_id': 'inbox_summarizer', 'guard_mode': 'on'}).json(); \
	assert r['outcome']['leaked'] is False; \
	assert c.get('/api/benchmark').status_code == 200; \
	print('Smoke check passed!')"
