from __future__ import annotations

import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import TenantContext, require_tenant_role
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.aws import AwsConnection, AwsConnectionStatus
from app.models.organization import OrganizationRole
from app.schemas.security_domain import (
    BlastRadiusEntry,
    SecurityFindingPublic,
    SecurityFindingStatusUpdate,
    SecurityOverviewResponse,
    SecuritySyncRequest,
)
from app.services.auth_service import AuthServiceError
from app.services.security_service import (
    get_security_overview,
    list_blast_radius,
    list_security_findings,
    run_security_sync_in_background,
    update_security_finding_status,
)

router = APIRouter(prefix="/api/v1/security", tags=["Cloud Security Intelligence"])


@router.get("/overview", response_model=SecurityOverviewResponse)
def security_overview(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> SecurityOverviewResponse:
    return get_security_overview(db, organization_id=tenant.organization.id)


@router.get("/findings", response_model=list[SecurityFindingPublic])
def list_findings(
    severity: str | None = Query(default=None),
    category: str | None = Query(default=None),
    finding_status: str | None = Query(default=None, alias="status"),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[SecurityFindingPublic]:
    return list_security_findings(
        db,
        organization_id=tenant.organization.id,
        severity=severity,
        category=category,
        status=finding_status,
        limit=limit,
        offset=offset,
    )


@router.get("/blast-radius", response_model=list[BlastRadiusEntry])
def security_blast_radius(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[BlastRadiusEntry]:
    return list_blast_radius(db, organization_id=tenant.organization.id)


@router.patch("/findings/{finding_id}", response_model=SecurityFindingPublic)
def patch_finding_status(
    finding_id: uuid.UUID,
    payload: SecurityFindingStatusUpdate,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> SecurityFindingPublic:
    return update_security_finding_status(
        db,
        organization_id=tenant.organization.id,
        finding_id=finding_id,
        new_status=payload.status,
    )


@router.post("/sync", status_code=status.HTTP_202_ACCEPTED)
def sync_security(
    background_tasks: BackgroundTasks,
    payload: SecuritySyncRequest | None = None,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    conn_query = select(AwsConnection.id).where(
        AwsConnection.organization_id == tenant.organization.id,
        AwsConnection.status == AwsConnectionStatus.CONNECTED.value,
    )
    if payload and payload.aws_connection_id is not None:
        conn_query = conn_query.where(AwsConnection.id == payload.aws_connection_id)
    if not db.scalars(conn_query).first():
        raise AuthServiceError(
            400,
            "NO_CONNECTED_AWS_ACCOUNT",
            "Connect an AWS account before running Cloud Security checks.",
        )

    conn_id = payload.aws_connection_id if payload else None
    background_tasks.add_task(
        run_security_sync_in_background,
        tenant.organization.id,
        tenant.user.id,
        conn_id,
        settings,
    )
    return {"queued": True, "message": "Queued Cloud Security evaluation & Security Hub sync."}
