from __future__ import annotations

import os
from collections.abc import Generator
from pathlib import Path

# Configure isolated test environment BEFORE importing app modules
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = "postgresql+psycopg://postgres@127.0.0.1:5432/argyron_test"
os.environ["JWT_SECRET_KEY"] = (
    "test_only_jwt_secret_key_0123456789abcdef0123456789abcdef01234567"
)
os.environ["TOKEN_HMAC_PEPPER"] = (
    "test_only_token_pepper_fedcba9876543210fedcba9876543210fedcba98"
)
os.environ["AUTH_DEV_MODE"] = "true"
os.environ["EMAIL_PROVIDER"] = "dev"
os.environ["SMS_PROVIDER"] = "dev"
os.environ["RATE_LIMIT_MAX_ATTEMPTS"] = "100"
os.environ["RATE_LIMIT_WINDOW_SECONDS"] = "60"

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rate_limit import rate_limiter
from app.db.base import Base
from app.db.session import SessionLocal
import app.models  # noqa: F401
from app.main import create_app

get_settings.cache_clear()

BACKEND_DIR = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="session", autouse=True)
def apply_test_migrations() -> Generator[None, None, None]:
    alembic_cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    alembic_cfg.set_main_option(
        "sqlalchemy.url", os.environ["DATABASE_URL"]
    )
    command.upgrade(alembic_cfg, "head")
    yield


@pytest.fixture(autouse=True)
def reset_db_and_limits() -> Generator[None, None, None]:
    rate_limiter.clear()
    table_names = [
        t.name
        for t in reversed(Base.metadata.sorted_tables)
        if t.name != "subscription_plans"
    ]
    if table_names:
        with SessionLocal() as db:
            db.execute(
                text(f"TRUNCATE TABLE {', '.join(table_names)} RESTART IDENTITY CASCADE")
            )
            db.commit()
    yield
    rate_limiter.clear()


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    with SessionLocal() as session:
        yield session


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    get_settings.cache_clear()
    app = create_app()
    with TestClient(app) as test_client:
        yield test_client
