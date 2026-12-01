from __future__ import annotations

import re
import uuid
from datetime import timedelta
from typing import Any

from fastapi import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import Settings
from app.core.rbac import get_role_permissions, has_minimum_role
from app.core.security import generate_opaque_token, hash_secret_token, normalize_email, utc_now
from app.db.session import set_rls_organization_context
from app.models.auth import AuthSession, User
from app.models.organization import (
    AuditLog,
    Organization,
    OrganizationInvitation,
    OrganizationMember,
    OrganizationRole,
    OrganizationSettings,
    Workspace,
)
from app.schemas.organization import (
    AcceptInvitationResponse,
    AuditLogListResponse,
    AuditLogPublic,
    CreateOrganizationRequest,
    CreateWorkspaceRequest,
    InvitationListResponse,
    InvitationPublic,
    InviteMemberRequest,
    MemberListResponse,
    MemberPublic,
    OrganizationDetailResponse,
    OrganizationListResponse,
    OrganizationPublic,
    OrganizationSettingsPublic,
    OrganizationSettingsUpdateRequest,
    OrganizationSummary,
    SwitchOrganizationResponse,
    UpdateMemberRoleRequest,
    UpdateOrganizationRequest,
    WorkspacePublic,
)
from app.services.auth_service import AuthServiceError


