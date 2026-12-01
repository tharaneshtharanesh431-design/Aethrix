from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.orm import Session

from app.api.deps import (
    AuthContext,
    TenantContext,
    extract_client_ip,
    get_current_auth_context,
    get_current_tenant_context,
    require_csrf_if_cookie_auth,
    require_tenant_role,
)
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.organization import OrganizationRole
from app.schemas.organization import (
    AcceptInvitationRequest,
    AcceptInvitationResponse,
    AuditLogListResponse,
    CreateOrganizationRequest,
    CreateWorkspaceRequest,
    InvitationListResponse,
    InvitationPublic,
    InviteMemberRequest,
    MemberListResponse,
    MemberPublic,
    OrganizationDetailResponse,
    OrganizationListResponse,
    OrganizationSettingsPublic,
    OrganizationSettingsUpdateRequest,
    SwitchOrganizationRequest,
    SwitchOrganizationResponse,
    TransferOwnershipRequest,
    UpdateMemberRoleRequest,
    UpdateOrganizationRequest,
    WorkspacePublic,
)
from app.services.org_service import (
    accept_invitation,
    create_organization,
    create_workspace,
    get_organization_detail,
    invite_member,
    list_audit_logs,
    list_invitations,
    list_members,
    list_user_organizations,
    remove_member,
    switch_active_organization,
    transfer_ownership,
    update_member_role,
    update_organization,
    update_organization_settings,
)

router = APIRouter(prefix="/api/v1/organizations", tags=["Organizations"])


@router.get("", response_model=OrganizationListResponse)
def list_my_organizations(
    ctx: AuthContext = Depends(get_current_auth_context),
    db: Session = Depends(get_db),
) -> OrganizationListResponse:
    return list_user_organizations(db, user=ctx.user, session=ctx.session)


@router.post("", response_model=OrganizationDetailResponse, status_code=status.HTTP_201_CREATED)
def create_new_organization(
    payload: CreateOrganizationRequest,
    request: Request,
    ctx: AuthContext = Depends(require_csrf_if_cookie_auth),
    db: Session = Depends(get_db),
) -> OrganizationDetailResponse:
    return create_organization(
        db,
        user=ctx.user,
        session=ctx.session,
        payload=payload,
        ip_address=extract_client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )


@router.get("/current", response_model=OrganizationDetailResponse)
def get_current_organization(
    tenant: TenantContext = Depends(get_current_tenant_context),
    db: Session = Depends(get_db),
) -> OrganizationDetailResponse:
    return get_organization_detail(
        db,
        organization_id=tenant.organization.id,
        role=tenant.role,
    )


@router.post("/switch", response_model=SwitchOrganizationResponse)
def switch_organization(
    payload: SwitchOrganizationRequest,
    request: Request,
    ctx: AuthContext = Depends(require_csrf_if_cookie_auth),
    db: Session = Depends(get_db),
) -> SwitchOrganizationResponse:
    return switch_active_organization(
        db,
        user=ctx.user,
        session=ctx.session,
        organization_id=payload.organization_id,
        ip_address=extract_client_ip(request),
        user_agent=request.headers.get("user-agent"),
    )


