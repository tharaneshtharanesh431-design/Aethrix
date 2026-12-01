from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.db.session import SessionLocal, set_rls_organization_context
from app.intelligence.topology.graph_builder import (
    bfs_blast_radius,
    bfs_dependencies,
    build_topology_graph,
)
from app.models.aws import AwsConnection, AwsConnectionStatus
from app.models.inventory import AwsResource, AwsResourceRelationship
from app.models.reliability import CloudAlarm, Incident, ServiceDependency
from app.models.security_domain import SecurityFinding
from app.models.topology import TopologyEdge, TopologyNode, TopologySnapshot
from app.schemas.topology import (
    BlastRadiusTraceResponse,
    DependencyTraceResponse,
    TopologyEdgePublic,
    TopologyGraphResponse,
    TopologyNodePublic,
    TopologySnapshotPublic,
)
from app.services.auth_service import AuthServiceError
from app.services.org_service import record_audit_log


def sync_topology_for_organization(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    aws_connection_id: uuid.UUID | None = None,
) -> TopologySnapshotPublic:
    set_rls_organization_context(db, organization_id)
    query = select(AwsConnection).where(
        AwsConnection.organization_id == organization_id,
        AwsConnection.status == AwsConnectionStatus.CONNECTED.value,
    )
    if aws_connection_id is not None:
        query = query.where(AwsConnection.id == aws_connection_id)
    connections = list(db.scalars(query))
    if not connections:
        raise AuthServiceError(
            400,
            "NO_CONNECTED_AWS_ACCOUNT",
            "Connect an AWS account before constructing Digital Twin topology.",
        )

    max_ver = (
        db.scalar(
            select(func.max(TopologySnapshot.version)).where(
                TopologySnapshot.organization_id == organization_id
            )
        )
        or 0
    )

    all_nodes: list[dict] = []
    all_edges: list[dict] = []
    accounts: list[str] = []
    regions_set: set[str] = set()

    findings = list(
        db.scalars(
            select(SecurityFinding).where(SecurityFinding.organization_id == organization_id)
        )
    )
    alarms = list(
        db.scalars(select(CloudAlarm).where(CloudAlarm.organization_id == organization_id))
    )
    incidents = list(
        db.scalars(select(Incident).where(Incident.organization_id == organization_id))
    )

    for conn in connections:
        accounts.append(conn.aws_account_id)
        resources = list(
            db.scalars(
                select(AwsResource).where(
                    AwsResource.organization_id == organization_id,
                    AwsResource.aws_connection_id == conn.id,
                )
            )
        )
        relationships = list(
            db.scalars(
                select(AwsResourceRelationship).where(
                    AwsResourceRelationship.organization_id == organization_id,
                    AwsResourceRelationship.aws_connection_id == conn.id,
                )
            )
        )
        deps = list(
            db.scalars(
                select(ServiceDependency).where(
                    ServiceDependency.organization_id == organization_id,
                    ServiceDependency.aws_connection_id == conn.id,
                )
            )
        )
        for r in resources:
            regions_set.add(r.region)

        n_list, e_list = build_topology_graph(
            aws_account_id=conn.aws_account_id,
            resources=resources,
            relationships=relationships,
            dependencies=deps,
            findings=findings,
            alarms=alarms,
            incidents=incidents,
        )
        all_nodes.extend(n_list)
        all_edges.extend(e_list)

    now = utc_now()
    snap = TopologySnapshot(
        organization_id=organization_id,
        aws_connection_id=connections[0].id if len(connections) == 1 else None,
        version=int(max_ver) + 1,
        region_scope=",".join(sorted(regions_set))[:64] or "all",
        node_count=len(all_nodes),
        edge_count=len(all_edges),
        provenance={
            "accounts": accounts,
            "regions": sorted(regions_set),
            "generated_at": now.isoformat(),
        },
        discovered_at=now,
    )
    db.add(snap)
    db.flush()

    for n in all_nodes:
        db.add(
            TopologyNode(
                organization_id=organization_id,
                snapshot_id=snap.id,
                aws_resource_id=n["aws_resource_id"],
                node_key=n["node_key"],
                aws_account_id=n["aws_account_id"],
                region=n["region"],
                resource_type=n["resource_type"],
                label=n["label"],
                layer=n["layer"],
                status=n["status"],
                position_x=n["position_x"],
                position_y=n["position_y"],
                metadata_json=n["metadata_json"],
            )
        )

    for e in all_edges:
        db.add(
            TopologyEdge(
                organization_id=organization_id,
                snapshot_id=snap.id,
                source_node_key=e["source_node_key"],
                target_node_key=e["target_node_key"],
                relation=e["relation"],
                metadata_json=e["metadata_json"],
            )
        )

    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="twin.topology_snapshot_built",
        resource_type="topology_snapshot",
        resource_id=str(snap.id),
        details={"version": snap.version, "nodes": len(all_nodes), "edges": len(all_edges)},
    )
    db.commit()
    db.refresh(snap)
    return TopologySnapshotPublic.model_validate(snap)


def run_topology_sync_in_background(
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    aws_connection_id: uuid.UUID | None,
) -> None:
    with SessionLocal() as db:
        sync_topology_for_organization(
            db,
            organization_id=organization_id,
            actor_user_id=actor_user_id,
            aws_connection_id=aws_connection_id,
        )


