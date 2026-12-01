from __future__ import annotations

import uuid
from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

_settings = get_settings()

engine = create_engine(
    _settings.database_url,
    pool_pre_ping=True,
    pool_size=_settings.db_pool_size,
    max_overflow=_settings.db_max_overflow,
    pool_recycle=_settings.db_pool_recycle_seconds,
    future=True,
)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def set_rls_organization_context(db: Session, organization_id: uuid.UUID | None) -> None:
    """Bind PostgreSQL session-local organization ID for Row-Level Security policies."""
    value = str(organization_id) if organization_id is not None else ""
    db.execute(
        text("SELECT set_config('app.current_organization_id', :org_id, true)"),
        {"org_id": value},
    )


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