def _slugify(raw: str, suffix: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", raw.strip().lower()).strip("-")
    if len(base) < 3:
        base = f"org-{base or 'workspace'}"
    return f"{base[:60]}-{suffix}"


def record_audit_log(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    ip_address: str | None = None,
    user_agent: str | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    entry = AuditLog(
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        ip_address=ip_address,
        user_agent=user_agent[:512] if user_agent else None,
        details=details or {},
    )
    db.add(entry)
    return entry


def ensure_user_default_organization(
    db: Session,
    *,
    user: User,
    session: AuthSession | None = None,
) -> tuple[Organization, OrganizationMember]:
    """Ensure the authenticated user belongs to at least one organization."""
    if session and session.active_organization_id is not None:
        existing_member = db.scalar(
            select(OrganizationMember)
            .options(selectinload(OrganizationMember.organization))
            .where(
                OrganizationMember.organization_id == session.active_organization_id,
                OrganizationMember.user_id == user.id,
            )
        )
        if existing_member is not None and existing_member.organization.status == "ACTIVE":
            return existing_member.organization, existing_member

    fallback_member = db.scalar(
        select(OrganizationMember)
        .options(selectinload(OrganizationMember.organization))
        .where(OrganizationMember.user_id == user.id)
        .order_by(OrganizationMember.joined_at.asc())
    )
    if fallback_member is not None:
        if session and session.active_organization_id != fallback_member.organization_id:
            session.active_organization_id = fallback_member.organization_id
            db.commit()
        return fallback_member.organization, fallback_member

    # Serialize concurrent first-time provisioning per user without locking read/sync requests.
    db.execute(select(User.id).where(User.id == user.id).with_for_update())
    fallback_member = db.scalar(
        select(OrganizationMember)
        .options(selectinload(OrganizationMember.organization))
        .where(OrganizationMember.user_id == user.id)
        .order_by(OrganizationMember.joined_at.asc())
    )
    if fallback_member is not None:
        if session and session.active_organization_id != fallback_member.organization_id:
            session.active_organization_id = fallback_member.organization_id
        db.commit()
        return fallback_member.organization, fallback_member

    short_id = uuid.uuid4().hex[:8]
    org = Organization(
        name="Primary Organization",
        slug=_slugify(f"{user.username}", short_id),
        owner_user_id=user.id,
        status="ACTIVE",
    )
    db.add(org)
    db.flush()
    set_rls_organization_context(db, org.id)

    member = OrganizationMember(
        organization_id=org.id,
        user_id=user.id,
        role=OrganizationRole.OWNER.value,
    )
    workspace = Workspace(
        organization_id=org.id,
        name="Primary Organization Workspace",
        slug="primary-workspace",
        environment="production",
        is_default=True,
    )
    org_settings = OrganizationSettings(
        organization_id=org.id,
        default_aws_region="us-east-1",
    )
    db.add_all([member, workspace, org_settings])
    record_audit_log(
        db,
        organization_id=org.id,
        actor_user_id=user.id,
        action="org.auto_provisioned",
        resource_type="organization",
        resource_id=str(org.id),
        details={"slug": org.slug},
    )
    if session is not None:
        session.active_organization_id = org.id
    db.commit()
    db.refresh(org)
    db.refresh(member)
    return org, member


def list_user_organizations(
    db: Session,
    *,
    user: User,
    session: AuthSession,
) -> OrganizationListResponse:
    ensure_user_default_organization(db, user=user, session=session)
    memberships = list(
        db.scalars(
            select(OrganizationMember)
            .options(
                selectinload(OrganizationMember.organization).selectinload(
                    Organization.workspaces
                )
            )
            .where(OrganizationMember.user_id == user.id)
            .order_by(OrganizationMember.joined_at.asc())
        )
    )
    summaries: list[OrganizationSummary] = []
    for m in memberships:
        org = m.organization
        summaries.append(
            OrganizationSummary(
                organization=OrganizationPublic.model_validate(org),
                role=m.role,
                permissions=get_role_permissions(m.role),
                is_active=(session.active_organization_id == org.id),
                workspaces=[
                    WorkspacePublic.model_validate(w)
                    for w in sorted(org.workspaces, key=lambda item: (not item.is_default, item.created_at))
                ],
            )
        )
    return OrganizationListResponse(
        active_organization_id=session.active_organization_id,
        organizations=summaries,
    )


def create_organization(
    db: Session,
    *,
    user: User,
    session: AuthSession,
    payload: CreateOrganizationRequest,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> OrganizationDetailResponse:
    slug = payload.slug or _slugify(payload.name, uuid.uuid4().hex[:6])
    existing = db.scalar(select(Organization.id).where(Organization.slug == slug))
    if existing is not None:
        raise AuthServiceError(
            409,
            "ORGANIZATION_SLUG_EXISTS",
            "An organization with this slug already exists.",
            field="slug",
        )

    org = Organization(
        name=payload.name.strip(),
        slug=slug,
        owner_user_id=user.id,
        status="ACTIVE",
    )
    db.add(org)
    db.flush()

    member = OrganizationMember(
        organization_id=org.id,
        user_id=user.id,
        role=OrganizationRole.OWNER.value,
    )
    workspace = Workspace(
        organization_id=org.id,
        name=payload.default_workspace_name.strip(),
        slug=_slugify(payload.default_workspace_name, "main"),
        environment="production",
        is_default=True,
    )
    settings_row = OrganizationSettings(
        organization_id=org.id,
        default_aws_region=payload.default_aws_region,
    )
    db.add_all([member, workspace, settings_row])
    session.active_organization_id = org.id
    record_audit_log(
        db,
        organization_id=org.id,
        actor_user_id=user.id,
        action="org.created",
        resource_type="organization",
        resource_id=str(org.id),
        ip_address=ip_address,
        user_agent=user_agent,
        details={"name": org.name, "slug": org.slug},
    )
    db.commit()
    return get_organization_detail(db, organization_id=org.id, role=member.role)


def get_organization_detail(
    db: Session,
    *,
    organization_id: uuid.UUID,
    role: str,
) -> OrganizationDetailResponse:
    org = db.scalar(
        select(Organization)
        .options(
            selectinload(Organization.workspaces),
            selectinload(Organization.settings),
        )
        .where(Organization.id == organization_id)
    )
    if org is None:
        raise AuthServiceError(404, "ORGANIZATION_NOT_FOUND", "Organization not found.")
    return OrganizationDetailResponse(
        organization=OrganizationPublic.model_validate(org),
        role=role,
        permissions=get_role_permissions(role),
        workspaces=[
            WorkspacePublic.model_validate(w)
            for w in sorted(org.workspaces, key=lambda item: (not item.is_default, item.created_at))
        ],
        settings=(
            OrganizationSettingsPublic.model_validate(org.settings)
            if org.settings is not None
            else None
        ),
    )


def switch_active_organization(
    db: Session,
    *,
    user: User,
    session: AuthSession,
    organization_id: uuid.UUID,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> SwitchOrganizationResponse:
    member = db.scalar(
        select(OrganizationMember)
        .options(selectinload(OrganizationMember.organization))
        .where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == user.id,
        )
    )
    if member is None:
        raise AuthServiceError(
            403,
            "TENANT_ACCESS_DENIED",
            "You do not belong to the requested organization.",
        )
    if member.organization.status != "ACTIVE":
        raise AuthServiceError(
            403,
            "ORGANIZATION_SUSPENDED",
            "This organization is suspended.",
        )

    session.active_organization_id = member.organization_id
    record_audit_log(
        db,
        organization_id=member.organization_id,
        actor_user_id=user.id,
        action="org.switched",
        resource_type="organization",
        resource_id=str(member.organization_id),
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.commit()
    return SwitchOrganizationResponse(
        switched=True,
        active_organization_id=member.organization_id,
        organization=OrganizationPublic.model_validate(member.organization),
        role=member.role,
        permissions=get_role_permissions(member.role),
    )


def update_organization(
    db: Session,
    *,
    organization: Organization,
    role: str,
    actor_user_id: uuid.UUID,
    payload: UpdateOrganizationRequest,
    ip_address: str | None = None,
) -> OrganizationDetailResponse:
    if payload.name is not None:
        organization.name = payload.name.strip()
        record_audit_log(
            db,
            organization_id=organization.id,
            actor_user_id=actor_user_id,
            action="org.updated",
            resource_type="organization",
            resource_id=str(organization.id),
            ip_address=ip_address,
            details={"name": organization.name},
        )
        db.commit()
    return get_organization_detail(db, organization_id=organization.id, role=role)


def create_workspace(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    payload: CreateWorkspaceRequest,
    ip_address: str | None = None,
) -> WorkspacePublic:
    slug = (
        payload.slug.strip().lower()
        if payload.slug
        else _slugify(payload.name, uuid.uuid4().hex[:5])
    )
    dup = db.scalar(
        select(Workspace.id).where(
            Workspace.organization_id == organization_id,
            Workspace.slug == slug,
        )
    )
    if dup is not None:
        raise AuthServiceError(
            409,
            "WORKSPACE_SLUG_EXISTS",
            "Workspace slug already exists inside this organization.",
            field="slug",
        )
    ws = Workspace(
        organization_id=organization_id,
        name=payload.name.strip(),
        slug=slug,
        environment=payload.environment,
        is_default=False,
    )
    db.add(ws)
    db.flush()
    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="workspace.created",
        resource_type="workspace",
        resource_id=str(ws.id),
        ip_address=ip_address,
        details={"name": ws.name, "environment": ws.environment},
    )
    db.commit()
    db.refresh(ws)
    return WorkspacePublic.model_validate(ws)


def update_organization_settings(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    payload: OrganizationSettingsUpdateRequest,
    ip_address: str | None = None,
) -> OrganizationSettingsPublic:
    settings_row = db.scalar(
        select(OrganizationSettings).where(
            OrganizationSettings.organization_id == organization_id
        )
    )
    if settings_row is None:
        settings_row = OrganizationSettings(organization_id=organization_id)
        db.add(settings_row)
        db.flush()

    changed: dict[str, Any] = {}
    if payload.default_aws_region is not None:
        settings_row.default_aws_region = payload.default_aws_region.strip()
        changed["default_aws_region"] = settings_row.default_aws_region
    if payload.require_mfa_for_admins is not None:
        settings_row.require_mfa_for_admins = payload.require_mfa_for_admins
        changed["require_mfa_for_admins"] = settings_row.require_mfa_for_admins
    if payload.allowed_ip_cidrs is not None:
        settings_row.allowed_ip_cidrs = payload.allowed_ip_cidrs
        changed["allowed_ip_cidrs_count"] = len(payload.allowed_ip_cidrs)
    if payload.cost_budget_monthly_usd is not None:
        settings_row.cost_budget_monthly_usd = payload.cost_budget_monthly_usd
        changed["cost_budget_monthly_usd"] = payload.cost_budget_monthly_usd
    if payload.retention_days is not None:
        settings_row.retention_days = payload.retention_days
        changed["retention_days"] = payload.retention_days

    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="settings.updated",
        resource_type="organization_settings",
        resource_id=str(settings_row.id),
        ip_address=ip_address,
        details=changed,
    )
    db.commit()
    db.refresh(settings_row)
    return OrganizationSettingsPublic.model_validate(settings_row)


def list_members(db: Session, *, organization_id: uuid.UUID) -> MemberListResponse:
    rows = db.execute(
        select(OrganizationMember, User)
        .join(User, User.id == OrganizationMember.user_id)
        .where(OrganizationMember.organization_id == organization_id)
        .order_by(OrganizationMember.joined_at.asc())
    ).all()
    return MemberListResponse(
        organization_id=organization_id,
        members=[
            MemberPublic(
                id=m.id,
                organization_id=m.organization_id,
                user_id=u.id,
                username=u.username,
                email=u.email,
                role=m.role,
                user_status=u.status,
                joined_at=m.joined_at,
            )
            for m, u in rows
        ],
    )


def invite_member(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor: OrganizationMember,
    payload: InviteMemberRequest,
    settings: Settings,
    ip_address: str | None = None,
) -> InvitationPublic:
    if payload.role == OrganizationRole.ADMIN.value and actor.role != OrganizationRole.OWNER.value:
        raise AuthServiceError(
            403,
            "INSUFFICIENT_ROLE_PERMISSIONS",
            "Only an organization OWNER can invite ADMIN members.",
        )

    existing_member_user = db.scalar(
        select(OrganizationMember.id)
        .join(User, User.id == OrganizationMember.user_id)
        .where(
            OrganizationMember.organization_id == organization_id,
            User.email == payload.email,
        )
    )
    if existing_member_user is not None:
        raise AuthServiceError(
            409,
            "ALREADY_ORGANIZATION_MEMBER",
            "This email address already belongs to an active organization member.",
        )

    now = utc_now()
    raw_token = generate_opaque_token(24)
    invitation = OrganizationInvitation(
        organization_id=organization_id,
        email=payload.email,
        role=payload.role,
        token_hash=hash_secret_token(raw_token, settings),
        invited_by_user_id=actor.user_id,
        status="PENDING",
        expires_at=now + timedelta(days=7),
    )
    db.add(invitation)
    db.flush()

    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor.user_id,
        action="member.invited",
        resource_type="organization_invitation",
        resource_id=str(invitation.id),
        ip_address=ip_address,
        details={"email": payload.email, "role": payload.role},
    )
    db.commit()
    db.refresh(invitation)

    preview_token = (
        raw_token
        if settings.auth_dev_mode and settings.app_env in {"development", "test"}
        else None
    )
    return InvitationPublic(
        id=invitation.id,
        organization_id=invitation.organization_id,
        email=invitation.email,
        role=invitation.role,
        status=invitation.status,
        expires_at=invitation.expires_at,
        accepted_at=invitation.accepted_at,
        created_at=invitation.created_at,
        development_preview_token=preview_token,
    )


def list_invitations(
    db: Session,
    *,
    organization_id: uuid.UUID,
) -> InvitationListResponse:
    rows = list(
        db.scalars(
            select(OrganizationInvitation)
            .where(OrganizationInvitation.organization_id == organization_id)
            .order_by(OrganizationInvitation.created_at.desc())
        )
    )
    return InvitationListResponse(
        organization_id=organization_id,
        invitations=[
            InvitationPublic(
                id=row.id,
                organization_id=row.organization_id,
                email=row.email,
                role=row.role,
                status=row.status,
                expires_at=row.expires_at,
                accepted_at=row.accepted_at,
                created_at=row.created_at,
                development_preview_token=None,
            )
            for row in rows
        ],
    )


def accept_invitation(
    db: Session,
    *,
    user: User,
    session: AuthSession,
    raw_token: str,
    settings: Settings,
    ip_address: str | None = None,
) -> AcceptInvitationResponse:
    now = utc_now()
    digest = hash_secret_token(raw_token.strip(), settings)
    invitation = db.scalar(
        select(OrganizationInvitation)
        .options(selectinload(OrganizationInvitation.organization))
        .where(OrganizationInvitation.token_hash == digest)
    )
    if invitation is None or invitation.status != "PENDING":
        raise AuthServiceError(
            400,
            "INVALID_INVITATION",
            "Organization invitation token is invalid or no longer active.",
        )
    if invitation.expires_at <= now:
        invitation.status = "EXPIRED"
        db.commit()
        raise AuthServiceError(
            400,
            "INVITATION_EXPIRED",
            "This organization invitation has expired.",
        )
    if normalize_email(user.email) != normalize_email(invitation.email):
        raise AuthServiceError(
            403,
            "INVITATION_EMAIL_MISMATCH",
            "Signed-in user email does not match the invitation recipient.",
        )

    existing = db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == invitation.organization_id,
            OrganizationMember.user_id == user.id,
        )
    )
    if existing is None:
        member = OrganizationMember(
            organization_id=invitation.organization_id,
            user_id=user.id,
            role=invitation.role,
            invited_by_user_id=invitation.invited_by_user_id,
        )
        db.add(member)
    else:
        member = existing

    invitation.status = "ACCEPTED"
    invitation.accepted_at = now
    session.active_organization_id = invitation.organization_id
    record_audit_log(
        db,
        organization_id=invitation.organization_id,
        actor_user_id=user.id,
        action="member.joined",
        resource_type="organization_member",
        resource_id=str(user.id),
        ip_address=ip_address,
        details={"role": member.role},
    )
    db.commit()

    return AcceptInvitationResponse(
        accepted=True,
        organization=OrganizationPublic.model_validate(invitation.organization),
        role=member.role,
        message=f"Joined {invitation.organization.name} as {member.role}.",
    )


