from __future__ import annotations

import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import TenantContext, require_tenant_role
from app.db.session import get_db
from app.models.aws import AwsConnection, AwsConnectionStatus
from app.models.organization import OrganizationRole
from app.schemas.topology import (
    BlastRadiusTraceResponse,
    DependencyTraceResponse,
    TopologyGraphResponse,
    TopologySnapshotPublic,
    TopologySyncRequest,
)
from app.services.auth_service import AuthServiceError
from app.services.topology_service import (
    get_latest_topology,
    list_topology_snapshots,
    run_topology_sync_in_background,
    trace_node_blast_radius,
    trace_node_dependencies,
)

router = APIRouter(prefix="/api/v1/twin", tags=["Infrastructure Digital Twin"])


@router.get("/topology", response_model=TopologyGraphResponse)
def get_topology(
    snapshot_id: uuid.UUID | None = Query(default=None),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> TopologyGraphResponse:
    return get_latest_topology(
        db, organization_id=tenant.organization.id, snapshot_id=snapshot_id
    )


@router.get("/snapshots", response_model=list[TopologySnapshotPublic])
def get_snapshots(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[TopologySnapshotPublic]:
    return list_topology_snapshots(db, organization_id=tenant.organization.id)


@router.get("/dependencies/{node_key}", response_model=DependencyTraceResponse)
def get_node_dependencies(
    node_key: str,
    depth: int = Query(default=3, ge=1, le=6),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> DependencyTraceResponse:
    return trace_node_dependencies(
        db, organization_id=tenant.organization.id, node_identifier=node_key, depth=depth
    )


@router.get("/blast-radius/{node_key}", response_model=BlastRadiusTraceResponse)
def get_node_blast_radius(
    node_key: str,
    depth: int = Query(default=3, ge=1, le=6),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> BlastRadiusTraceResponse:
    return trace_node_blast_radius(
        db, organization_id=tenant.organization.id, node_identifier=node_key, depth=depth
    )


@router.post("/sync", status_code=status.HTTP_202_ACCEPTED)
def sync_topology(
    background_tasks: BackgroundTasks,
    payload: TopologySyncRequest | None = None,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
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
            "Connect an AWS account before constructing Digital Twin snapshots.",
        )

    conn_id = payload.aws_connection_id if payload else None
    background_tasks.add_task(
        run_topology_sync_in_background,
        tenant.organization.id,
        tenant.user.id,
        conn_id,
    )
    return {"queued": True, "message": "Queued Digital Twin topology snapshot rebuild."}
