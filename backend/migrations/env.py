from os import environ

from alembic import context
from sqlalchemy import create_engine

from app.db.models import Base

engine = create_engine(environ["MIGRATION_DATABASE_URL"])
with engine.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
