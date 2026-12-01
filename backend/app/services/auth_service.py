from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings
from app.core.security import (
    constant_time_hash_match,
    create_access_jwt,
    create_verification_ticket,
    decode_jwt_token,
    detect_identifier_kind,
    generate_numeric_otp,
    generate_opaque_token,
    hash_password,
    hash_secret_token,
    mask_email,
    mask_mobile,
    normalize_email,
    normalize_mobile,
    run_timing_equalizer,
    utc_now,
    validate_password_strength,
    verify_password,
)
from app.models.auth import (
    AuthSession,
    EmailVerification,
    MobileOtpVerification,
    PasswordResetToken,
    User,
    UserCredential,
    UserStatus,
)
from app.schemas.auth import (
    DeliveryChannelStatus,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    LoginResponse,
    RefreshSessionResponse,
    RegisterRequest,
    RegisterResponse,
    ResendEmailRequest,
    ResendMobileOtpRequest,
    ResetPasswordRequest,
    ResetPasswordResponse,
    SessionInfo,
    SessionListResponse,
    SessionRecordPublic,
    UserPublic,
    VerificationActionResponse,
    VerificationStatusResponse,
    VerifyEmailRequest,
    VerifyMobileOtpRequest,
)
from app.schemas.users import (
    AccountStatusResponse,
    ChangePasswordRequest,
    ChangePasswordResponse,
    UserProfileResponse,
)
from app.services.notifications import EmailDeliveryService, SmsDeliveryService


class AuthServiceError(Exception):
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        *,
        field: str | None = None,
        extra: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.field = field
        self.extra = extra or {}


@dataclass
class LoginResult:
    response: LoginResponse
    raw_session_token: str
    access_jwt: str
    csrf_token: str
    expires_max_age_seconds: int


def _next_verification_step(user: User) -> str:
    if not user.email_verified:
        return "verify_email"
    if not user.mobile_verified:
        return "verify_mobile"
    return "login"


def _resolve_user_from_ticket(
    db: Session,
    *,
    verification_ticket: str,
    settings: Settings,
) -> User:
    payload = decode_jwt_token(
        verification_ticket,
        expected_type="verification_ticket",
        settings=settings,
    )
    if payload is None:
        raise AuthServiceError(
            401,
            "INVALID_VERIFICATION_TICKET",
            "Verification session is invalid or expired. Sign in again to resume verification.",
        )
    try:
        user_id = uuid.UUID(str(payload.get("sub")))
    except ValueError as exc:
        raise AuthServiceError(
            401,
            "INVALID_VERIFICATION_TICKET",
            "Verification session could not be decoded.",
        ) from exc
    user = db.get(User, user_id)
    if user is None:
        raise AuthServiceError(404, "USER_NOT_FOUND", "Account could not be located.")
    return user


def _build_session_info(session: AuthSession) -> SessionInfo:
    return SessionInfo(
        session_id=session.id,
        remember_me=session.remember_me,
        expires_at=session.expires_at,
        last_seen_at=session.last_seen_at,
    )


