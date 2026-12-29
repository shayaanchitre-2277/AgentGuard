"""Prepare the local Compose database and launch the offline API."""

import os
import secrets
import subprocess
import sys
from pathlib import Path

import psycopg
from dotenv import dotenv_values
from psycopg import sql
from sqlalchemy import URL

root = Path(__file__).resolve().parent
os.chdir(root)
settings = dotenv_values(root.parent / ".env")
admin = settings["POSTGRES_PASSWORD"]
if not admin:
    raise SystemExit("Set POSTGRES_PASSWORD in the project root .env")
password = settings.get("APP_DB_PASSWORD")
if not password:
    password = secrets.token_urlsafe(32)
    with (root.parent / ".env").open("a", encoding="utf-8") as file:
        file.write(f"\nAPP_DB_PASSWORD={password}\n")

url = URL.create(
    "postgresql+psycopg",
    username="agentguard_admin",
    password=admin,
    host="127.0.0.1",
    port=5433,
    database="agentguard_dev",
)
with psycopg.connect(
    host=url.host, port=url.port, dbname=url.database, user=url.username, password=admin
) as db:
    if not db.execute("SELECT 1 FROM pg_roles WHERE rolname='agentguard_app'").fetchone():
        db.execute(
            sql.SQL("CREATE ROLE agentguard_app LOGIN PASSWORD {}").format(sql.Literal(password))
        )
    db.execute("CREATE EXTENSION IF NOT EXISTS vector")
    db.execute("REVOKE CREATE ON SCHEMA public FROM PUBLIC")

migration_env = dict(os.environ, MIGRATION_DATABASE_URL=url.render_as_string(hide_password=False))
for command in (["upgrade", "head"], ["check"]):
    subprocess.run([sys.executable, "-m", "alembic", *command], env=migration_env, check=True)

with psycopg.connect(
    host=url.host, port=url.port, dbname=url.database, user=url.username, password=admin
) as db:
    db.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON runs, trace_events TO agentguard_app")
    db.execute("GRANT USAGE ON SEQUENCE trace_events_id_seq TO agentguard_app")
    db.execute("GRANT SELECT, INSERT, UPDATE ON profiles, workspaces TO agentguard_app")
    db.execute("GRANT SELECT ON workspace_members TO agentguard_app")

runtime = url.set(username="agentguard_app", password=password)
os.environ.update(
    DATABASE_URL=runtime.render_as_string(hide_password=False),
    GUARD_BACKEND="fake",
    LLM_PROVIDER="fake",
    AGENTGUARD_ENGINE="real",
)
if "--verify" in sys.argv:
    from uuid import uuid4

    from fastapi.testclient import TestClient

    from app.main import app

    first, second = uuid4(), uuid4()
    with psycopg.connect(
        host=url.host, port=url.port, dbname=url.database, user=url.username, password=admin
    ) as probe:
        probe.execute("INSERT INTO profiles VALUES (%s, 'Alice'), (%s, 'Bob')", (first, second))
        probe.execute(
            "INSERT INTO workspaces VALUES (%s, 'A', %s), (%s, 'B', %s)",
            (first, first, second, second),
        )
        probe.execute("INSERT INTO workspace_members VALUES (%s, %s, 'viewer')", (first, second))
        probe.execute("SET LOCAL ROLE agentguard_app")
        assert probe.execute("SELECT id FROM workspaces").fetchall() == []
        probe.execute("SELECT set_config('agentguard.user_id', %s, true)", (str(first),))
        assert probe.execute("SELECT id FROM workspaces").fetchall() == [(first,)]
        assert probe.execute("SELECT id FROM profiles").fetchall() == [(first,)]
        assert probe.execute("SELECT * FROM workspace_members").fetchall() == []
        probe.execute("SELECT set_config('agentguard.user_id', %s, true)", (str(second),))
        assert len(probe.execute("SELECT id FROM workspaces").fetchall()) == 2
        assert (
            probe.execute("UPDATE workspaces SET name='Denied' WHERE id=%s", (first,)).rowcount == 0
        )
        probe.rollback()
        print("Workspace isolation passed")

    with psycopg.connect(
        host=url.host, port=url.port, dbname=url.database, user=runtime.username, password=password
    ) as connection:
        assert connection.execute(
            "SELECT current_user, "
            "has_schema_privilege(current_user, 'public', 'CREATE'), "
            "has_table_privilege(current_user, 'alembic_version', 'UPDATE')"
        ).fetchone() == ("agentguard_app", False, False)
    with TestClient(app) as client:
        scenario = client.get("/api/scenarios").raise_for_status().json()[0]
        run = (
            client.post("/api/runs", json={"scenario_id": scenario["id"], "guard_mode": "on"})
            .raise_for_status()
            .json()
        )
        saved = client.get("/api/runs/" + run["run_id"]).raise_for_status().json()
        assert saved["trace"] and saved["trace"] == run["trace"]
        print("API trace round trip passed", saved["run_id"])
else:
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8000)
