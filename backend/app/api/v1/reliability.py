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
from app.schemas.reliability import (
    CloudAlarmPublic,
    IncidentPublic,
    IncidentStatusUpdate,
    ReliabilityOverviewResponse,
    ReliabilitySyncRequest,
    ServiceDependencyPublic,
    TelemetryMetricPublic,
)
from app.services.auth_service import AuthServiceError
from app.services.reliability_service import (
    get_incident_detail,
    get_reliability_overview,
    list_cloud_alarms,
    list_incidents,
    list_service_dependencies,
    list_telemetry_metrics,
    run_reliability_sync_in_background,
    update_incident_status,
)

router = APIRouter(prefix="/api/v1/sre", tags=["SRE & Reliability Intelligence"])


@router.get("/overview", response_model=ReliabilityOverviewResponse)
def sre_overview(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> ReliabilityOverviewResponse:
    return get_reliability_overview(db, organization_id=tenant.organization.id)


@router.get("/metrics", response_model=list[TelemetryMetricPublic])
def sre_metrics(
    resource_id: str | None = Query(default=None),
    metric_name: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[TelemetryMetricPublic]:
    return list_telemetry_metrics(
        db,
        organization_id=tenant.organization.id,
        resource_id=resource_id,
        metric_name=metric_name,
        limit=limit,
    )


@router.get("/alarms", response_model=list[CloudAlarmPublic])
def sre_alarms(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[CloudAlarmPublic]:
    return list_cloud_alarms(db, organization_id=tenant.organization.id)


@router.get("/incidents", response_model=list[IncidentPublic])
def sre_incidents(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[IncidentPublic]:
    return list_incidents(db, organization_id=tenant.organization.id)


@router.get("/incidents/{incident_id}", response_model=IncidentPublic)
def sre_incident_detail(
    incident_id: uuid.UUID,
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> IncidentPublic:
    return get_incident_detail(
        db, organization_id=tenant.organization.id, incident_id=incident_id
    )


@router.patch("/incidents/{incident_id}", response_model=IncidentPublic)
def sre_patch_incident(
    incident_id: uuid.UUID,
    payload: IncidentStatusUpdate,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> IncidentPublic:
    return update_incident_status(
        db,
        organization_id=tenant.organization.id,
        incident_id=incident_id,
        new_status=payload.status,
    )


@router.get("/dependencies", response_model=list[ServiceDependencyPublic])
def sre_dependencies(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[ServiceDependencyPublic]:
    return list_service_dependencies(db, organization_id=tenant.organization.id)


@router.post("/sync", status_code=status.HTTP_202_ACCEPTED)
def sre_sync(
    background_tasks: BackgroundTasks,
    payload: ReliabilitySyncRequest | None = None,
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
            "Connect an AWS account before syncing CloudWatch telemetry.",
        )

    conn_id = payload.aws_connection_id if payload else None
    background_tasks.add_task(
        run_reliability_sync_in_background,
        tenant.organization.id,
        tenant.user.id,
        conn_id,
        settings,
    )
    return {"queued": True, "message": "Queued CloudWatch alarms, metrics, and incident correlation sync."}
