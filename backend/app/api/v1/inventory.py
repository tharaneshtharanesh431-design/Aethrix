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
from app.schemas.inventory import (
    DiscoveryRunPublic,
    DiscoverySyncRequest,
    DiscoverySyncResponse,
    InventorySummaryResponse,
    ResourceDetailResponse,
    ResourceListResponse,
)
from app.services.auth_service import AuthServiceError
from app.services.inventory_service import (
    create_discovery_run_record,
    get_inventory_summary,
    get_resource_detail,
    list_discovery_runs,
    list_resources,
    run_discovery_in_background,
)

router = APIRouter(prefix="/api/v1/inventory", tags=["Resource Inventory"])


@router.get("/summary", response_model=InventorySummaryResponse)
def inventory_summary(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> InventorySummaryResponse:
    return get_inventory_summary(db, organization_id=tenant.organization.id)


@router.get("/resources", response_model=ResourceListResponse)
def list_inventory_resources(
    aws_connection_id: uuid.UUID | None = Query(default=None),
    region: str | None = Query(default=None, max_length=32),
    resource_type: str | None = Query(default=None, max_length=64),
    resource_status: str | None = Query(default=None, alias="status", max_length=32),
    search: str | None = Query(default=None, max_length=128),
    tag_key: str | None = Query(default=None, max_length=128),
    tag_value: str | None = Query(default=None, max_length=256),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> ResourceListResponse:
    return list_resources(
        db,
        organization_id=tenant.organization.id,
        aws_connection_id=aws_connection_id,
        region=region,
        resource_type=resource_type,
        status=resource_status,
        search=search,
        tag_key=tag_key,
        tag_value=tag_value,
        limit=limit,
        offset=offset,
    )


@router.get("/resources/{resource_uuid}", response_model=ResourceDetailResponse)
def get_inventory_resource(
    resource_uuid: uuid.UUID,
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> ResourceDetailResponse:
    return get_resource_detail(
        db,
        organization_id=tenant.organization.id,
        resource_uuid=resource_uuid,
    )


@router.get("/runs", response_model=list[DiscoveryRunPublic])
def get_discovery_runs(
    limit: int = Query(default=25, ge=1, le=100),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[DiscoveryRunPublic]:
    return list_discovery_runs(db, organization_id=tenant.organization.id, limit=limit)


@router.post(
    "/sync",
    response_model=DiscoverySyncResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
def trigger_discovery_sync(
    background_tasks: BackgroundTasks,
    payload: DiscoverySyncRequest | None = None,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> DiscoverySyncResponse:
    query = select(AwsConnection).where(
        AwsConnection.organization_id == tenant.organization.id,
        AwsConnection.status == AwsConnectionStatus.CONNECTED.value,
    )
    if payload and payload.aws_connection_id is not None:
        query = query.where(AwsConnection.id == payload.aws_connection_id)

    connections = list(db.scalars(query))
    if not connections:
        raise AuthServiceError(
            400,
            "NO_CONNECTED_AWS_ACCOUNT",
            "No connected AWS account found in this organization. Connect a verified AWS IAM Role first.",
        )

    runs: list[DiscoveryRunPublic] = []
    for conn in connections:
        run = create_discovery_run_record(
            db,
            organization_id=tenant.organization.id,
            aws_connection_id=conn.id,
            actor_user_id=tenant.user.id,
        )
        runs.append(DiscoveryRunPublic.model_validate(run))
    db.commit()

    for run_pub in runs:
        background_tasks.add_task(run_discovery_in_background, run_pub.id, settings)

    return DiscoverySyncResponse(
        queued=True,
        runs=runs,
        message=f"Queued asynchronous AWS discovery for {len(runs)} connected account(s).",
    )