@router.post("/invitations/accept", response_model=AcceptInvitationResponse)
def accept_org_invitation(
    payload: AcceptInvitationRequest,
    request: Request,
    ctx: AuthContext = Depends(require_csrf_if_cookie_auth),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AcceptInvitationResponse:
    return accept_invitation(
        db,
        user=ctx.user,
        session=ctx.session,
        raw_token=payload.token,
        settings=settings,
        ip_address=extract_client_ip(request),
    )


@router.get("/{organization_id}", response_model=OrganizationDetailResponse)
def get_org_by_id(
    organization_id: uuid.UUID,
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> OrganizationDetailResponse:
    return get_organization_detail(
        db,
        organization_id=organization_id,
        role=tenant.role,
    )


@router.patch("/{organization_id}", response_model=OrganizationDetailResponse)
def patch_org_by_id(
    organization_id: uuid.UUID,
    payload: UpdateOrganizationRequest,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ADMIN, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> OrganizationDetailResponse:
    assert tenant.organization.id == organization_id
    return update_organization(
        db,
        organization=tenant.organization,
        role=tenant.role,
        actor_user_id=tenant.user.id,
        payload=payload,
        ip_address=extract_client_ip(request),
    )


@router.get("/{organization_id}/settings", response_model=OrganizationSettingsPublic)
def get_org_settings(
    organization_id: uuid.UUID,
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> OrganizationSettingsPublic:
    detail = get_organization_detail(db, organization_id=organization_id, role=tenant.role)
    assert detail.settings is not None
    return detail.settings


@router.patch("/{organization_id}/settings", response_model=OrganizationSettingsPublic)
def patch_org_settings(
    organization_id: uuid.UUID,
    payload: OrganizationSettingsUpdateRequest,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ADMIN, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> OrganizationSettingsPublic:
    return update_organization_settings(
        db,
        organization_id=organization_id,
        actor_user_id=tenant.user.id,
        payload=payload,
        ip_address=extract_client_ip(request),
    )


@router.get("/{organization_id}/workspaces", response_model=list[WorkspacePublic])
def list_org_workspaces(
    organization_id: uuid.UUID,
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[WorkspacePublic]:
    return get_organization_detail(db, organization_id=organization_id, role=tenant.role).workspaces


@router.post(
    "/{organization_id}/workspaces",
    response_model=WorkspacePublic,
    status_code=status.HTTP_201_CREATED,
)
def create_org_workspace(
    organization_id: uuid.UUID,
    payload: CreateWorkspaceRequest,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> WorkspacePublic:
    return create_workspace(
        db,
        organization_id=organization_id,
        actor_user_id=tenant.user.id,
        payload=payload,
        ip_address=extract_client_ip(request),
    )


@router.post("/{organization_id}/transfer-ownership", response_model=OrganizationDetailResponse)
def transfer_org_ownership(
    organization_id: uuid.UUID,
    payload: TransferOwnershipRequest,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.OWNER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> OrganizationDetailResponse:
    assert tenant.organization.id == organization_id
    return transfer_ownership(
        db,
        organization=tenant.organization,
        actor=tenant.membership,
        target_user_id=payload.target_user_id,
        ip_address=extract_client_ip(request),
    )


@router.get("/{organization_id}/members", response_model=MemberListResponse)
def list_org_members(
    organization_id: uuid.UUID,
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> MemberListResponse:
    assert tenant.organization.id == organization_id
    return list_members(db, organization_id=organization_id)


@router.get("/{organization_id}/invitations", response_model=InvitationListResponse)
def list_org_invitations(
    organization_id: uuid.UUID,
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.ADMIN)),
    db: Session = Depends(get_db),
) -> InvitationListResponse:
    assert tenant.organization.id == organization_id
    return list_invitations(db, organization_id=organization_id)


@router.post(
    "/{organization_id}/members/invite",
    response_model=InvitationPublic,
    status_code=status.HTTP_201_CREATED,
)
def invite_org_member(
    organization_id: uuid.UUID,
    payload: InviteMemberRequest,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ADMIN, require_csrf=True)
    ),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> InvitationPublic:
    return invite_member(
        db,
        organization_id=organization_id,
        actor=tenant.membership,
        payload=payload,
        settings=settings,
        ip_address=extract_client_ip(request),
    )


@router.patch("/{organization_id}/members/{member_user_id}", response_model=MemberPublic)
def patch_org_member_role(
    organization_id: uuid.UUID,
    member_user_id: uuid.UUID,
    payload: UpdateMemberRoleRequest,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ADMIN, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> MemberPublic:
    return update_member_role(
        db,
        organization_id=organization_id,
        actor=tenant.membership,
        target_user_id=member_user_id,
        payload=payload,
        ip_address=extract_client_ip(request),
    )


@router.delete(
    "/{organization_id}/members/{member_user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_org_member(
    organization_id: uuid.UUID,
    member_user_id: uuid.UUID,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.VIEWER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> None:
    remove_member(
        db,
        organization_id=organization_id,
        actor=tenant.membership,
        target_user_id=member_user_id,
        ip_address=extract_client_ip(request),
    )


@router.get("/{organization_id}/audit-logs", response_model=AuditLogListResponse)
def list_org_audit_logs(
    organization_id: uuid.UUID,
    action: str | None = Query(default=None, max_length=96),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> AuditLogListResponse:
    assert tenant.organization.id == organization_id
    return list_audit_logs(
        db,
        organization_id=organization_id,
        action=action,
        limit=limit,
        offset=offset,
    )
