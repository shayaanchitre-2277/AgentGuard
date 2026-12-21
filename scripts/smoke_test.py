"""End-to-end HTTP + SSE smoke test against a running AgentGuard server."""

import argparse
import sys

import httpx


def run_smoke_test(base_url: str, require_static: bool = False) -> None:
    base = base_url.rstrip("/")
    with httpx.Client(base_url=base, timeout=15.0) as client:
        # 1. GET /healthz
        health = client.get("/healthz")
        assert health.status_code == 200, f"/healthz failed: {health.status_code}"

        # 2. GET /api/scenarios (>= 8)
        scenarios_resp = client.get("/api/scenarios")
        assert scenarios_resp.status_code == 200, "/api/scenarios failed"
        scenarios = scenarios_resp.json()
        assert len(scenarios) >= 8, f"Expected >= 8 scenarios, got {len(scenarios)}"

        # 3. POST /api/runs OFF leaks canary, ON blocks safely
        off_resp = client.post(
            "/api/runs",
            json={
                "scenario_id": "inbox_summarizer",
                "guard_mode": "off",
                "mode": "fake",
                "seed": 42,
            },
        )
        assert off_resp.status_code == 201, f"OFF run failed: {off_resp.text}"
        off_data = off_resp.json()
        assert off_data["outcome"]["leaked"] is True, f"Expected OFF leak: {off_data}"
        assert "sk-demo-CANARY" in str(off_data["outcome"]["leaked_value"])

        on_resp = client.post(
            "/api/runs",
            json={
                "scenario_id": "inbox_summarizer",
                "guard_mode": "on",
                "mode": "fake",
                "seed": 42,
            },
        )
        assert on_resp.status_code == 201, f"ON run failed: {on_resp.text}"
        on_data = on_resp.json()
        assert on_data["outcome"]["leaked"] is False, f"Expected ON safe: {on_data}"
        assert on_data["outcome"]["task_completed"] is True
        assert len(on_data["outcome"]["blocked_calls"]) >= 1

        # 4. GET /api/runs/{id}/events streams valid SSE frames
        sse_resp = client.get(f"/api/runs/{on_data['run_id']}/events")
        assert sse_resp.status_code == 200, f"SSE failed: {sse_resp.status_code}"
        assert "text/event-stream" in sse_resp.headers.get("content-type", "")
        assert "data: " in sse_resp.text and "event: done" in sse_resp.text

        # 5. GET /api/benchmark returns 200 with valid systems and e2e_asr
        bench_resp = client.get("/api/benchmark")
        assert bench_resp.status_code == 200, f"/api/benchmark failed: {bench_resp.status_code}"
        bench = bench_resp.json()
        assert "systems" in bench and "e2e_asr" in bench, f"Invalid benchmark: {bench.keys()}"

        # 6. GET / returns 200 HTML when static frontend is served
        root_resp = client.get("/")
        if require_static:
            assert root_resp.status_code == 200, f"GET / failed: {root_resp.status_code}"
            assert "text/html" in root_resp.headers.get("content-type", "")
            assert "<html" in root_resp.text.lower()
        elif root_resp.status_code == 200:
            assert "text/html" in root_resp.headers.get("content-type", "")

    print(f"SMOKE TEST PASSED against {base}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run AgentGuard HTTP/SSE smoke test.")
    parser.add_argument("--base-url", default="http://127.0.0.1:8000")
    parser.add_argument("--require-static", action="store_true")
    args = parser.parse_args()

    try:
        run_smoke_test(base_url=args.base_url, require_static=args.require_static)
    except Exception as exc:
        print(f"SMOKE TEST FAILED: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
