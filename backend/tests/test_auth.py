from __future__ import annotations

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rate_limit import rate_limiter
from app.core.security import utc_now
from app.models.auth import (
    AuthSession,
    EmailVerification,
    MobileOtpVerification,
    User,
    UserStatus,
)


def _register_sample(
    client: TestClient,
    *,
    username: str = "alice.telemetry",
    email: str = "Alice@Argyron.ai",
    mobile_number: str = "+14155550101",
    password: str = "Str0ng!Telemetry#99",
) -> dict:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": email,
            "mobile_number": mobile_number,
            "password": password,
            "confirm_password": password,
            "accept_terms": True,
            "accept_privacy": True,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _verify_both_channels(client: TestClient, reg_data: dict) -> None:
    email_code = reg_data["email_delivery"]["development_preview_code"]
    sms_otp = reg_data["mobile_delivery"]["development_preview_code"]
    assert email_code and sms_otp

    r_email = client.post(
        "/api/v1/auth/verify-email",
        json={
            "email": reg_data["user"]["email"],
            "code": email_code,
        },
    )
    assert r_email.status_code == 200, r_email.text
    assert r_email.json()["email_verified"] is True
    assert r_email.json()["account_status"] == UserStatus.PENDING_VERIFICATION.value

    r_mobile = client.post(
        "/api/v1/auth/verify-mobile",
        json={
            "mobile_number": reg_data["user"]["mobile_number"],
            "otp": sms_otp,
        },
    )
    assert r_mobile.status_code == 200, r_mobile.text
    assert r_mobile.json()["mobile_verified"] is True
    assert r_mobile.json()["account_status"] == UserStatus.ACTIVE.value


def test_health_check_reports_connected_postgres(client: TestClient) -> None:
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["database"] == "connected"
    assert resp.headers.get("x-content-type-options") == "nosniff"
    assert resp.headers.get("x-frame-options") == "DENY"


def test_successful_registration_hashes_secrets_and_starts_pending_verification(
    client: TestClient, db_session: Session
) -> None:
    raw_password = "Str0ng!Telemetry#99"
    data = _register_sample(client, password=raw_password)

    assert data["user"]["email"] == "alice@argyron.ai"
    assert data["user"]["username"] == "alice.telemetry"
    assert data["user"]["status"] == UserStatus.PENDING_VERIFICATION.value
    assert data["user"]["email_verified"] is False
    assert data["user"]["mobile_verified"] is False
    assert data["verification_ticket"]
    assert data["email_delivery"]["development_mode"] is True
    assert data["mobile_delivery"]["development_mode"] is True

    user = db_session.scalar(select(User).where(User.email == "alice@argyron.ai"))
    assert user is not None and user.credential is not None
    assert user.credential.password_hash.startswith("$argon2id$")
    assert raw_password not in user.credential.password_hash

    email_challenge = db_session.scalar(
        select(EmailVerification).where(EmailVerification.user_id == user.id)
    )
    otp_challenge = db_session.scalar(
        select(MobileOtpVerification).where(MobileOtpVerification.user_id == user.id)
    )
    assert email_challenge is not None and otp_challenge is not None
    assert email_challenge.code_hash != data["email_delivery"]["development_preview_code"]
    assert len(email_challenge.code_hash or "") == 64
    assert otp_challenge.otp_hash != data["mobile_delivery"]["development_preview_code"]
    assert len(otp_challenge.otp_hash) == 64

    status_resp = client.get(
        "/api/v1/auth/verification-status",
        params={"ticket": data["verification_ticket"]},
    )
    assert status_resp.status_code == 200
    assert status_resp.json()["account_status"] == UserStatus.PENDING_VERIFICATION.value


