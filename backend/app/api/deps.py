from __future__ import annotations

import hmac
import uuid
from collections.abc import Callable
from dataclasses import dataclass

from fastapi import Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings, get_settings
from app.core.rbac import get_role_permissions, has_minimum_role
from app.core.security import decode_jwt_token, hash_secret_token, utc_now
from app.db.session import get_db, set_rls_organization_context
from app.models.auth import AuthSession, User, UserStatus
from app.models.organization import Organization, OrganizationMember, OrganizationRole
from app.services.auth_service import AuthServiceError
from app.services.org_service import ensure_user_default_organization

ACCESS_COOKIE_NAME = "argyron_access"
SESSION_COOKIE_NAME = "argyron_session"
CSRF_COOKIE_NAME = "argyron_csrf"


@dataclass
class AuthContext:
    user: User
    session: AuthSession
    used_cookie_auth: bool
    refreshed_access_jwt: str | None = None


@dataclass
class TenantContext:
    user: User
    session: AuthSession
    organization: Organization
    membership: OrganizationMember
    role: str
    permissions: list[str]
    used_cookie_auth: bool


def extract_client_ip(request: Request) -> str:
    forwarded_for = request.headers.get("x-forwarded-for", "").strip()
    if forwarded_for:
        return forwarded_for.split(",", 1)[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def get_current_auth_context(
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AuthContext:
    now = utc_now()
    auth_header = request.headers.get("authorization", "")
    bearer_token: str | None = None
    if auth_header.lower().startswith("bearer "):
        bearer_token = auth_header[7:].strip()

    access_cookie = request.cookies.get(ACCESS_COOKIE_NAME)
    session_cookie = request.cookies.get(SESSION_COOKIE_NAME)

    used_cookie_auth = False
    auth_session: AuthSession | None = None
    access_jwt = bearer_token or access_cookie

    if access_jwt:
        used_cookie_auth = bearer_token is None and access_cookie is not None
        payload = decode_jwt_token(
            access_jwt,
            expected_type="access",
            settings=settings,
        )
        if payload is not None:
            try:
                user_id = uuid.UUID(str(payload.get("sub")))
                session_id = uuid.UUID(str(payload.get("sid")))
            except ValueError:
                user_id = None
                session_id = None
            if user_id and session_id:
                candidate = db.scalar(
                    select(AuthSession)
                    .options(selectinload(AuthSession.user))
                    .where(
                        AuthSession.id == session_id,
                        AuthSession.user_id == user_id,
                    )
                )
                if candidate is not None:
                    auth_session = candidate

    if auth_session is None and session_cookie:
        used_cookie_auth = True
        session_hash = hash_secret_token(session_cookie, settings)
        auth_session = db.scalar(
            select(AuthSession)
            .options(selectinload(AuthSession.user))
            .where(AuthSession.session_token_hash == session_hash)
        )

    if auth_session is None:
        raise AuthServiceError(
            401,
            "AUTHENTICATION_REQUIRED",
            "Authentication required. Sign in to continue.",
        )

    if auth_session.revoked_at is not None:
        raise AuthServiceError(
            401,
            "SESSION_REVOKED",
            "This session has been signed out or revoked. Please sign in again.",
        )

    if auth_session.expires_at <= now:
        raise AuthServiceError(
            401,
            "SESSION_EXPIRED",
            "Your authenticated session has expired. Please sign in again.",
        )

    user = auth_session.user
    if user.status != UserStatus.ACTIVE.value or not user.email_verified or not user.mobile_verified:
        raise AuthServiceError(
            403,
            "VERIFICATION_REQUIRED",
            "Verified active account required.",
        )

    auth_session.last_seen_at = now
    db.commit()
    db.refresh(auth_session)

    return AuthContext(
        user=user,
        session=auth_session,
        used_cookie_auth=used_cookie_auth,
    )


def require_csrf_if_cookie_auth(
    request: Request,
    ctx: AuthContext = Depends(get_current_auth_context),
) -> AuthContext:
    if ctx.used_cookie_auth:
        csrf_cookie = request.cookies.get(CSRF_COOKIE_NAME, "")
        csrf_header = request.headers.get("x-csrf-token", "")
        if not csrf_cookie or not csrf_header or not hmac.compare_digest(csrf_cookie, csrf_header):
            raise AuthServiceError(
                403,
                "CSRF_VALIDATION_FAILED",
                "Missing or invalid CSRF protection header.",
            )
    return ctx


def _resolve_validated_tenant_context(
    *,
    db: Session,
    ctx: AuthContext,
    explicit_org_id: uuid.UUID | None,
) -> TenantContext:
    if explicit_org_id is not None:
        member = db.scalar(
            select(OrganizationMember)
            .options(selectinload(OrganizationMember.organization))
            .where(
                OrganizationMember.organization_id == explicit_org_id,
                OrganizationMember.user_id == ctx.user.id,
            )
        )
        if member is None:
            raise AuthServiceError(
                403,
                "TENANT_ACCESS_DENIED",
                "You do not have access to the requested organization.",
            )
        org = member.organization
        if org.status != "ACTIVE":
            raise AuthServiceError(
                403,
                "ORGANIZATION_SUSPENDED",
                "The requested organization is suspended.",
            )
    else:
        org, member = ensure_user_default_organization(
            db, user=ctx.user, session=ctx.session
        )

    set_rls_organization_context(db, org.id)
    return TenantContext(
        user=ctx.user,
        session=ctx.session,
        organization=org,
        membership=member,
        role=member.role,
        permissions=get_role_permissions(member.role),
        used_cookie_auth=ctx.used_cookie_auth,
    )


def get_current_tenant_context(
    request: Request,
    x_organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
    ctx: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> TenantContext:
    explicit_org_id: uuid.UUID | None = None
    path_org = request.path_params.get("organization_id")
    raw_org = str(path_org) if path_org is not None else x_organization_id
    if raw_org is not None and raw_org.strip():
        try:
            explicit_org_id = uuid.UUID(raw_org.strip())
        except ValueError as exc:
            raise AuthServiceError(
                400,
                "INVALID_ORGANIZATION_ID",
                "Invalid organization identifier format.",
            ) from exc
    return _resolve_validated_tenant_context(
        db=db, ctx=ctx, explicit_org_id=explicit_org_id
    )


def require_tenant_role(
    minimum_role: OrganizationRole,
    *,
    require_csrf: bool = False,
) -> Callable[..., TenantContext]:
    def dependency(
        request: Request,
        x_organization_id: str | None = Header(default=None, alias="X-Organization-Id"),
        ctx: AuthContext = Depends(
            require_csrf_if_cookie_auth if require_csrf else get_current_auth_context
        ),
        db: Session = Depends(get_db),
    ) -> TenantContext:
        explicit_org_id: uuid.UUID | None = None
        path_org = request.path_params.get("organization_id")
        raw_org = str(path_org) if path_org is not None else x_organization_id
        if raw_org is not None and raw_org.strip():
            try:
                explicit_org_id = uuid.UUID(raw_org.strip())
            except ValueError as exc:
                raise AuthServiceError(
                    400,
                    "INVALID_ORGANIZATION_ID",
                    "Invalid organization identifier format.",
                ) from exc

        tenant = _resolve_validated_tenant_context(
            db=db, ctx=ctx, explicit_org_id=explicit_org_id
        )
        if not has_minimum_role(tenant.role, minimum_role):
            raise AuthServiceError(
                403,
                "INSUFFICIENT_ROLE_PERMISSIONS",
                f"Role {minimum_role.value} or higher is required for this operation.",
            )
        return tenant

    return dependency