def _issue_email_challenge(
    db: Session,
    *,
    user: User,
    settings: Settings,
) -> tuple[str, str]:
    now = utc_now()
    db.execute(
        update(EmailVerification)
        .where(
            EmailVerification.user_id == user.id,
            EmailVerification.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )
    raw_token = generate_opaque_token(32)
    raw_code = generate_numeric_otp(6)
    record = EmailVerification(
        user_id=user.id,
        email=user.email,
        token_hash=hash_secret_token(raw_token, settings),
        code_hash=hash_secret_token(raw_code, settings),
        expires_at=now + timedelta(minutes=settings.email_verify_ttl_minutes),
        last_sent_at=now,
    )
    db.add(record)
    return raw_token, raw_code


def _issue_mobile_challenge(
    db: Session,
    *,
    user: User,
    settings: Settings,
) -> str:
    now = utc_now()
    db.execute(
        update(MobileOtpVerification)
        .where(
            MobileOtpVerification.user_id == user.id,
            MobileOtpVerification.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )
    raw_otp = generate_numeric_otp(6)
    record = MobileOtpVerification(
        user_id=user.id,
        mobile_number=user.mobile_number,
        otp_hash=hash_secret_token(raw_otp, settings),
        expires_at=now + timedelta(minutes=settings.mobile_otp_ttl_minutes),
        max_attempts=settings.otp_max_attempts,
        last_sent_at=now,
    )
    db.add(record)
    return raw_otp


def register_user(
    db: Session,
    payload: RegisterRequest,
    settings: Settings,
) -> RegisterResponse:
    existing_email = db.scalar(select(User).where(User.email == payload.email))
    if existing_email is not None:
        raise AuthServiceError(
            409,
            "EMAIL_ALREADY_EXISTS",
            "An ARGYRON account with this email address already exists.",
            field="email",
        )

    existing_mobile = db.scalar(
        select(User).where(User.mobile_number == payload.mobile_number)
    )
    if existing_mobile is not None:
        raise AuthServiceError(
            409,
            "MOBILE_ALREADY_EXISTS",
            "This mobile number is already registered with an ARGYRON account.",
            field="mobile_number",
        )

    existing_username = db.scalar(select(User).where(User.username == payload.username))
    if existing_username is not None:
        raise AuthServiceError(
            409,
            "USERNAME_ALREADY_EXISTS",
            "This username is already taken. Choose another handle.",
            field="username",
        )

    now = utc_now()
    user = User(
        username=payload.username,
        email=payload.email,
        mobile_number=payload.mobile_number,
        status=UserStatus.PENDING_VERIFICATION.value,
        email_verified=False,
        mobile_verified=False,
        terms_accepted_at=now,
        privacy_accepted_at=now,
    )
    credential = UserCredential(
        password_hash=hash_password(payload.password),
        hash_algorithm="argon2id",
        password_updated_at=now,
    )
    user.credential = credential
    db.add(user)

    try:
        db.flush()
        raw_email_token, raw_email_code = _issue_email_challenge(
            db, user=user, settings=settings
        )
        raw_mobile_otp = _issue_mobile_challenge(db, user=user, settings=settings)
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise AuthServiceError(
            409,
            "ACCOUNT_CONFLICT",
            "An account with this username, email, or mobile number already exists.",
        ) from exc

    email_service = EmailDeliveryService(settings)
    sms_service = SmsDeliveryService(settings)
    try:
        email_delivery = email_service.send_verification_email(
            recipient_email=user.email,
            username=user.username,
            verification_code=raw_email_code,
            verification_token=raw_email_token,
        )
        mobile_delivery = sms_service.send_otp(
            recipient_mobile=user.mobile_number,
            otp_code=raw_mobile_otp,
            purpose="mobile verification",
        )
    except Exception:
        db.rollback()
        raise

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise AuthServiceError(
            409,
            "ACCOUNT_CONFLICT",
            "An account with this username, email, or mobile number already exists.",
        ) from exc
    db.refresh(user)

    verification_ticket = create_verification_ticket(user_id=user.id, settings=settings)
    return RegisterResponse(
        user=UserPublic.model_validate(user),
        verification_ticket=verification_ticket,
        masked_email=mask_email(user.email),
        masked_mobile=mask_mobile(user.mobile_number),
        email_delivery=email_delivery,
        mobile_delivery=mobile_delivery,
        next_step="verify_email",
        message=(
            "Account created with PENDING_VERIFICATION status. "
            "Complete email and mobile OTP verification before signing in."
        ),
    )


def verify_email(
    db: Session,
    payload: VerifyEmailRequest,
    settings: Settings,
) -> VerificationActionResponse:
    now = utc_now()

    if payload.token:
        token_digest = hash_secret_token(payload.token, settings)
        challenge = db.scalar(
            select(EmailVerification)
            .options(selectinload(EmailVerification.user))
            .where(EmailVerification.token_hash == token_digest)
        )
        if challenge is None or challenge.consumed_at is not None:
            raise AuthServiceError(
                400,
                "INVALID_VERIFICATION_TOKEN",
                "Verification link is invalid or has already been used.",
            )
        if challenge.expires_at <= now:
            raise AuthServiceError(
                400,
                "VERIFICATION_EXPIRED",
                "This verification link has expired. Request a new verification email.",
            )
        user = challenge.user
    else:
        assert payload.code is not None
        if payload.verification_ticket:
            user = _resolve_user_from_ticket(
                db, verification_ticket=payload.verification_ticket, settings=settings
            )
        else:
            assert payload.email is not None
            user = db.scalar(select(User).where(User.email == payload.email))
        if user is None:
            raise AuthServiceError(
                400,
                "INVALID_VERIFICATION_CODE",
                "Invalid email address or verification code.",
            )
        if user.email_verified:
            return VerificationActionResponse(
                status="already_verified",
                email_verified=True,
                mobile_verified=user.mobile_verified,
                account_status=user.status,
                next_step=_next_verification_step(user),
                message="Your email address is already verified.",
            )

        challenge = db.scalar(
            select(EmailVerification)
            .where(
                EmailVerification.user_id == user.id,
                EmailVerification.consumed_at.is_(None),
            )
            .order_by(EmailVerification.created_at.desc())
        )
        if challenge is None:
            raise AuthServiceError(
                400,
                "VERIFICATION_NOT_FOUND",
                "No active email verification challenge found. Request a new code.",
            )
        if challenge.expires_at <= now:
            raise AuthServiceError(
                400,
                "VERIFICATION_EXPIRED",
                "Email verification code has expired. Please request a fresh code.",
            )
        if challenge.attempts >= settings.otp_max_attempts:
            raise AuthServiceError(
                429,
                "VERIFICATION_ATTEMPTS_EXCEEDED",
                "Maximum email verification attempts reached. Request a new verification code.",
            )

        if not challenge.code_hash or not constant_time_hash_match(
            payload.code, challenge.code_hash, settings
        ):
            challenge.attempts += 1
            remaining = max(0, settings.otp_max_attempts - challenge.attempts)
            if remaining == 0:
                challenge.consumed_at = now
            db.commit()
            if remaining == 0:
                raise AuthServiceError(
                    429,
                    "VERIFICATION_ATTEMPTS_EXCEEDED",
                    "Maximum email verification attempts reached. Request a new verification code.",
                )
            raise AuthServiceError(
                400,
                "INVALID_VERIFICATION_CODE",
                f"Incorrect email verification code. {remaining} attempt(s) remaining.",
            )

    challenge.consumed_at = now
    db.execute(
        update(EmailVerification)
        .where(
            EmailVerification.user_id == user.id,
            EmailVerification.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )
    user.email_verified = True
    if user.email_verified_at is None:
        user.email_verified_at = now

    if user.mobile_verified and user.status != UserStatus.SUSPENDED.value:
        user.status = UserStatus.ACTIVE.value

    db.commit()
    db.refresh(user)

    next_step = _next_verification_step(user)
    return VerificationActionResponse(
        status="verified",
        email_verified=user.email_verified,
        mobile_verified=user.mobile_verified,
        account_status=user.status,
        next_step=next_step,
        message=(
            "Email verified and account activated. You can now sign in."
            if user.status == UserStatus.ACTIVE.value
            else "Email verified. Complete mobile OTP verification next."
        ),
    )


def resend_email_verification(
    db: Session,
    payload: ResendEmailRequest,
    settings: Settings,
) -> VerificationActionResponse:
    now = utc_now()
    user = (
        _resolve_user_from_ticket(
            db, verification_ticket=payload.verification_ticket, settings=settings
        )
        if payload.verification_ticket
        else db.scalar(select(User).where(User.email == payload.email))
    )
    if user is None:
        return VerificationActionResponse(
            status="accepted",
            email_verified=False,
            mobile_verified=False,
            account_status=UserStatus.PENDING_VERIFICATION.value,
            next_step="verify_email",
            message=(
                "If an unverified account exists for this email address, a fresh verification challenge has been issued."
            ),
            delivery=DeliveryChannelStatus(
                channel="email",
                provider=settings.email_provider,
                dispatched=False,
                development_mode=False,
                development_preview_code=None,
                message="No account details disclosed.",
            ),
        )

    if user.email_verified:
        return VerificationActionResponse(
            status="already_verified",
            email_verified=True,
            mobile_verified=user.mobile_verified,
            account_status=user.status,
            next_step=_next_verification_step(user),
            message="Email address is already verified.",
        )

    latest = db.scalar(
        select(EmailVerification)
        .where(EmailVerification.user_id == user.id)
        .order_by(EmailVerification.last_sent_at.desc())
    )
    if latest is not None:
        elapsed = (now - latest.last_sent_at).total_seconds()
        if elapsed < settings.email_resend_cooldown_seconds:
            retry_after = max(1, int(settings.email_resend_cooldown_seconds - elapsed))
            raise AuthServiceError(
                429,
                "RESEND_COOLDOWN",
                f"Wait {retry_after}s before requesting another verification email.",
                extra={"retry_after": retry_after},
            )

    raw_token, raw_code = _issue_email_challenge(db, user=user, settings=settings)
    db.flush()
    try:
        delivery = EmailDeliveryService(settings).send_verification_email(
            recipient_email=user.email,
            username=user.username,
            verification_code=raw_code,
            verification_token=raw_token,
        )
    except Exception:
        db.rollback()
        raise

    db.commit()
    return VerificationActionResponse(
        status="sent",
        email_verified=user.email_verified,
        mobile_verified=user.mobile_verified,
        account_status=user.status,
        next_step=_next_verification_step(user),
        message=delivery.message,
        delivery=delivery,
    )


def verify_mobile_otp(
    db: Session,
    payload: VerifyMobileOtpRequest,
    settings: Settings,
) -> VerificationActionResponse:
    now = utc_now()
    user = (
        _resolve_user_from_ticket(
            db, verification_ticket=payload.verification_ticket, settings=settings
        )
        if payload.verification_ticket
        else db.scalar(select(User).where(User.mobile_number == payload.mobile_number))
    )
    if user is None:
        raise AuthServiceError(
            400,
            "INVALID_OTP",
            "Invalid mobile number or verification OTP.",
        )

    if user.mobile_verified:
        return VerificationActionResponse(
            status="already_verified",
            email_verified=user.email_verified,
            mobile_verified=True,
            account_status=user.status,
            next_step=_next_verification_step(user),
            message="Mobile number is already verified.",
        )

    challenge = db.scalar(
        select(MobileOtpVerification)
        .where(
            MobileOtpVerification.user_id == user.id,
            MobileOtpVerification.consumed_at.is_(None),
        )
        .order_by(MobileOtpVerification.created_at.desc())
    )
    if challenge is None:
        raise AuthServiceError(
            400,
            "OTP_NOT_FOUND",
            "No active mobile OTP was found. Request a new code.",
        )
    if challenge.expires_at <= now:
        raise AuthServiceError(
            400,
            "OTP_EXPIRED",
            "Mobile verification OTP has expired. Request a new code.",
        )
    if challenge.attempts >= challenge.max_attempts:
        raise AuthServiceError(
            429,
            "OTP_ATTEMPTS_EXCEEDED",
            "Maximum mobile OTP attempts reached. Request a fresh code.",
        )

    if not constant_time_hash_match(payload.otp, challenge.otp_hash, settings):
        challenge.attempts += 1
        remaining = max(0, challenge.max_attempts - challenge.attempts)
        if remaining == 0:
            challenge.consumed_at = now
        db.commit()
        if remaining == 0:
            raise AuthServiceError(
                429,
                "OTP_ATTEMPTS_EXCEEDED",
                "Maximum mobile OTP attempts reached. Request a fresh code.",
            )
        raise AuthServiceError(
            400,
            "INVALID_OTP",
            f"Incorrect mobile OTP code. {remaining} attempt(s) remaining.",
        )

    challenge.consumed_at = now
    db.execute(
        update(MobileOtpVerification)
        .where(
            MobileOtpVerification.user_id == user.id,
            MobileOtpVerification.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )
    user.mobile_verified = True
    if user.mobile_verified_at is None:
        user.mobile_verified_at = now

    if user.email_verified and user.status != UserStatus.SUSPENDED.value:
        user.status = UserStatus.ACTIVE.value

    db.commit()
    db.refresh(user)

    return VerificationActionResponse(
        status="verified",
        email_verified=user.email_verified,
        mobile_verified=user.mobile_verified,
        account_status=user.status,
        next_step=_next_verification_step(user),
        message=(
            "Mobile number verified and account activated. You may now sign in."
            if user.status == UserStatus.ACTIVE.value
            else "Mobile number verified. Complete email verification next."
        ),
    )


def resend_mobile_otp(
    db: Session,
    payload: ResendMobileOtpRequest,
    settings: Settings,
) -> VerificationActionResponse:
    now = utc_now()
    user = (
        _resolve_user_from_ticket(
            db, verification_ticket=payload.verification_ticket, settings=settings
        )
        if payload.verification_ticket
        else db.scalar(select(User).where(User.mobile_number == payload.mobile_number))
    )
    if user is None:
        return VerificationActionResponse(
            status="accepted",
            email_verified=False,
            mobile_verified=False,
            account_status=UserStatus.PENDING_VERIFICATION.value,
            next_step="verify_mobile",
            message=(
                "If an unverified account exists for this mobile number, a fresh OTP challenge has been issued."
            ),
            delivery=DeliveryChannelStatus(
                channel="sms",
                provider=settings.sms_provider,
                dispatched=False,
                development_mode=False,
                development_preview_code=None,
                message="No account details disclosed.",
            ),
        )

    if user.mobile_verified:
        return VerificationActionResponse(
            status="already_verified",
            email_verified=user.email_verified,
            mobile_verified=True,
            account_status=user.status,
            next_step=_next_verification_step(user),
            message="Mobile number is already verified.",
        )

    latest = db.scalar(
        select(MobileOtpVerification)
        .where(MobileOtpVerification.user_id == user.id)
        .order_by(MobileOtpVerification.last_sent_at.desc())
    )
    if latest is not None:
        elapsed = (now - latest.last_sent_at).total_seconds()
        if elapsed < settings.mobile_resend_cooldown_seconds:
            retry_after = max(1, int(settings.mobile_resend_cooldown_seconds - elapsed))
            raise AuthServiceError(
                429,
                "RESEND_COOLDOWN",
                f"Wait {retry_after}s before requesting another SMS OTP.",
                extra={"retry_after": retry_after},
            )

    raw_otp = _issue_mobile_challenge(db, user=user, settings=settings)
    db.flush()
    try:
        delivery = SmsDeliveryService(settings).send_otp(
            recipient_mobile=user.mobile_number,
            otp_code=raw_otp,
            purpose="mobile verification",
        )
    except Exception:
        db.rollback()
        raise

    db.commit()
    return VerificationActionResponse(
        status="sent",
        email_verified=user.email_verified,
        mobile_verified=user.mobile_verified,
        account_status=user.status,
        next_step=_next_verification_step(user),
        message=delivery.message,
        delivery=delivery,
    )


def get_verification_status(
    db: Session,
    *,
    verification_ticket: str,
    settings: Settings,
) -> VerificationStatusResponse:
    payload = decode_jwt_token(
        verification_ticket,
        expected_type="verification_ticket",
        settings=settings,
    )
    if payload is None:
        raise AuthServiceError(
            401,
            "INVALID_VERIFICATION_TICKET",
            "Verification session is invalid or expired. Sign in or re-open your verification link.",
        )

    try:
        user_id = uuid.UUID(str(payload.get("sub")))
    except ValueError as exc:
        raise AuthServiceError(
            401,
            "INVALID_VERIFICATION_TICKET",
            "Verification session could not be decoded.",
        ) from exc

    user = db.get(User, user_id)
    if user is None:
        raise AuthServiceError(404, "USER_NOT_FOUND", "Account could not be located.")

    return VerificationStatusResponse(
        username=user.username,
        masked_email=mask_email(user.email),
        masked_mobile=mask_mobile(user.mobile_number),
        email_verified=user.email_verified,
        mobile_verified=user.mobile_verified,
        account_status=user.status,
        next_step=_next_verification_step(user),
    )


def login_user(
    db: Session,
    payload: LoginRequest,
    *,
    settings: Settings,
    user_agent: str | None,
    ip_address: str | None,
) -> LoginResult:
    now = utc_now()
    kind = detect_identifier_kind(payload.identifier)

    user: User | None = None
    if kind == "email":
        user = db.scalar(
            select(User)
            .options(selectinload(User.credential))
            .where(User.email == normalize_email(payload.identifier))
        )
    elif kind == "mobile":
        user = db.scalar(
            select(User)
            .options(selectinload(User.credential))
            .where(User.mobile_number == normalize_mobile(payload.identifier))
        )

    if user is None or user.credential is None:
        run_timing_equalizer(payload.password)
        raise AuthServiceError(
            401,
            "INVALID_CREDENTIALS",
            "Invalid email/mobile number or password.",
        )

    if user.locked_until is not None and user.locked_until > now:
        remaining_seconds = max(1, int((user.locked_until - now).total_seconds()))
        remaining_minutes = max(1, (remaining_seconds + 59) // 60)
        raise AuthServiceError(
            423,
            "ACCOUNT_LOCKED",
            f"Account temporarily locked after repeated failed attempts. Retry in {remaining_minutes} minute(s).",
            extra={
                "retry_after": remaining_seconds,
                "locked_until": user.locked_until.isoformat(),
            },
        )

    valid_pw, needs_rehash = verify_password(payload.password, user.credential.password_hash)
    if not valid_pw:
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= settings.login_lockout_threshold:
            user.locked_until = now + timedelta(minutes=settings.login_lockout_minutes)
            db.commit()
            retry_after = settings.login_lockout_minutes * 60
            raise AuthServiceError(
                423,
                "ACCOUNT_LOCKED",
                (
                    f"Too many failed login attempts. Account locked for "
                    f"{settings.login_lockout_minutes} minutes."
                ),
                extra={
                    "retry_after": retry_after,
                    "locked_until": user.locked_until.isoformat(),
                },
            )
        db.commit()
        raise AuthServiceError(
            401,
            "INVALID_CREDENTIALS",
            "Invalid email/mobile number or password.",
        )

    if needs_rehash:
        user.credential.password_hash = hash_password(payload.password)
        user.credential.password_updated_at = now

    user.failed_login_attempts = 0
    user.locked_until = None

    if user.status == UserStatus.SUSPENDED.value:
        db.commit()
        raise AuthServiceError(
            403,
            "ACCOUNT_SUSPENDED",
            "This account has been suspended. Contact your organization security administrator.",
        )

    if (
        not user.email_verified
        or not user.mobile_verified
        or user.status != UserStatus.ACTIVE.value
    ):
        db.commit()
        ticket = create_verification_ticket(user_id=user.id, settings=settings)
        raise AuthServiceError(
            403,
            "VERIFICATION_REQUIRED",
            "Complete both email and mobile OTP verification before signing in.",
            extra={
                "verification_ticket": ticket,
                "email_verified": user.email_verified,
                "mobile_verified": user.mobile_verified,
                "masked_email": mask_email(user.email),
                "masked_mobile": mask_mobile(user.mobile_number),
                "next_step": _next_verification_step(user),
            },
        )

    ttl = (
        timedelta(days=settings.remember_me_expire_days)
        if payload.remember_me
        else timedelta(hours=settings.session_expire_hours)
    )
    raw_session_token = generate_opaque_token(32)
    session = AuthSession(
        user_id=user.id,
        session_token_hash=hash_secret_token(raw_session_token, settings),
        remember_me=payload.remember_me,
        user_agent=user_agent[:512] if user_agent else None,
        ip_address=ip_address[:64] if ip_address else None,
        expires_at=now + ttl,
        last_seen_at=now,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    db.refresh(user)

    access_jwt = create_access_jwt(
        user_id=user.id,
        session_id=session.id,
        settings=settings,
    )
    csrf_token = generate_opaque_token(24)

    return LoginResult(
        response=LoginResponse(
            authenticated=True,
            user=UserPublic.model_validate(user),
            session=_build_session_info(session),
            csrf_token=csrf_token,
            message="Authenticated session established.",
        ),
        raw_session_token=raw_session_token,
        access_jwt=access_jwt,
        csrf_token=csrf_token,
        expires_max_age_seconds=int(ttl.total_seconds()),
    )


def request_password_reset(
    db: Session,
    payload: ForgotPasswordRequest,
    settings: Settings,
) -> ForgotPasswordResponse:
    now = utc_now()
    if payload.channel == "email":
        user = db.scalar(select(User).where(User.email == payload.contact))
    else:
        user = db.scalar(select(User).where(User.mobile_number == payload.contact))

    if user is None or user.status == UserStatus.SUSPENDED.value:
        return ForgotPasswordResponse(
            accepted=True,
            channel=payload.channel,
            message=(
                "If a matching ARGYRON account exists, recovery instructions have been prepared."
            ),
            delivery=DeliveryChannelStatus(
                channel="email" if payload.channel == "email" else "sms",
                provider=(
                    settings.email_provider
                    if payload.channel == "email"
                    else settings.sms_provider
                ),
                dispatched=False,
                development_mode=False,
                development_preview_code=None,
                message="No account details disclosed.",
            ),
        )

    db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )

    raw_secret = (
        generate_opaque_token(24)
        if payload.channel == "email"
        else generate_numeric_otp(6)
    )
    reset_record = PasswordResetToken(
        user_id=user.id,
        channel=payload.channel,
        token_hash=hash_secret_token(raw_secret, settings),
        expires_at=now + timedelta(minutes=settings.password_reset_ttl_minutes),
    )
    db.add(reset_record)
    db.flush()

    try:
        if payload.channel == "email":
            delivery = EmailDeliveryService(settings).send_password_reset_email(
                recipient_email=user.email,
                username=user.username,
                reset_token=raw_secret,
            )
        else:
            delivery = SmsDeliveryService(settings).send_otp(
                recipient_mobile=user.mobile_number,
                otp_code=raw_secret,
                purpose="password recovery",
            )
    except Exception:
        db.rollback()
        raise

    db.commit()
    return ForgotPasswordResponse(
        accepted=True,
        channel=payload.channel,
        message=(
            "If a matching ARGYRON account exists, recovery instructions have been prepared."
        ),
        delivery=delivery,
    )


def reset_password(
    db: Session,
    payload: ResetPasswordRequest,
    settings: Settings,
) -> ResetPasswordResponse:
    now = utc_now()
    token_digest = hash_secret_token(payload.token_or_code, settings)
    reset_record = db.scalar(
        select(PasswordResetToken)
        .options(selectinload(PasswordResetToken.user).selectinload(User.credential))
        .where(PasswordResetToken.token_hash == token_digest)
    )
    if reset_record is None or reset_record.consumed_at is not None:
        raise AuthServiceError(
            400,
            "INVALID_RESET_TOKEN",
            "Password recovery token or code is invalid or has already been used.",
        )
    if reset_record.expires_at <= now:
        raise AuthServiceError(
            400,
            "RESET_TOKEN_EXPIRED",
            "Password recovery token has expired. Request a new reset link.",
        )

    user = reset_record.user
    if user.credential is None:
        raise AuthServiceError(
            400,
            "CREDENTIALS_UNAVAILABLE",
            "Password credentials are not initialized for this account.",
        )

    strength_issues = validate_password_strength(
        payload.password, username=user.username, email=user.email
    )
    if strength_issues:
        raise AuthServiceError(
            422,
            "WEAK_PASSWORD",
            strength_issues[0],
            field="password",
        )

    user.credential.password_hash = hash_password(payload.password)
    user.credential.password_updated_at = now
    user.failed_login_attempts = 0
    user.locked_until = None

    reset_record.consumed_at = now
    db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )

    active_sessions_count = db.scalar(
        select(func.count(AuthSession.id)).where(
            AuthSession.user_id == user.id,
            AuthSession.revoked_at.is_(None),
        )
    ) or 0
    db.execute(
        update(AuthSession)
        .where(
            AuthSession.user_id == user.id,
            AuthSession.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )

    db.commit()
    return ResetPasswordResponse(
        reset=True,
        sessions_revoked=int(active_sessions_count),
        message="Password updated and active sessions revoked. Sign in with your new password.",
    )


def revoke_session(db: Session, session: AuthSession) -> None:
    session.revoked_at = utc_now()
    db.commit()


@dataclass
class RefreshSessionResult:
    response: RefreshSessionResponse
    access_jwt: str
    raw_session_token: str
    csrf_token: str
    expires_max_age_seconds: int


def refresh_auth_session(
    db: Session,
    *,
    user: User,
    session: AuthSession,
    settings: Settings,
) -> RefreshSessionResult:
    """Rotate session secrets, refresh expiry sliding window, and issue a new access JWT."""
    now = utc_now()
    ttl = (
        timedelta(days=settings.remember_me_expire_days)
        if session.remember_me
        else timedelta(hours=settings.session_expire_hours)
    )
    raw_session_token = generate_opaque_token(32)
    session.session_token_hash = hash_secret_token(raw_session_token, settings)
    session.expires_at = now + ttl
    session.last_seen_at = now
    db.commit()
    db.refresh(session)

    access_jwt = create_access_jwt(
        user_id=user.id,
        session_id=session.id,
        settings=settings,
    )
    csrf_token = generate_opaque_token(24)
    return RefreshSessionResult(
        response=RefreshSessionResponse(
            refreshed=True,
            user=UserPublic.model_validate(user),
            session=_build_session_info(session),
            csrf_token=csrf_token,
            message="Authenticated session refreshed.",
        ),
        access_jwt=access_jwt,
        raw_session_token=raw_session_token,
        csrf_token=csrf_token,
        expires_max_age_seconds=int(ttl.total_seconds()),
    )


def list_user_sessions(
    db: Session,
    *,
    user_id: uuid.UUID,
    current_session_id: uuid.UUID,
) -> SessionListResponse:
    now = utc_now()
    rows = list(
        db.scalars(
            select(AuthSession)
            .where(AuthSession.user_id == user_id)
            .order_by(AuthSession.last_seen_at.desc())
            .limit(50)
        )
    )
    records: list[SessionRecordPublic] = []
    active_count = 0
    for row in rows:
        is_active = row.revoked_at is None and row.expires_at > now
        if is_active:
            active_count += 1
        records.append(
            SessionRecordPublic(
                session_id=row.id,
                remember_me=row.remember_me,
                user_agent=row.user_agent,
                ip_address=row.ip_address,
                expires_at=row.expires_at,
                revoked_at=row.revoked_at,
                last_seen_at=row.last_seen_at,
                created_at=row.created_at,
                is_current=(row.id == current_session_id),
            )
        )
    return SessionListResponse(sessions=records, active_count=active_count)


def revoke_session_by_id(
    db: Session,
    *,
    user_id: uuid.UUID,
    target_session_id: uuid.UUID,
) -> AuthSession:
    session = db.scalar(
        select(AuthSession).where(
            AuthSession.id == target_session_id,
            AuthSession.user_id == user_id,
        )
    )
    if session is None:
        raise AuthServiceError(
            404,
            "SESSION_NOT_FOUND",
            "Authenticated session was not found.",
        )
    if session.revoked_at is None:
        session.revoked_at = utc_now()
        db.commit()
    return session


def revoke_all_user_sessions(
    db: Session,
    *,
    user_id: uuid.UUID,
    current_session_id: uuid.UUID,
    include_current: bool = False,
) -> int:
    now = utc_now()
    filters = [
        AuthSession.user_id == user_id,
        AuthSession.revoked_at.is_(None),
    ]
    if not include_current:
        filters.append(AuthSession.id != current_session_id)

    count = int(
        db.scalar(select(func.count(AuthSession.id)).where(*filters)) or 0
    )
    if count > 0:
        db.execute(update(AuthSession).where(*filters).values(revoked_at=now))
        db.commit()
    return count


def get_user_profile(db: Session, *, user: User) -> UserProfileResponse:
    now = utc_now()
    active_sessions = int(
        db.scalar(
            select(func.count(AuthSession.id)).where(
                AuthSession.user_id == user.id,
                AuthSession.revoked_at.is_(None),
                AuthSession.expires_at > now,
            )
        )
        or 0
    )
    credential = db.scalar(
        select(UserCredential).where(UserCredential.user_id == user.id)
    )
    return UserProfileResponse(
        user=UserPublic.model_validate(user),
        active_sessions_count=active_sessions,
        password_updated_at=credential.password_updated_at if credential else None,
    )


def update_user_profile(
    db: Session,
    *,
    user: User,
    new_username: str,
) -> UserProfileResponse:
    if new_username != user.username:
        conflict = db.scalar(
            select(User.id).where(
                User.username == new_username,
                User.id != user.id,
            )
        )
        if conflict is not None:
            raise AuthServiceError(
                409,
                "USERNAME_TAKEN",
                "This username is already taken.",
                field="username",
            )
        user.username = new_username
        db.commit()
        db.refresh(user)
    return get_user_profile(db, user=user)


def change_user_password(
    db: Session,
    *,
    user: User,
    current_session_id: uuid.UUID,
    payload: ChangePasswordRequest,
) -> ChangePasswordResponse:
    credential = db.scalar(
        select(UserCredential).where(UserCredential.user_id == user.id)
    )
    if credential is None:
        raise AuthServiceError(
            400,
            "CREDENTIALS_UNAVAILABLE",
            "Password credentials are not configured for this account.",
        )

    valid_pw, _ = verify_password(payload.current_password, credential.password_hash)
    if not valid_pw:
        raise AuthServiceError(
            401,
            "INVALID_CURRENT_PASSWORD",
            "Current password verification failed.",
            field="current_password",
        )

    strength_issues = validate_password_strength(
        payload.new_password, username=user.username, email=user.email
    )
    if strength_issues:
        raise AuthServiceError(
            422,
            "WEAK_PASSWORD",
            strength_issues[0],
            field="new_password",
        )

    now = utc_now()
    credential.password_hash = hash_password(payload.new_password)
    credential.password_updated_at = now
    db.commit()

    revoked_count = 0
    if payload.revoke_other_sessions:
        revoked_count = revoke_all_user_sessions(
            db,
            user_id=user.id,
            current_session_id=current_session_id,
            include_current=False,
        )

    return ChangePasswordResponse(
        changed=True,
        sessions_revoked=revoked_count,
        message="Password updated cleanly using Argon2id.",
    )


def deactivate_user_account(
    db: Session,
    *,
    user: User,
    current_session_id: uuid.UUID,
    current_password: str,
) -> AccountStatusResponse:
    credential = db.scalar(
        select(UserCredential).where(UserCredential.user_id == user.id)
    )
    if credential is None:
        raise AuthServiceError(
            400,
            "CREDENTIALS_UNAVAILABLE",
            "Password credentials are not configured for this account.",
        )

    valid_pw, _ = verify_password(current_password, credential.password_hash)
    if not valid_pw:
        raise AuthServiceError(
            401,
            "INVALID_CURRENT_PASSWORD",
            "Current password verification failed.",
            field="current_password",
        )

    user.status = UserStatus.SUSPENDED.value
    db.commit()
    revoked_count = revoke_all_user_sessions(
        db,
        user_id=user.id,
        current_session_id=current_session_id,
        include_current=True,
    )
    db.refresh(user)
    return AccountStatusResponse(
        user=UserPublic.model_validate(user),
        sessions_revoked=revoked_count,
        message="Account deactivated and all active sessions revoked.",
    )
