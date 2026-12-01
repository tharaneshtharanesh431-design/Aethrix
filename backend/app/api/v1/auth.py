from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from app.api.deps import (
    ACCESS_COOKIE_NAME,
    CSRF_COOKIE_NAME,
    SESSION_COOKIE_NAME,
    AuthContext,
    extract_client_ip,
    get_current_auth_context,
    require_csrf_if_cookie_auth,
)
from app.core.config import Settings, get_settings
from app.core.rate_limit import rate_limiter
from app.core.security import create_access_jwt
from app.db.session import get_db
from app.schemas.auth import (
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    LoginResponse,
    LogoutResponse,
    MeResponse,
    OAuthProviderStatus,
    RefreshSessionResponse,
    RegisterRequest,
    RegisterResponse,
    ResendEmailRequest,
    ResendMobileOtpRequest,
    ResetPasswordRequest,
    ResetPasswordResponse,
    RevokeAllSessionsRequest,
    RevokeAllSessionsResponse,
    RevokeSessionResponse,
    SessionInfo,
    SessionListResponse,
    UserPublic,
    VerificationActionResponse,
    VerificationStatusResponse,
    VerifyEmailRequest,
    VerifyMobileOtpRequest,
)
from app.services.auth_service import (
    get_verification_status,
    list_user_sessions,
    login_user,
    refresh_auth_session,
    register_user,
    request_password_reset,
    resend_email_verification,
    resend_mobile_otp,
    reset_password,
    revoke_all_user_sessions,
    revoke_session,
    revoke_session_by_id,
    verify_email,
    verify_mobile_otp,
)
from app.services.oauth_service import (
    OAuthProviderName,
    list_oauth_providers,
    prepare_oauth_authorization,
)

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


def _set_auth_cookies(
    response: Response,
    *,
    access_jwt: str,
    raw_session_token: str,
    csrf_token: str,
    session_max_age: int,
    settings: Settings,
) -> None:
    cookie_domain = settings.cookie_domain or None
    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_jwt,
        max_age=settings.access_token_expire_minutes * 60,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        domain=cookie_domain,
        path="/",
    )
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=raw_session_token,
        max_age=session_max_age,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        domain=cookie_domain,
        path="/",
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        max_age=session_max_age,
        httponly=False,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        domain=cookie_domain,
        path="/",
    )


def _clear_auth_cookies(response: Response, settings: Settings) -> None:
    cookie_domain = settings.cookie_domain or None
    for name in (ACCESS_COOKIE_NAME, SESSION_COOKIE_NAME, CSRF_COOKIE_NAME):
        response.delete_cookie(key=name, path="/", domain=cookie_domain)


