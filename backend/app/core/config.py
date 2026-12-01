from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, computed_field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_DIR = Path(__file__).resolve().parents[3]
DEFAULT_ENV_FILE = ROOT_DIR / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(DEFAULT_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application
    app_name: str = "ARGYRON"
    app_env: Literal["development", "test", "staging", "production"] = "development"
    log_level: str = "INFO"
    backend_host: str = "0.0.0.0"
    backend_port: int = 8000
    cors_origins_raw: str = Field(
        default="http://localhost:3000,http://127.0.0.1:3000,http://localhost:3010",
        validation_alias="CORS_ORIGINS",
    )
    frontend_base_url: str = "http://localhost:3000"

    # Database (SQLAlchemy 2.x + PostgreSQL)
    database_url: str = "postgresql+psycopg://postgres@127.0.0.1:5432/argyron"

    # Auth Secrets & Tokens
    jwt_secret_key: str = "CHANGE_ME_DEV_ONLY_REPLACE_WITH_LONG_RANDOM_SECRET"
    jwt_algorithm: str = "HS256"
    token_hmac_pepper: str = "CHANGE_ME_DEV_ONLY_REPLACE_WITH_PEPPER"
    access_token_expire_minutes: int = 15
    verification_ticket_expire_minutes: int = 30
    session_expire_hours: int = 24
    remember_me_expire_days: int = 30

    # Cookie & CSRF Policy
    cookie_secure: bool = False
    cookie_samesite: Literal["lax", "strict", "none"] = "lax"
    cookie_domain: str | None = None

    # Authentication Mode & Challenge Policies
    auth_dev_mode: bool = False
    email_verify_ttl_minutes: int = 30
    mobile_otp_ttl_minutes: int = 5
    password_reset_ttl_minutes: int = 15
    email_resend_cooldown_seconds: int = 60
    mobile_resend_cooldown_seconds: int = 45
    otp_max_attempts: int = 5
    login_lockout_threshold: int = 5
    login_lockout_minutes: int = 15
    rate_limit_max_attempts: int = 20
    rate_limit_window_seconds: int = 60

    # Configurable Email Delivery Provider (disabled | dev | smtp)
    email_provider: Literal["disabled", "dev", "smtp"] = "disabled"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""
    smtp_use_tls: bool = True

    # Configurable SMS Delivery Provider (disabled | dev | twilio)
    sms_provider: Literal["disabled", "dev", "twilio"] = "disabled"
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""

    # Cross-Platform OAuth & AWS SSO Env Preparation
    oauth_google_client_id: str = ""
    oauth_google_client_secret: str = ""
    oauth_google_redirect_uri: str = "http://localhost:3000/api/v1/auth/oauth/google/callback"

    oauth_github_client_id: str = ""
    oauth_github_client_secret: str = ""
    oauth_github_redirect_uri: str = "http://localhost:3000/api/v1/auth/oauth/github/callback"

    oauth_microsoft_client_id: str = ""
    oauth_microsoft_client_secret: str = ""
    oauth_microsoft_tenant_id: str = "common"
    oauth_microsoft_redirect_uri: str = "http://localhost:3000/api/v1/auth/oauth/microsoft/callback"

    aws_sso_start_url: str = ""
    aws_sso_region: str = "us-east-1"
    aws_sso_client_id: str = ""
    aws_sso_client_secret: str = ""

    # Database Connection Pooling
    db_pool_size: int = 10
    db_max_overflow: int = 20
    db_pool_recycle_seconds: int = 1800

    # Redis & Celery Background Processing
    redis_url: str = ""
    celery_broker_url: str = ""
    celery_result_backend: str = ""
    celery_task_always_eager: bool = False

    # Encryption & AWS Platform Controls
    integration_encryption_key: str = ""
    aws_region: str = "us-east-1"
    argyron_aws_account_id: str = ""
    aws_sts_external_id_ttl_minutes: int = 60

    # AI Investigator / Gemini Provider
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    gemini_timeout_seconds: float = 25.0

    # Observability
    otel_exporter_otlp_endpoint: str = ""
    prometheus_enabled: bool = True

    @computed_field  # type: ignore[prop-decorator]
    @property
    def cors_origins(self) -> list[str]:
        return [
            item.strip()
            for item in self.cors_origins_raw.split(",")
            if item.strip()
        ]

    def validate_production_configuration(self) -> None:
        """Fail fast on insecure defaults when running with APP_ENV=production."""
        if self.cookie_samesite == "none" and not self.cookie_secure:
            raise ValueError("COOKIE_SECURE=true is required when COOKIE_SAMESITE=none.")

        if self.app_env != "production":
            return

        placeholder_fragments = (
            "CHANGE_ME",
            "replace_with_",
            "7c4e9f2a8b1d5e3c6a0f4b8d2e7a1c9f5b3d8e2a4c7f1b6d9e3a5c8f2b4d7e1a",
            "3f8a1c6e9d2b5f0a4c7e8b1d3f6a9c2e5b8d1f4a7c0e3b6d9f2a5c8e1b4d7a0c",
            "test_only_",
        )
        for name, val in (
            ("JWT_SECRET_KEY", self.jwt_secret_key),
            ("TOKEN_HMAC_PEPPER", self.token_hmac_pepper),
            ("INTEGRATION_ENCRYPTION_KEY", self.integration_encryption_key),
        ):
            cleaned = (val or "").strip()
            if len(cleaned) < 32 or any(frag in cleaned for frag in placeholder_fragments):
                raise ValueError(
                    f"{name} must be configured with a >=32 character non-default secret in production."
                )

        if self.auth_dev_mode:
            raise ValueError("AUTH_DEV_MODE must be false in production.")
        if self.email_provider == "dev" or self.sms_provider == "dev":
            raise ValueError("Development email/SMS providers are forbidden in production.")
        if not self.cookie_secure:
            raise ValueError("COOKIE_SECURE must be true in production.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