def update_member_role(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor: OrganizationMember,
    target_user_id: uuid.UUID,
    payload: UpdateMemberRoleRequest,
    ip_address: str | None = None,
) -> MemberPublic:
    target = db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == target_user_id,
        )
    )
    if target is None:
        raise AuthServiceError(404, "MEMBER_NOT_FOUND", "Organization member not found.")

    if target.role == OrganizationRole.OWNER.value and actor.role != OrganizationRole.OWNER.value:
        raise AuthServiceError(
            403,
            "INSUFFICIENT_ROLE_PERMISSIONS",
            "Only an organization OWNER can modify an owner's role.",
        )
    if (
        payload.role in {OrganizationRole.OWNER, OrganizationRole.ADMIN}
        and actor.role != OrganizationRole.OWNER.value
    ):
        raise AuthServiceError(
            403,
            "INSUFFICIENT_ROLE_PERMISSIONS",
            "Only an organization OWNER can grant OWNER or ADMIN roles.",
        )

    if target.role == OrganizationRole.OWNER.value and payload.role != OrganizationRole.OWNER:
        owner_count = int(
            db.scalar(
                select(func.count(OrganizationMember.id)).where(
                    OrganizationMember.organization_id == organization_id,
                    OrganizationMember.role == OrganizationRole.OWNER.value,
                )
            )
            or 0
        )
        if owner_count <= 1:
            raise AuthServiceError(
                400,
                "LAST_OWNER_PROTECTED",
                "Transfer organization ownership before demoting the sole OWNER.",
            )

    old_role = target.role
    target.role = payload.role.value
    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor.user_id,
        action="member.role_changed",
        resource_type="organization_member",
        resource_id=str(target_user_id),
        ip_address=ip_address,
        details={"from_role": old_role, "to_role": target.role},
    )
    db.commit()
    target_user = db.scalar(select(User).where(User.id == target_user_id))
    assert target_user is not None
    return MemberPublic(
        id=target.id,
        organization_id=target.organization_id,
        user_id=target_user.id,
        username=target_user.username,
        email=target_user.email,
        role=target.role,
        user_status=target_user.status,
        joined_at=target.joined_at,
    )


