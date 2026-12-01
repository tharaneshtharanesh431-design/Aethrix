from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from app.api.deps import (
    TenantContext,
    extract_client_ip,
    require_tenant_role,
)
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.organization import OrganizationRole
from app.schemas.aws import (
    AwsChallengeCreateRequest,
    AwsConnectionCreateRequest,
    AwsConnectionListResponse,
    AwsConnectionPublic,
    AwsConnectionReconnectRequest,
    AwsExternalIdRotateResponse,
    AwsOnboardingChallengeResponse,
)
from app.services.aws_connection_service import (
    create_and_verify_aws_connection,
    create_onboarding_challenge,
    disconnect_aws_connection,
    get_aws_connection_or_404,
    list_aws_connections,
    reconnect_aws_connection,
    rotate_aws_external_id,
    verify_aws_connection_health,
)

router = APIRouter(prefix="/api/v1/integrations/aws", tags=["AWS Integrations"])


@router.post(
    "/challenges",
    response_model=AwsOnboardingChallengeResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_aws_challenge(
    payload: AwsChallengeCreateRequest,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AwsOnboardingChallengeResponse:
    return create_onboarding_challenge(
        db,
        organization_id=tenant.organization.id,
        actor_user_id=tenant.user.id,
        payload=payload,
        settings=settings,
        ip_address=extract_client_ip(request),
    )


@router.get("/connections", response_model=AwsConnectionListResponse)
def list_connections(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> AwsConnectionListResponse:
    return list_aws_connections(db, organization_id=tenant.organization.id)


@router.post(
    "/connections",
    response_model=AwsConnectionPublic,
    status_code=status.HTTP_201_CREATED,
)
def connect_aws_account(
    payload: AwsConnectionCreateRequest,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AwsConnectionPublic:
    return create_and_verify_aws_connection(
        db,
        organization_id=tenant.organization.id,
        actor_user_id=tenant.user.id,
        payload=payload,
        settings=settings,
        ip_address=extract_client_ip(request),
    )


@router.get("/connections/{connection_id}", response_model=AwsConnectionPublic)
def get_connection(
    connection_id: uuid.UUID,
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> AwsConnectionPublic:
    conn = get_aws_connection_or_404(
        db,
        organization_id=tenant.organization.id,
        connection_id=connection_id,
    )
    return AwsConnectionPublic.model_validate(conn)


@router.post("/connections/{connection_id}/verify", response_model=AwsConnectionPublic)
def verify_connection(
    connection_id: uuid.UUID,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AwsConnectionPublic:
    return verify_aws_connection_health(
        db,
        organization_id=tenant.organization.id,
        connection_id=connection_id,
        actor_user_id=tenant.user.id,
        settings=settings,
        ip_address=extract_client_ip(request),
    )


@router.post(
    "/connections/{connection_id}/rotate-external-id",
    response_model=AwsExternalIdRotateResponse,
)
def rotate_connection_external_id(
    connection_id: uuid.UUID,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ADMIN, require_csrf=True)
    ),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AwsExternalIdRotateResponse:
    return rotate_aws_external_id(
        db,
        organization_id=tenant.organization.id,
        connection_id=connection_id,
        actor_user_id=tenant.user.id,
        settings=settings,
        ip_address=extract_client_ip(request),
    )


@router.post(
    "/connections/{connection_id}/reconnect",
    response_model=AwsConnectionPublic,
)
def reconnect_connection(
    connection_id: uuid.UUID,
    payload: AwsConnectionReconnectRequest,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> AwsConnectionPublic:
    return reconnect_aws_connection(
        db,
        organization_id=tenant.organization.id,
        connection_id=connection_id,
        actor_user_id=tenant.user.id,
        payload=payload,
        settings=settings,
        ip_address=extract_client_ip(request),
    )


@router.post(
    "/connections/{connection_id}/disconnect",
    response_model=AwsConnectionPublic,
)
def disconnect_connection(
    connection_id: uuid.UUID,
    request: Request,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ADMIN, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> AwsConnectionPublic:
    return disconnect_aws_connection(
        db,
        organization_id=tenant.organization.id,
        connection_id=connection_id,
        actor_user_id=tenant.user.id,
        ip_address=extract_client_ip(request),
    )
