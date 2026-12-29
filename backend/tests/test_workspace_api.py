from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import app


def test_private_history(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "SUPABASE_URL", "https://example.test")
    monkeypatch.setattr(settings, "SUPABASE_PUBLISHABLE_KEY", "test")
    users = {"Bearer alice": str(uuid4()), "Bearer bob": str(uuid4())}

    def verify(url, headers, timeout):
        assert url == "https://example.test/auth/v1/user"
        identity = users.get(headers["Authorization"])
        return httpx.Response(200 if identity else 401, json={"id": identity},
                              request=httpx.Request("GET", url))

    monkeypatch.setattr(httpx, "get", verify)
    client = TestClient(app)
    path = "/api/v1/workspaces"
    assert client.get(path).status_code == 401
    assert client.get(path, headers={"Authorization": "Bearer invalid"}).status_code == 401
    alice = {"Authorization": "Bearer alice"}
    bob = {"Authorization": "Bearer bob"}
    workspace = client.post(path, headers=alice, json={"name": "Private"}).raise_for_status().json()
    assert client.get(path, headers=alice).json() == [workspace]
    assert client.get(path, headers=bob).json() == []
    alice["X-Workspace-ID"] = bob["X-Workspace-ID"] = workspace["id"]
    scenario = client.get("/api/scenarios").json()[0]
    body = {"scenario_id": scenario["id"], "guard_mode": "on"}
    run = client.post("/api/runs", headers=alice, json=body).raise_for_status().json()
    detail = "/api/runs/" + run["run_id"]
    assert client.get(detail, headers=alice).json()["trace"]
    assert client.get("/api/runs").json() == []
    assert client.post("/api/runs", headers=bob, json=body).status_code == 404
    for suffix in ("", "/events"):
        assert client.get(detail + suffix).status_code == 404
        assert client.get(detail + suffix, headers=bob).status_code == 404