def get_latest_topology(
    db: Session,
    *,
    organization_id: uuid.UUID,
    snapshot_id: uuid.UUID | None = None,
) -> TopologyGraphResponse:
    aws_connected = (
        db.scalar(
            select(func.count(AwsConnection.id)).where(
                AwsConnection.organization_id == organization_id,
                AwsConnection.status == AwsConnectionStatus.CONNECTED.value,
            )
        )
        or 0
    ) > 0

    snap_q = select(TopologySnapshot).where(TopologySnapshot.organization_id == organization_id)
    if snapshot_id is not None:
        snap_q = snap_q.where(TopologySnapshot.id == snapshot_id)
    else:
        snap_q = snap_q.order_by(TopologySnapshot.version.desc())
    snap = db.scalars(snap_q).first()

    if snap is None:
        return TopologyGraphResponse(
            organization_id=organization_id,
            aws_connected=aws_connected,
            data_available=False,
            snapshot=None,
            nodes=[],
            edges=[],
            message=(
                "AWS connected — run inventory discovery and topology sync to render your real infrastructure graph."
                if aws_connected
                else "AWS account not connected. Digital Twin stays empty until real infrastructure is discovered."
            ),
        )

    nodes = list(
        db.scalars(
            select(TopologyNode).where(
                TopologyNode.organization_id == organization_id,
                TopologyNode.snapshot_id == snap.id,
            )
        )
    )
    edges = list(
        db.scalars(
            select(TopologyEdge).where(
                TopologyEdge.organization_id == organization_id,
                TopologyEdge.snapshot_id == snap.id,
            )
        )
    )
    return TopologyGraphResponse(
        organization_id=organization_id,
        aws_connected=aws_connected,
        data_available=True,
        snapshot=TopologySnapshotPublic.model_validate(snap),
        nodes=[TopologyNodePublic.model_validate(n) for n in nodes],
        edges=[TopologyEdgePublic.model_validate(e) for e in edges],
        message=f"Snapshot v{snap.version}: {len(nodes)} node(s) and {len(edges)} relationship edge(s).",
    )


def list_topology_snapshots(
    db: Session, *, organization_id: uuid.UUID
) -> list[TopologySnapshotPublic]:
    rows = list(
        db.scalars(
            select(TopologySnapshot)
            .where(TopologySnapshot.organization_id == organization_id)
            .order_by(TopologySnapshot.version.desc())
            .limit(20)
        )
    )
    return [TopologySnapshotPublic.model_validate(r) for r in rows]


def _resolve_node_key(
    db: Session, *, organization_id: uuid.UUID, snapshot_id: uuid.UUID, identifier: str
) -> str:
    node = db.scalar(
        select(TopologyNode).where(
            TopologyNode.organization_id == organization_id,
            TopologyNode.snapshot_id == snapshot_id,
            TopologyNode.node_key == identifier,
        )
    )
    if node is None:
        # Also allow matching by raw resource_id inside metadata_json or suffix
        candidates = list(
            db.scalars(
                select(TopologyNode).where(
                    TopologyNode.organization_id == organization_id,
                    TopologyNode.snapshot_id == snapshot_id,
                )
            )
        )
        for c in candidates:
            if c.node_key.endswith(f":{identifier}") or c.label == identifier:
                return c.node_key
        raise AuthServiceError(404, "TOPOLOGY_NODE_NOT_FOUND", "Topology node not found.")
    return node.node_key


def trace_node_dependencies(
    db: Session, *, organization_id: uuid.UUID, node_identifier: str, depth: int = 3
) -> DependencyTraceResponse:
    snap = db.scalars(
        select(TopologySnapshot)
        .where(TopologySnapshot.organization_id == organization_id)
        .order_by(TopologySnapshot.version.desc())
    ).first()
    if snap is None:
        raise AuthServiceError(404, "TOPOLOGY_NOT_FOUND", "No topology snapshot exists yet.")
    key = _resolve_node_key(db, organization_id=organization_id, snapshot_id=snap.id, identifier=node_identifier)
    edges = [
        (e.source_node_key, e.target_node_key, e.relation)
        for e in db.scalars(
            select(TopologyEdge).where(
                TopologyEdge.organization_id == organization_id,
                TopologyEdge.snapshot_id == snap.id,
            )
        )
    ]
    res = bfs_dependencies(key, edges, max_depth=depth)
    return DependencyTraceResponse(node_key=key, upstream=res["upstream"], downstream=res["downstream"])


def trace_node_blast_radius(
    db: Session, *, organization_id: uuid.UUID, node_identifier: str, depth: int = 3
) -> BlastRadiusTraceResponse:
    snap = db.scalars(
        select(TopologySnapshot)
        .where(TopologySnapshot.organization_id == organization_id)
        .order_by(TopologySnapshot.version.desc())
    ).first()
    if snap is None:
        raise AuthServiceError(404, "TOPOLOGY_NOT_FOUND", "No topology snapshot exists yet.")
    key = _resolve_node_key(db, organization_id=organization_id, snapshot_id=snap.id, identifier=node_identifier)
    edges = [
        (e.source_node_key, e.target_node_key, e.relation)
        for e in db.scalars(
            select(TopologyEdge).where(
                TopologyEdge.organization_id == organization_id,
                TopologyEdge.snapshot_id == snap.id,
            )
        )
    ]
    impacted = bfs_blast_radius(key, edges, max_depth=depth)
    return BlastRadiusTraceResponse(
        node_key=key, impacted_node_keys=impacted, impact_count=len(impacted)
    )
