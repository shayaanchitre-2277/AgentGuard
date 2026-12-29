from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.config import get_settings
from app.db.models import Base


def _build_engine_and_session(database_url: str) -> tuple[Engine, sessionmaker[Session]]:
    kwargs: dict[str, object] = {}
    if database_url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        if ":memory:" in database_url or database_url == "sqlite://":
            kwargs["poolclass"] = StaticPool
    engine = create_engine(database_url, **kwargs)
    return engine, sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


_engine, SessionLocal = _build_engine_and_session(get_settings().DATABASE_URL)


def configure_db(database_url: str) -> None:
    """Reconfigure database engine and create tables (useful for isolated tests)."""
    global _engine, SessionLocal
    _engine, SessionLocal = _build_engine_and_session(database_url)
    Base.metadata.create_all(bind=_engine)


def init_db() -> None:
    """Bootstrap legacy SQLite only. PostgreSQL uses Alembic."""
    if _engine.dialect.name == "postgresql":
        with _engine.connect() as connection:
            connection.exec_driver_sql("SELECT run_id FROM runs LIMIT 0")
            connection.exec_driver_sql("SELECT id FROM trace_events LIMIT 0")
        return
    Base.metadata.create_all(bind=_engine)


def get_session() -> Session:
    """Return a new SQLAlchemy Session."""
    return SessionLocal()