def test_duplicate_email_mobile_and_username_rejected(client: TestClient) -> None:
    _register_sample(client)

    dup_email = client.post(
        "/api/v1/auth/register",
        json={
            "username": "second.user",
            "email": "ALICE@argyron.ai",
            "mobile_number": "+14155550199",
            "password": "Str0ng!Telemetry#99",
            "confirm_password": "Str0ng!Telemetry#99",
            "accept_terms": True,
            "accept_privacy": True,
        },
    )
    assert dup_email.status_code == 409
    assert dup_email.json()["code"] == "EMAIL_ALREADY_EXISTS"

    dup_mobile = client.post(
        "/api/v1/auth/register",
        json={
            "username": "third.user",
            "email": "third@argyron.ai",
            "mobile_number": "1 415 555 0101",
            "password": "Str0ng!Telemetry#99",
            "confirm_password": "Str0ng!Telemetry#99",
            "accept_terms": True,
            "accept_privacy": True,
        },
    )
    assert dup_mobile.status_code == 409
    assert dup_mobile.json()["code"] == "MOBILE_ALREADY_EXISTS"

    dup_user = client.post(
        "/api/v1/auth/register",
        json={
            "username": "Alice.Telemetry",
            "email": "fourth@argyron.ai",
            "mobile_number": "+14155550177",
            "password": "Str0ng!Telemetry#99",
            "confirm_password": "Str0ng!Telemetry#99",
            "accept_terms": True,
            "accept_privacy": True,
        },
    )
    assert dup_user.status_code == 409
    assert dup_user.json()["code"] == "USERNAME_ALREADY_EXISTS"


@pytest.mark.parametrize(
    "overrides",
    [
        {"accept_terms": False},
        {"accept_privacy": False},
        {"confirm_password": "Different!Password#99"},
        {"email": "not-an-email"},
        {"mobile_number": "12345"},
        {"username": "ab"},
    ],
)
def test_invalid_registration_data_returns_422(
    client: TestClient, overrides: dict
) -> None:
    payload = {
        "username": "valid.user",
        "email": "valid@argyron.ai",
        "mobile_number": "+14155550120",
        "password": "Str0ng!Telemetry#99",
        "confirm_password": "Str0ng!Telemetry#99",
        "accept_terms": True,
        "accept_privacy": True,
        **overrides,
    }
    resp = client.post("/api/v1/auth/register", json=payload)
    assert resp.status_code == 422
    assert resp.json()["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize(
    "weak_password",
    [
        "Short1!",
        "alllowercase123!",
        "ALLUPPERCASE123!",
        "NoDigitsHere!@#",
        "NoSpecialChar123",
        "Containsalice.telemetry!1",
    ],
)
def test_weak_passwords_rejected(client: TestClient, weak_password: str) -> None:
    resp = client.post(
        "/api/v1/auth/register",
        json={
            "username": "alice.telemetry",
            "email": "alice@argyron.ai",
            "mobile_number": "+14155550130",
            "password": weak_password,
            "confirm_password": weak_password,
            "accept_terms": True,
            "accept_privacy": True,
        },
    )
    assert resp.status_code == 422


def test_email_verification_cooldown_failure_and_success(
    client: TestClient, db_session: Session
) -> None:
    data = _register_sample(client)
    email = data["user"]["email"]

    # Wrong code decrements remaining attempts
    bad = client.post(
        "/api/v1/auth/verify-email",
        json={"email": email, "code": "000000"},
    )
    assert bad.status_code == 400
    assert "4 attempt(s) remaining" in bad.json()["message"]

    # Immediate resend violates cooldown
    cooldown_hit = client.post("/api/v1/auth/resend-email", json={"email": email})
    assert cooldown_hit.status_code == 429
    assert cooldown_hit.json()["code"] == "RESEND_COOLDOWN"

    # Simulate cooldown expiry in DB
    challenge = db_session.scalar(
        select(EmailVerification).where(EmailVerification.email == email)
    )
    assert challenge is not None
    challenge.last_sent_at = utc_now() - timedelta(seconds=120)
    db_session.commit()

    resent = client.post("/api/v1/auth/resend-email", json={"email": email})
    assert resent.status_code == 200
    new_code = resent.json()["delivery"]["development_preview_code"]
    assert new_code

    ok = client.post(
        "/api/v1/auth/verify-email",
        json={"email": email, "code": new_code},
    )
    assert ok.status_code == 200
    assert ok.json()["email_verified"] is True
    assert ok.json()["account_status"] == UserStatus.PENDING_VERIFICATION.value


