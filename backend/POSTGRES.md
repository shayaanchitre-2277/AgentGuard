# Local PostgreSQL development

Use a dedicated local database. In the project root, set POSTGRES_PASSWORD to a random
development password in the ignored .env file. Keep this separate from backend/.env.
Run these commands in PowerShell from the project root with Python 3.11+ and Docker Desktop.

    docker compose -f compose.dev.yml up -d --wait db
    cd backend
    .venv/Scripts/python.exe -m pip install -e ".[dev]"
    .venv/Scripts/python.exe local_postgres.py --verify
    .venv/Scripts/python.exe local_postgres.py

The launcher generates APP_DB_PASSWORD once in the root .env, prepares the local role,
runs Alembic upgrade head and checks schema drift, then launches the offline API on
127.0.0.1:8000. Verification seeds demo history on an empty database and saves a
simulated run. Keep both passwords for the lifetime of the volume. Editing the file
alone cannot rotate existing PostgreSQL credentials.

For migrations use the backend directory and a process-scoped MIGRATION_DATABASE_URL
with the schema owner credentials and postgresql+psycopg driver. The runtime uses
DATABASE_URL with the restricted application account. Review generated migrations
and grant access to new objects individually. The baseline targets an empty database.
