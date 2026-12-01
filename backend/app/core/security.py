from __future__ import annotations

import base64
import hashlib
import hmac
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from argon2 import PasswordHasher, Type
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from cryptography.fernet import Fernet, InvalidToken

from app.core.config import Settings

USERNAME_PATTERN = re.compile(r"^[a-zA-Z0-9._-]{3,32}$")
EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
MOBILE_PATTERN = re.compile(r"^\+?[1-9]\d{6,14}$")
SPECIAL_CHAR_PATTERN = re.compile(r"[^A-Za-z0-9]")

# Argon2id configuration following OWASP minimum recommendations
_password_hasher = PasswordHasher(
    time_cost=3,
    memory_cost=65536,
    parallelism=4,
    hash_len=32,
    salt_len=16,
    type=Type.ID,
)

# Precomputed dummy Argon2id hash so invalid-user login timings stay balanced
_DUMMY_PASSWORD_HASH = _password_hasher.hash("Argyron#DummyTimingGuard2026!")


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def normalize_email(email: str) -> str:
    return email.strip().lower()


def normalize_username(username: str) -> str:
    return username.strip().lower()


def normalize_mobile(mobile: str) -> str:
    compact = re.sub(r"[\s\-().]", "", mobile.strip())
    if compact and not compact.startswith("+"):
        return f"+{compact}"
    return compact


def detect_identifier_kind(identifier: str) -> str:
    stripped = identifier.strip()
    if "@" in stripped and EMAIL_PATTERN.match(stripped):
        return "email"
    digits = re.sub(r"[\s\-().]", "", stripped)
    if MOBILE_PATTERN.match(digits):
        return "mobile"
    return "unknown"


def mask_email(email: str) -> str:
    parts = email.split("@", 1)
    if len(parts) != 2:
        return "***"
    local, domain = parts
    visible = local[:2] if len(local) > 2 else local[:1]
    return f"{visible}***@{domain}"


def mask_mobile(mobile: str) -> str:
    if len(mobile) < 6:
        return "***"
    return f"{mobile[:3]} ••• ••{mobile[-2:]}"


def validate_password_strength(
    password: str,
    username: str | None = None,
    email: str | None = None,
) -> list[str]:
    issues: list[str] = []
    if len(password) < 10:
        issues.append("Password must be at least 10 characters long.")
    if password != password.strip():
        issues.append("Password cannot begin or end with whitespace.")
    if not any(ch.isupper() for ch in password):
        issues.append("Password must include at least one uppercase letter.")
    if not any(ch.islower() for ch in password):
        issues.append("Password must include at least one lowercase letter.")
    if not any(ch.isdigit() for ch in password):
        issues.append("Password must include at least one digit (0-9).")
    if not SPECIAL_CHAR_PATTERN.search(password):
        issues.append("Password must include at least one special character.")

    lowered = password.lower()
    if username and len(username.strip()) >= 3 and username.strip().lower() in lowered:
        issues.append("Password must not contain your username.")
    if email and "@" in email:
        local_part = email.split("@", 1)[0].strip().lower()
        if len(local_part) >= 4 and local_part in lowered:
            issues.append("Password must not contain your email prefix.")
    return issues


def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> tuple[bool, bool]:
    """Return (is_valid, needs_rehash)."""
    try:
        valid = _password_hasher.verify(password_hash, password)
        return valid, _password_hasher.check_needs_rehash(password_hash)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False, False


def run_timing_equalizer(password: str) -> None:
    try:
        _password_hasher.verify(_DUMMY_PASSWORD_HASH, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        pass


def generate_numeric_otp(digits: int = 6) -> str:
    lower = 10 ** (digits - 1)
    upper = (10**digits) - 1
    return str(secrets.randbelow(upper - lower + 1) + lower)


def generate_opaque_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def hash_secret_token(raw_value: str, settings: Settings) -> str:
    digest = hmac.new(
        key=settings.token_hmac_pepper.encode("utf-8"),
        msg=raw_value.encode("utf-8"),
        digestmod=hashlib.sha256,
    ).hexdigest()
    return digest


def constant_time_hash_match(raw_candidate: str, stored_hash: str, settings: Settings) -> bool:
    candidate_hash = hash_secret_token(raw_candidate, settings)
    return hmac.compare_digest(candidate_hash, stored_hash)


def create_access_jwt(
    *,
    user_id: uuid.UUID,
    session_id: uuid.UUID,
    settings: Settings,
) -> str:
    now = utc_now()
    expires_at = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "sid": str(session_id),
        "jti": str(uuid.uuid4()),
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
        "iss": settings.app_name,
    }
    return jwt.encode(
        payload,
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )


def create_verification_ticket(
    *,
    user_id: uuid.UUID,
    settings: Settings,
) -> str:
    now = utc_now()
    expires_at = now + timedelta(minutes=settings.verification_ticket_expire_minutes)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "type": "verification_ticket",
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
        "iss": settings.app_name,
    }
    return jwt.encode(
        payload,
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )


def decode_jwt_token(
    token: str,
    *,
    expected_type: str,
    settings: Settings,
) -> dict[str, Any] | None:
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            issuer=settings.app_name,
        )
    except jwt.PyJWTError:
        return None
    if payload.get("type") != expected_type:
        return None
    return payload


def _derive_fernet(settings: Settings) -> Fernet:
    raw_key = settings.integration_encryption_key.strip()
    if not raw_key:
        if settings.app_env == "production":
            raise RuntimeError("INTEGRATION_ENCRYPTION_KEY is required in production.")
        raw_key = f"dev-fallback:{settings.token_hmac_pepper}"
    digest = hashlib.sha256(raw_key.encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_secret(plaintext: str, settings: Settings) -> str:
    """Encrypt sensitive integration metadata with authenticated symmetric encryption."""
    fernet = _derive_fernet(settings)
    return fernet.encrypt(plaintext.encode("utf-8")).decode("ascii")


def decrypt_secret(ciphertext: str, settings: Settings) -> str:
    """Decrypt previously encrypted integration metadata."""
    fernet = _derive_fernet(settings)
    try:
        return fernet.decrypt(ciphertext.encode("ascii")).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt stored integration metadata.") from exc