def test_mobile_otp_attempts_expiry_and_activation(
    client: TestClient, db_session: Session
) -> None:
    data = _register_sample(client)
    email = data["user"]["email"]
    mobile = data["user"]["mobile_number"]
    email_code = data["email_delivery"]["development_preview_code"]

    # Verify email first
    assert (
        client.post(
            "/api/v1/auth/verify-email", json={"email": email, "code": email_code}
        ).status_code
        == 200
    )

    # Exhaust 5 invalid OTP attempts
    for idx in range(5):
        resp = client.post(
            "/api/v1/auth/verify-mobile",
            json={"mobile_number": mobile, "otp": "999999"},
        )
        expected_code = 429 if idx == 4 else 400
        assert resp.status_code == expected_code

    # Simulate cooldown elapsed & request new OTP
    latest = db_session.scalar(
        select(MobileOtpVerification)
        .where(MobileOtpVerification.mobile_number == mobile)
        .order_by(MobileOtpVerification.created_at.desc())
    )
    assert latest is not None
    latest.last_sent_at = utc_now() - timedelta(seconds=90)
    db_session.commit()

    resent = client.post("/api/v1/auth/resend-otp", json={"mobile_number": mobile})
    assert resent.status_code == 200
    fresh_otp = resent.json()["delivery"]["development_preview_code"]
    assert fresh_otp

    # Test expired OTP rejection
    newest = db_session.scalar(
        select(MobileOtpVerification)
        .where(
            MobileOtpVerification.mobile_number == mobile,
            MobileOtpVerification.consumed_at.is_(None),
        )
    )
    assert newest is not None
    newest.expires_at = utc_now() - timedelta(minutes=1)
    db_session.commit()

    expired = client.post(
        "/api/v1/auth/verify-mobile", json={"mobile_number": mobile, "otp": fresh_otp}
    )
    assert expired.status_code == 400
    assert expired.json()["code"] == "OTP_EXPIRED"

    # Extend expiry and verify OTP -> account becomes ACTIVE
    newest.expires_at = utc_now() + timedelta(minutes=5)
    db_session.commit()

    verified = client.post(
        "/api/v1/auth/verify-mobile", json={"mobile_number": mobile, "otp": fresh_otp}
    )
    assert verified.status_code == 200
    assert verified.json()["account_status"] == UserStatus.ACTIVE.value


def test_unverified_account_cannot_login_or_access_me(client: TestClient) -> None:
    _register_sample(client)

    login_attempt = client.post(
        "/api/v1/auth/login",
        json={
            "identifier": "alice@argyron.ai",
            "password": "Str0ng!Telemetry#99",
            "remember_me": False,
        },
    )
    assert login_attempt.status_code == 403
    body = login_attempt.json()
    assert body["code"] == "VERIFICATION_REQUIRED"
    assert body["verification_ticket"]
    assert "argyron_session" not in client.cookies

    me = client.get("/api/v1/auth/me")
    assert me.status_code == 401


def test_login_remember_me_me_csrf_logout_and_session_expiry(
    client: TestClient, db_session: Session
) -> None:
    reg = _register_sample(client)
    _verify_both_channels(client, reg)

    # Login via mobile identifier with remember_me=False (24h session)
    login_short = client.post(
        "/api/v1/auth/login",
        json={
            "identifier": reg["user"]["mobile_number"],
            "password": "Str0ng!Telemetry#99",
            "remember_me": False,
        },
    )
    assert login_short.status_code == 200
    short_data = login_short.json()
    assert short_data["authenticated"] is True
    assert short_data["session"]["remember_me"] is False
    csrf_token = short_data["csrf_token"]

    # Protected /me succeeds via HttpOnly cookie
    me = client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "alice@argyron.ai"

    # Logout without CSRF header blocked
    no_csrf = client.post("/api/v1/auth/logout")
    assert no_csrf.status_code == 403
    assert no_csrf.json()["code"] == "CSRF_VALIDATION_FAILED"

    # Logout with CSRF header revokes session
    logout_ok = client.post(
        "/api/v1/auth/logout",
        headers={"X-CSRF-Token": csrf_token},
    )
    assert logout_ok.status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 401

    # Login via email with remember_me=True (30d session)
    login_long = client.post(
        "/api/v1/auth/login",
        json={
            "identifier": "alice@argyron.ai",
            "password": "Str0ng!Telemetry#99",
            "remember_me": True,
        },
    )
    assert login_long.status_code == 200
    assert login_long.json()["session"]["remember_me"] is True

    # Simulate session expiration
    session_row = db_session.scalar(
        select(AuthSession).where(
            AuthSession.id == login_long.json()["session"]["session_id"]
        )
    )
    assert session_row is not None
    assert (session_row.expires_at - utc_now()).days >= 28

    session_row.expires_at = utc_now() - timedelta(minutes=1)
    db_session.commit()

    expired_me = client.get("/api/v1/auth/me")
    assert expired_me.status_code == 401
    assert expired_me.json()["code"] == "SESSION_EXPIRED"


