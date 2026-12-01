from __future__ import annotations

import uuid

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.security import decrypt_secret, encrypt_secret
from app.services.notifications import EmailDeliveryService, SmsDeliveryService


def _create_verified_user(
    client: TestClient,
    *,
    username: str = "phase1.op",
    email: str = "phase1.op@argyron.ai",
    mobile: str = "+14155550111",
    password: str = "Phase1!Argyron#2026",
) -> dict:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": email,
            "mobile_number": mobile,
            "password": password,
            "confirm_password": password,
            "accept_terms": True,
            "accept_privacy": True,
        },
    )
    assert reg.status_code == 201, reg.text
    reg_json = reg.json()
    ve = client.post(
        "/api/v1/auth/verify-email",
        json={
            "email": email,
            "code": reg_json["email_delivery"]["development_preview_code"],
        },
    )
    assert ve.status_code == 200, ve.text
    vm = client.post(
        "/api/v1/auth/verify-mobile",
        json={
            "mobile_number": mobile,
            "otp": reg_json["mobile_delivery"]["development_preview_code"],
        },
    )
    assert vm.status_code == 200, vm.text
    return {"username": username, "email": email, "mobile": mobile, "password": password}


def _login(client: TestClient, identifier: str, password: str, remember_me: bool = True) -> dict:
    resp = client.post(
        "/api/v1/auth/login",
        json={"identifier": identifier, "password": password, "remember_me": remember_me},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_session_refresh_list_and_individual_and_bulk_revocation(client: TestClient) -> None:
    user = _create_verified_user(client)

    # First login session
    s1 = _login(client, user["email"], user["password"])
    s1_id = s1["session"]["session_id"]
    s1_csrf = s1["csrf_token"]
    s1_cookies = dict(client.cookies)

    # Refresh rotates secrets and requires CSRF
    no_csrf = client.post("/api/v1/auth/refresh")
    assert no_csrf.status_code == 403
    refreshed = client.post(
        "/api/v1/auth/refresh",
        headers={"X-CSRF-Token": s1_csrf},
    )
    assert refreshed.status_code == 200, refreshed.text
    s1_refreshed = refreshed.json()
    assert s1_refreshed["refreshed"] is True
    assert s1_refreshed["session"]["session_id"] == s1_id
    assert s1_refreshed["csrf_token"] != s1_csrf
    s1_new_cookies = dict(client.cookies)
    s1_new_csrf = s1_refreshed["csrf_token"]

    # Old rotated session cookie can no longer authenticate if access cookie removed
    client.cookies.clear()
    client.cookies.set("argyron_session", s1_cookies["argyron_session"])
    assert client.get("/api/v1/auth/me").status_code == 401

    # Second login session from fresh client state
    client.cookies.clear()
    s2 = _login(client, user["email"], user["password"])
    s2_id = s2["session"]["session_id"]
    s2_csrf = s2["csrf_token"]

    sessions_resp = client.get("/api/v1/auth/sessions")
    assert sessions_resp.status_code == 200
    sessions_data = sessions_resp.json()
    assert sessions_data["active_count"] == 2
    by_id = {item["session_id"]: item for item in sessions_data["sessions"]}
    assert by_id[s2_id]["is_current"] is True
    assert by_id[s1_id]["is_current"] is False
    assert "session_token_hash" not in sessions_data["sessions"][0]

    # Revoke first session individually from second session
    rev_single = client.delete(
        f"/api/v1/auth/sessions/{s1_id}",
        headers={"X-CSRF-Token": s2_csrf},
    )
    assert rev_single.status_code == 200
    assert rev_single.json()["revoked"] is True

    # Unknown / cross-user session returns 404
    assert (
        client.delete(
            f"/api/v1/auth/sessions/{uuid.uuid4()}",
            headers={"X-CSRF-Token": s2_csrf},
        ).status_code
        == 404
    )

    # First session cookies are now rejected
    client.cookies.clear()
    for k, v in s1_new_cookies.items():
        client.cookies.set(k, v)
    assert client.get("/api/v1/auth/me").status_code == 401

    # Restore second session + add third, then revoke-all keeping current
    client.cookies.clear()
    s3 = _login(client, user["email"], user["password"])
    s3_csrf = s3["csrf_token"]
    _login(client, user["email"], user["password"])

    # With s3 cookies + s3 csrf -> wait, last login overwrote client.cookies, use latest csrf
    latest_csrf = client.cookies.get("argyron_csrf")
    rev_others = client.post(
        "/api/v1/auth/sessions/revoke-all",
        json={"include_current": False},
        headers={"X-CSRF-Token": latest_csrf},
    )
    assert rev_others.status_code == 200
    assert rev_others.json()["revoked_count"] >= 2
    assert client.get("/api/v1/auth/me").status_code == 200
    assert s1_new_csrf and s3_csrf


def test_user_profile_update_password_change_and_deactivation(client: TestClient) -> None:
    user1 = _create_verified_user(
        client,
        username="user.one",
        email="user.one@argyron.ai",
        mobile="+14155550121",
    )
    client.cookies.clear()
    _create_verified_user(
        client,
        username="user.two",
        email="user.two@argyron.ai",
        mobile="+14155550122",
    )

    client.cookies.clear()
    _login(client, user1["email"], user1["password"])
    csrf = client.cookies.get("argyron_csrf")

    profile = client.get("/api/v1/users/me")
    assert profile.status_code == 200
    assert profile.json()["user"]["username"] == "user.one"
    assert profile.json()["active_sessions_count"] == 1

    # Duplicate username rejected with 409
    dup = client.patch(
        "/api/v1/users/me",
        json={"username": "user.two"},
        headers={"X-CSRF-Token": csrf},
    )
    assert dup.status_code == 409

    # Valid username update
    upd = client.patch(
        "/api/v1/users/me",
        json={"username": "user.one.updated"},
        headers={"X-CSRF-Token": csrf},
    )
    assert upd.status_code == 200
    assert upd.json()["user"]["username"] == "user.one.updated"

    # Change password verifies old password and revokes other sessions
    other_session_login = _login(client, user1["email"], user1["password"])
    other_cookies = dict(client.cookies)
    client.cookies.clear()
    first_login = _login(client, user1["email"], user1["password"])
    first_csrf = first_login["csrf_token"]

    bad_pw = client.post(
        "/api/v1/users/me/change-password",
        json={
            "current_password": "WrongPassword#2026",
            "new_password": "NewPhase1!Argyron#2026",
            "confirm_password": "NewPhase1!Argyron#2026",
            "revoke_other_sessions": True,
        },
        headers={"X-CSRF-Token": first_csrf},
    )
    assert bad_pw.status_code == 401

    new_pw = "NewPhase1!Argyron#2026"
    ok_pw = client.post(
        "/api/v1/users/me/change-password",
        json={
            "current_password": user1["password"],
            "new_password": new_pw,
            "confirm_password": new_pw,
            "revoke_other_sessions": True,
        },
        headers={"X-CSRF-Token": first_csrf},
    )
    assert ok_pw.status_code == 200
    assert ok_pw.json()["changed"] is True
    assert ok_pw.json()["sessions_revoked"] >= 1

    # Other session was revoked
    saved_first_cookies = dict(client.cookies)
    client.cookies.clear()
    for k, v in other_cookies.items():
        client.cookies.set(k, v)
    assert client.get("/api/v1/auth/me").status_code == 401
    assert other_session_login["authenticated"] is True

    # Restore first session and deactivate account
    client.cookies.clear()
    for k, v in saved_first_cookies.items():
        client.cookies.set(k, v)
    deact = client.post(
        "/api/v1/users/me/deactivate",
        json={"current_password": new_pw, "reason": "Offboarding test"},
        headers={"X-CSRF-Token": first_csrf},
    )
    assert deact.status_code == 200
    assert deact.json()["user"]["status"] == "SUSPENDED"
    assert client.get("/api/v1/auth/me").status_code == 401


def test_production_config_validation_crypto_and_no_dev_preview_leak() -> None:
    bad_prod = Settings(
        _env_file=None,
        app_env="production",
        jwt_secret_key="CHANGE_ME_DEV_ONLY",
        token_hmac_pepper="CHANGE_ME_PEPPER",
        integration_encryption_key="",
        cookie_secure=False,
        auth_dev_mode=True,
    )
    try:
        bad_prod.validate_production_configuration()
        raise AssertionError("Expected production config validation failure")
    except ValueError:
        pass

    good_prod = Settings(
        _env_file=None,
        app_env="production",
        jwt_secret_key="a" * 48,
        token_hmac_pepper="b" * 48,
        integration_encryption_key="c" * 48,
        cookie_secure=True,
        auth_dev_mode=False,
        email_provider="disabled",
        sms_provider="disabled",
    )
    good_prod.validate_production_configuration()

    # Encryption round-trip
    cipher = encrypt_secret("arn:aws:iam::123456789012:role/ArgyronReadOnly", good_prod)
    assert "123456789012" not in cipher
    assert decrypt_secret(cipher, good_prod) == "arn:aws:iam::123456789012:role/ArgyronReadOnly"

    # Dev preview codes strictly blocked when app_env=production
    email_svc = EmailDeliveryService(good_prod)
    sms_svc = SmsDeliveryService(good_prod)
    e_status = email_svc.send_verification_email(
        recipient_email="sec@argyron.ai",
        username="sec",
        verification_code="123456",
        verification_token="tok_abcdef1234567890",
    )
    s_status = sms_svc.send_otp(recipient_mobile="+14155550199", otp_code="654321")
    assert e_status.development_preview_code is None
    assert s_status.development_preview_code is None