def remove_member(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor: OrganizationMember,
    target_user_id: uuid.UUID,
    ip_address: str | None = None,
) -> None:
    target = db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == target_user_id,
        )
    )
    if target is None:
        raise AuthServiceError(404, "MEMBER_NOT_FOUND", "Organization member not found.")

    is_self = actor.user_id == target_user_id
    if not is_self and not has_minimum_role(actor.role, OrganizationRole.ADMIN):
        raise AuthServiceError(
            403,
            "INSUFFICIENT_ROLE_PERMISSIONS",
            "Administrator privileges required to remove members.",
        )
    if target.role == OrganizationRole.OWNER.value:
        raise AuthServiceError(
            400,
            "OWNER_REMOVAL_FORBIDDEN",
            "Transfer organization ownership before removing the organization owner.",
        )
    if target.role == OrganizationRole.ADMIN.value and actor.role != OrganizationRole.OWNER.value and not is_self:
        raise AuthServiceError(
            403,
            "INSUFFICIENT_ROLE_PERMISSIONS",
            "Only an organization OWNER can remove an ADMIN member.",
        )

    db.delete(target)
    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor.user_id,
        action="member.removed",
        resource_type="organization_member",
        resource_id=str(target_user_id),
        ip_address=ip_address,
        details={"self_removed": is_self},
    )
    db.commit()