def test_wrong_password_lockout(client: TestClient) -> None:
    reg = _register_sample(client)
    _verify_both_channels(client, reg)

    for attempt in range(5):
        resp = client.post(
            "/api/v1/auth/login",
            json={
                "identifier": "alice@argyron.ai",
                "password": "WrongPassword!123",
                "remember_me": False,
            },
        )
        assert resp.status_code == (423 if attempt == 4 else 401)

    # Correct password is still blocked while account lock is active
    blocked = client.post(
        "/api/v1/auth/login",
        json={
            "identifier": "alice@argyron.ai",
            "password": "Str0ng!Telemetry#99",
            "remember_me": False,
        },
    )
    assert blocked.status_code == 423
    assert blocked.json()["code"] == "ACCOUNT_LOCKED"


def test_password_reset_revokes_existing_sessions_and_rotates_password(
    client: TestClient,
) -> None:
    reg = _register_sample(client)
    _verify_both_channels(client, reg)

    login_resp = client.post(
        "/api/v1/auth/login",
        json={
            "identifier": "alice@argyron.ai",
            "password": "Str0ng!Telemetry#99",
            "remember_me": False,
        },
    )
    assert login_resp.status_code == 200
    assert client.get("/api/v1/auth/me").status_code == 200

    # Forgot password via email
    forgot = client.post(
        "/api/v1/auth/forgot-password",
        json={"channel": "email", "contact": "alice@argyron.ai"},
    )
    assert forgot.status_code == 200
    reset_token = forgot.json()["delivery"]["development_preview_code"]
    assert reset_token

    new_password = "R0tated!Argyron#2027"
    reset = client.post(
        "/api/v1/auth/reset-password",
        json={
            "token_or_code": reset_token,
            "password": new_password,
            "confirm_password": new_password,
        },
    )
    assert reset.status_code == 200
    assert reset.json()["sessions_revoked"] >= 1

    # Old session was invalidated immediately
    assert client.get("/api/v1/auth/me").status_code == 401

    # Reset token cannot be reused
    reused = client.post(
        "/api/v1/auth/reset-password",
        json={
            "token_or_code": reset_token,
            "password": "An0ther!Password#99",
            "confirm_password": "An0ther!Password#99",
        },
    )
    assert reused.status_code == 400

    # Old password fails, new password succeeds
    old_login = client.post(
        "/api/v1/auth/login",
        json={
            "identifier": "alice@argyron.ai",
            "password": "Str0ng!Telemetry#99",
            "remember_me": False,
        },
    )
    assert old_login.status_code == 401

    new_login = client.post(
        "/api/v1/auth/login",
        json={
            "identifier": "alice@argyron.ai",
            "password": new_password,
            "remember_me": False,
        },
    )
    assert new_login.status_code == 200