@router.post("/register", response_model=RegisterResponse, status_code=201)
def register(
    payload: RegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RegisterResponse:
    client_ip = extract_client_ip(request)
    rate_limiter.check_and_consume(
        f"register:{client_ip}",
        limit=settings.rate_limit_max_attempts,
        window_seconds=settings.rate_limit_window_seconds,
        detail="Too many registration attempts from this network. Try again shortly.",
    )
    return register_user(db, payload, settings)


@router.post("/verify-email", response_model=VerificationActionResponse)
def verify_email_endpoint(
    payload: VerifyEmailRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> VerificationActionResponse:
    client_ip = extract_client_ip(request)
    rate_limiter.check_and_consume(
        f"verify_email:{client_ip}",
        limit=settings.rate_limit_max_attempts,
        window_seconds=settings.rate_limit_window_seconds,
    )
    return verify_email(db, payload, settings)


@router.post("/resend-email", response_model=VerificationActionResponse)
def resend_email_endpoint(
    payload: ResendEmailRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> VerificationActionResponse:
    client_ip = extract_client_ip(request)
    rate_limiter.check_and_consume(
        f"resend_email:{client_ip}:{payload.email}",
        limit=settings.rate_limit_max_attempts,
        window_seconds=settings.rate_limit_window_seconds,
    )
    return resend_email_verification(db, payload, settings)


@router.post("/verify-mobile", response_model=VerificationActionResponse)
def verify_mobile_endpoint(
    payload: VerifyMobileOtpRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> VerificationActionResponse:
    client_ip = extract_client_ip(request)
    rate_limiter.check_and_consume(
        f"verify_mobile:{client_ip}:{payload.mobile_number}",
        limit=settings.rate_limit_max_attempts,
        window_seconds=settings.rate_limit_window_seconds,
    )
    return verify_mobile_otp(db, payload, settings)


@router.post("/resend-otp", response_model=VerificationActionResponse)
def resend_otp_endpoint(
    payload: ResendMobileOtpRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> VerificationActionResponse:
    client_ip = extract_client_ip(request)
    rate_limiter.check_and_consume(
        f"resend_otp:{client_ip}:{payload.mobile_number}",
        limit=settings.rate_limit_max_attempts,
        window_seconds=settings.rate_limit_window_seconds,
    )
    return resend_mobile_otp(db, payload, settings)


@router.get("/verification-status", response_model=VerificationStatusResponse)
def verification_status_endpoint(
    ticket: str = Query(..., min_length=16, max_length=1024),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> VerificationStatusResponse:
    return get_verification_status(db, verification_ticket=ticket, settings=settings)


@router.post("/login", response_model=LoginResponse)
def login_endpoint(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> LoginResponse:
    client_ip = extract_client_ip(request)
    rate_limiter.check_and_consume(
        f"login:{client_ip}",
        limit=settings.rate_limit_max_attempts,
        window_seconds=settings.rate_limit_window_seconds,
        detail="Too many authentication attempts from this network. Wait before trying again.",
    )
    user_agent = request.headers.get("user-agent")
    result = login_user(
        db,
        payload,
        settings=settings,
        user_agent=user_agent,
        ip_address=client_ip,
    )
    _set_auth_cookies(
        response,
        access_jwt=result.access_jwt,
        raw_session_token=result.raw_session_token,
        csrf_token=result.csrf_token,
        session_max_age=result.expires_max_age_seconds,
        settings=settings,
    )
    return result.response


@router.post("/logout", response_model=LogoutResponse)
def logout_endpoint(
    response: Response,
    ctx: AuthContext = Depends(require_csrf_if_cookie_auth),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> LogoutResponse:
    revoke_session(db, ctx.session)
    _clear_auth_cookies(response, settings)
    return LogoutResponse(logged_out=True, message="Signed out and session revoked.")


@router.get("/me", response_model=MeResponse)
def me_endpoint(
    request: Request,
    response: Response,
    ctx: AuthContext = Depends(get_current_auth_context),
    settings: Settings = Depends(get_settings),
) -> MeResponse:
    # Renew short-lived access cookie transparently if authenticated via session cookie
    if ctx.used_cookie_auth and not request.cookies.get(ACCESS_COOKIE_NAME):
        refreshed_jwt = create_access_jwt(
            user_id=ctx.user.id,
            session_id=ctx.session.id,
            settings=settings,
        )
        response.set_cookie(
            key=ACCESS_COOKIE_NAME,
            value=refreshed_jwt,
            max_age=settings.access_token_expire_minutes * 60,
            httponly=True,
            secure=settings.cookie_secure,
            samesite=settings.cookie_samesite,
            domain=settings.cookie_domain or None,
            path="/",
        )

    return MeResponse(
        user=UserPublic.model_validate(ctx.user),
        session=SessionInfo(
            session_id=ctx.session.id,
            remember_me=ctx.session.remember_me,
            expires_at=ctx.session.expires_at,
            last_seen_at=ctx.session.last_seen_at,
        ),
    )


@router.post("/refresh", response_model=RefreshSessionResponse)
def refresh_session_endpoint(
    response: Response,
    ctx: AuthContext = Depends(require_csrf_if_cookie_auth),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RefreshSessionResponse:
    result = refresh_auth_session(
        db,
        user=ctx.user,
        session=ctx.session,
        settings=settings,
    )
    _set_auth_cookies(
        response,
        access_jwt=result.access_jwt,
        raw_session_token=result.raw_session_token,
        csrf_token=result.csrf_token,
        session_max_age=result.expires_max_age_seconds,
        settings=settings,
    )
    return result.response


@router.get("/sessions", response_model=SessionListResponse)
def list_sessions_endpoint(
    ctx: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> SessionListResponse:
    return list_user_sessions(
        db,
        user_id=ctx.user.id,
        current_session_id=ctx.session.id,
    )


@router.post("/sessions/revoke-all", response_model=RevokeAllSessionsResponse)
def revoke_all_sessions_endpoint(
    response: Response,
    payload: RevokeAllSessionsRequest | None = None,
    ctx: AuthContext = Depends(require_csrf_if_cookie_auth),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RevokeAllSessionsResponse:
    include_current = payload.include_current if payload is not None else False
    revoked_count = revoke_all_user_sessions(
        db,
        user_id=ctx.user.id,
        current_session_id=ctx.session.id,
        include_current=include_current,
    )
    if include_current:
        _clear_auth_cookies(response, settings)
    return RevokeAllSessionsResponse(
        revoked_count=revoked_count,
        message=(
            "All sessions revoked."
            if include_current
            else "All other active sessions revoked."
        ),
    )


@router.delete("/sessions/{session_id}", response_model=RevokeSessionResponse)
def revoke_single_session_endpoint(
    session_id: uuid.UUID,
    response: Response,
    ctx: AuthContext = Depends(require_csrf_if_cookie_auth),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RevokeSessionResponse:
    revoked = revoke_session_by_id(
        db,
        user_id=ctx.user.id,
        target_session_id=session_id,
    )
    if revoked.id == ctx.session.id:
        _clear_auth_cookies(response, settings)
    return RevokeSessionResponse(
        revoked=True,
        session_id=revoked.id,
        message="Session revoked cleanly.",
    )


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
def forgot_password_endpoint(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ForgotPasswordResponse:
    client_ip = extract_client_ip(request)
    rate_limiter.check_and_consume(
        f"forgot_password:{client_ip}:{payload.contact}",
        limit=settings.rate_limit_max_attempts,
        window_seconds=settings.rate_limit_window_seconds,
    )
    return request_password_reset(db, payload, settings)


@router.post("/reset-password", response_model=ResetPasswordResponse)
def reset_password_endpoint(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> ResetPasswordResponse:
    client_ip = extract_client_ip(request)
    rate_limiter.check_and_consume(
        f"reset_password:{client_ip}",
        limit=settings.rate_limit_max_attempts,
        window_seconds=settings.rate_limit_window_seconds,
    )
    return reset_password(db, payload, settings)


@router.get("/oauth/providers", response_model=list[OAuthProviderStatus])
def oauth_providers_endpoint(
    settings: Settings = Depends(get_settings),
) -> list[OAuthProviderStatus]:
    return list_oauth_providers(settings)


@router.get("/oauth/{provider}/authorize")
def oauth_authorize_endpoint(
    provider: OAuthProviderName,
    settings: Settings = Depends(get_settings),
) -> JSONResponse:
    ready, status, auth_url = prepare_oauth_authorization(provider, settings)
    if not ready or not auth_url:
        return JSONResponse(
            status_code=501,
            content={
                "code": "OAUTH_NOT_CONFIGURED",
                "provider": status.provider,
                "display_name": status.display_name,
                "configured": False,
                "missing_env_vars": status.missing_env_vars,
                "message": status.message,
            },
        )
    return JSONResponse(
        status_code=200,
        content={
            "provider": status.provider,
            "display_name": status.display_name,
            "configured": True,
            "authorization_url": auth_url,
            "message": status.message,
        },
    )