def transfer_ownership(
    db: Session,
    *,
    organization: Organization,
    actor: OrganizationMember,
    target_user_id: uuid.UUID,
    ip_address: str | None = None,
) -> OrganizationDetailResponse:
    if actor.role != OrganizationRole.OWNER.value:
        raise AuthServiceError(
            403,
            "OWNER_REQUIRED",
            "Only the current organization OWNER can transfer ownership.",
        )
    if target_user_id == actor.user_id:
        raise AuthServiceError(
            400,
            "INVALID_OWNERSHIP_TRANSFER",
            "Select another organization member as the new owner.",
        )

    target_member = db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization.id,
            OrganizationMember.user_id == target_user_id,
        )
    )
    if target_member is None:
        raise AuthServiceError(
            404,
            "MEMBER_NOT_FOUND",
            "Target user must already be an active organization member.",
        )

    actor.role = OrganizationRole.ADMIN.value
    target_member.role = OrganizationRole.OWNER.value
    organization.owner_user_id = target_user_id
    record_audit_log(
        db,
        organization_id=organization.id,
        actor_user_id=actor.user_id,
        action="ownership.transferred",
        resource_type="organization",
        resource_id=str(organization.id),
        ip_address=ip_address,
        details={"new_owner_user_id": str(target_user_id)},
    )
    db.commit()
    return get_organization_detail(db, organization_id=organization.id, role=actor.role)


def list_audit_logs(
    db: Session,
    *,
    organization_id: uuid.UUID,
    action: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> AuditLogListResponse:
    filters = [AuditLog.organization_id == organization_id]
    if action:
        filters.append(AuditLog.action == action.strip())

    total = int(db.scalar(select(func.count(AuditLog.id)).where(*filters)) or 0)
    rows = list(
        db.scalars(
            select(AuditLog)
            .where(*filters)
            .order_by(AuditLog.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    )
    return AuditLogListResponse(
        organization_id=organization_id,
        total=total,
        items=[AuditLogPublic.model_validate(r) for r in rows],
    )