def test_oauth_providers_report_unconfigured_and_honest_501(
    client: TestClient,
) -> None:
    providers = client.get("/api/v1/auth/oauth/providers")
    assert providers.status_code == 200
    items = providers.json()
    assert len(items) == 4
    for item in items:
        assert item["configured"] is False
        assert item["authorization_ready"] is False
        assert len(item["missing_env_vars"]) > 0

    authz = client.get("/api/v1/auth/oauth/google/authorize")
    assert authz.status_code == 501
    assert authz.json()["code"] == "OAUTH_NOT_CONFIGURED"
    assert "OAUTH_GOOGLE_CLIENT_ID" in authz.json()["missing_env_vars"]


def test_disabled_and_unconfigured_delivery_providers_do_not_fake_send(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("EMAIL_PROVIDER", "disabled")
    monkeypatch.setenv("SMS_PROVIDER", "disabled")
    monkeypatch.setenv("AUTH_DEV_MODE", "false")
    get_settings.cache_clear()
    rate_limiter.clear()

    from app.main import create_app

    with TestClient(create_app()) as disabled_client:
        resp = disabled_client.post(
            "/api/v1/auth/register",
            json={
                "username": "disabled.delivery",
                "email": "disabled@argyron.ai",
                "mobile_number": "+14155550188",
                "password": "Str0ng!Telemetry#99",
                "confirm_password": "Str0ng!Telemetry#99",
                "accept_terms": True,
                "accept_privacy": True,
            },
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["email_delivery"]["dispatched"] is False
        assert body["email_delivery"]["development_mode"] is False
        assert body["email_delivery"]["development_preview_code"] is None
        assert body["mobile_delivery"]["dispatched"] is False

    monkeypatch.setenv("EMAIL_PROVIDER", "smtp")
    monkeypatch.setenv("SMTP_HOST", "")
    get_settings.cache_clear()
    with TestClient(create_app()) as smtp_missing_client:
        resp2 = smtp_missing_client.post(
            "/api/v1/auth/register",
            json={
                "username": "smtp.missing",
                "email": "smtp@argyron.ai",
                "mobile_number": "+14155550189",
                "password": "Str0ng!Telemetry#99",
                "confirm_password": "Str0ng!Telemetry#99",
                "accept_terms": True,
                "accept_privacy": True,
            },
        )
        assert resp2.status_code == 503
        assert resp2.json()["code"] == "EMAIL_PROVIDER_NOT_CONFIGURED"


def test_database_and_unexpected_errors_return_structured_json_without_tracebacks(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from sqlalchemy.exc import OperationalError

    from app.main import create_app

    def _raise_db_down(*_args, **_kwargs):
        raise OperationalError("SELECT 1", {}, Exception("connection refused secret=hidden"))

    monkeypatch.setattr("app.api.v1.auth.register_user", _raise_db_down)
    app = create_app()
    with TestClient(app, raise_server_exceptions=False) as test_client:
        resp = test_client.post(
            "/api/v1/auth/register",
            json={
                "username": "db.down.user",
                "email": "dbdown@argyron.ai",
                "mobile_number": "+14155550195",
                "password": "Str0ng!Telemetry#99",
                "confirm_password": "Str0ng!Telemetry#99",
                "accept_terms": True,
                "accept_privacy": True,
            },
        )
        assert resp.status_code == 503
        body = resp.json()
        assert body["code"] == "DATABASE_UNAVAILABLE"
        assert "secret=hidden" not in resp.text
        assert "Traceback" not in resp.text

    def _raise_runtime(*_args, **_kwargs):
        raise RuntimeError("boom sensitive_token_value")

    monkeypatch.setattr("app.api.v1.auth.register_user", _raise_runtime)
    with TestClient(app, raise_server_exceptions=False) as test_client:
        resp2 = test_client.post(
            "/api/v1/auth/register",
            json={
                "username": "err.user",
                "email": "erruser@argyron.ai",
                "mobile_number": "+14155550196",
                "password": "Str0ng!Telemetry#99",
                "confirm_password": "Str0ng!Telemetry#99",
                "accept_terms": True,
                "accept_privacy": True,
            },
        )
        assert resp2.status_code == 500
        body2 = resp2.json()
        assert body2["code"] == "INTERNAL_SERVER_ERROR"
        assert "sensitive_token_value" not in resp2.text
        assert "Traceback" not in resp2.text
