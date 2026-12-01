from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import utc_now
from app.db.session import SessionLocal, set_rls_organization_context
from app.integrations.aws.discovery import AwsDiscoveryAdapter, compute_resource_hash
from app.models.aws import AwsConnection, AwsConnectionStatus
from app.models.inventory import (
    AwsDiscoveryRun,
    AwsResource,
    AwsResourceHistory,
    AwsResourceRelationship,
)
from app.schemas.inventory import (
    AwsResourcePublic,
    DiscoveryRunPublic,
    InventorySummaryResponse,
    ResourceDetailResponse,
    ResourceHistoryPublic,
    ResourceListResponse,
    ResourceRelationshipPublic,
)
from app.services.auth_service import AuthServiceError
from app.services.org_service import record_audit_log


def create_discovery_run_record(
    db: Session,
    *,
    organization_id: uuid.UUID,
    aws_connection_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
) -> AwsDiscoveryRun:
    run = AwsDiscoveryRun(
        organization_id=organization_id,
        aws_connection_id=aws_connection_id,
        triggered_by_user_id=actor_user_id,
        status="QUEUED",
    )
    db.add(run)
    db.flush()
    return run


def execute_discovery_run(
    db: Session,
    *,
    run_id: uuid.UUID,
    settings: Settings,
    adapter: AwsDiscoveryAdapter | None = None,
) -> AwsDiscoveryRun:
    run = db.scalar(select(AwsDiscoveryRun).where(AwsDiscoveryRun.id == run_id))
    if run is None:
        raise AuthServiceError(404, "DISCOVERY_RUN_NOT_FOUND", "Discovery run not found.")

    set_rls_organization_context(db, run.organization_id)
    conn = db.scalar(
        select(AwsConnection).where(
            AwsConnection.id == run.aws_connection_id,
            AwsConnection.organization_id == run.organization_id,
        )
    )
    if conn is None or conn.status != AwsConnectionStatus.CONNECTED.value:
        run.status = "FAILED"
        run.partial_errors = [{"service": "sts", "region": "global", "code": "AWS_CONNECTION_NOT_CONNECTED"}]
        run.completed_at = utc_now()
        db.commit()
        return run

    run.status = "RUNNING"
    db.commit()

    discovery_adapter = adapter or AwsDiscoveryAdapter(settings)
    now = utc_now()

    try:
        output = discovery_adapter.discover_account(
            aws_account_id=conn.aws_account_id,
            role_arn=conn.role_arn,
            external_id=conn.external_id,
            default_region=conn.default_region,
            configured_regions=conn.regions_enabled,
        )
    except Exception as exc:
        run.status = "FAILED"
        run.partial_errors = [{"service": "discovery", "region": conn.default_region, "code": exc.__class__.__name__}]
        run.completed_at = utc_now()
        conn.last_error_code = exc.__class__.__name__
        conn.last_error_message = str(exc)[:500]
        db.commit()
        return run

    existing_rows = list(
        db.scalars(
            select(AwsResource).where(
                AwsResource.organization_id == run.organization_id,
                AwsResource.aws_connection_id == conn.id,
            )
        )
    )
    existing_by_key = {
        (row.region, row.resource_type, row.resource_id): row for row in existing_rows
    }

    seen_keys: set[tuple[str, str, str]] = set()
    created_count = 0
    updated_count = 0
    removed_count = 0

    for item in output.resources:
        key = (item.region, item.resource_type, item.resource_id)
        seen_keys.add(key)
        new_hash = compute_resource_hash(
            resource_type=item.resource_type,
            resource_name=item.resource_name,
            tags=item.tags,
            configuration=item.configuration,
            status=item.status,
        )
        current = existing_by_key.get(key)
        if current is None:
            new_res = AwsResource(
                organization_id=run.organization_id,
                aws_connection_id=conn.id,
                aws_account_id=conn.aws_account_id,
                region=item.region,
                resource_id=item.resource_id,
                resource_arn=item.resource_arn,
                resource_type=item.resource_type,
                resource_name=item.resource_name,
                tags=item.tags,
                configuration=item.configuration,
                status=item.status,
                change_hash=new_hash,
                discovered_at=now,
                last_observed_at=now,
            )
            db.add(new_res)
            db.flush()
            db.add(
                AwsResourceHistory(
                    organization_id=run.organization_id,
                    aws_resource_id=new_res.id,
                    discovery_run_id=run.id,
                    change_type="CREATED",
                    previous_hash=None,
                    new_hash=new_hash,
                    diff_summary=f"Discovered {item.resource_type} {item.resource_name}",
                    observed_at=now,
                )
            )
            created_count += 1
        else:
            prev_hash = current.change_hash
            current.resource_arn = item.resource_arn
            current.resource_name = item.resource_name
            current.tags = item.tags
            current.configuration = item.configuration
            current.status = item.status
            current.last_observed_at = now
            if prev_hash != new_hash:
                current.change_hash = new_hash
                db.add(
                    AwsResourceHistory(
                        organization_id=run.organization_id,
                        aws_resource_id=current.id,
                        discovery_run_id=run.id,
                        change_type="UPDATED",
                        previous_hash=prev_hash,
                        new_hash=new_hash,
                        diff_summary=f"Configuration or tag update on {item.resource_name}",
                        observed_at=now,
                    )
                )
                updated_count += 1

    for key, row in existing_by_key.items():
        if key not in seen_keys and row.status != "REMOVED":
            prev_hash = row.change_hash
            row.status = "REMOVED"
            new_hash = compute_resource_hash(
                resource_type=row.resource_type,
                resource_name=row.resource_name,
                tags=row.tags,
                configuration=row.configuration,
                status="REMOVED",
            )
            row.change_hash = new_hash
            db.add(
                AwsResourceHistory(
                    organization_id=run.organization_id,
                    aws_resource_id=row.id,
                    discovery_run_id=run.id,
                    change_type="REMOVED",
                    previous_hash=prev_hash,
                    new_hash=new_hash,
                    diff_summary=f"Resource absent during sync in {row.region}",
                    observed_at=now,
                )
            )
            removed_count += 1

    # Sync normalized relationships
    existing_rels = {
        (r.source_resource_id, r.target_resource_id, r.relation_type): r
        for r in db.scalars(
            select(AwsResourceRelationship).where(
                AwsResourceRelationship.organization_id == run.organization_id,
                AwsResourceRelationship.aws_connection_id == conn.id,
            )
        )
    }
    for rel in output.relationships:
        rel_key = (rel.source_resource_id, rel.target_resource_id, rel.relation_type)
        cur_rel = existing_rels.get(rel_key)
        if cur_rel is None:
            db.add(
                AwsResourceRelationship(
                    organization_id=run.organization_id,
                    aws_connection_id=conn.id,
                    source_resource_id=rel.source_resource_id,
                    target_resource_id=rel.target_resource_id,
                    relation_type=rel.relation_type,
                    metadata_json=rel.metadata,
                    last_observed_at=now,
                )
            )
        else:
            cur_rel.last_observed_at = now
            cur_rel.metadata_json = rel.metadata

    run.status = "COMPLETED_WITH_PARTIAL_ERRORS" if output.partial_errors else "COMPLETED"
    run.regions_scanned = output.regions_scanned
    run.resources_discovered = len(output.resources)
    run.resources_created = created_count
    run.resources_updated = updated_count
    run.resources_removed = removed_count
    run.partial_errors = output.partial_errors
    run.completed_at = utc_now()
    conn.last_sync_at = run.completed_at
    conn.last_error_code = None
    conn.last_error_message = None

    record_audit_log(
        db,
        organization_id=run.organization_id,
        actor_user_id=run.triggered_by_user_id,
        action="inventory.discovery_completed",
        resource_type="aws_discovery_run",
        resource_id=str(run.id),
        details={
            "resources_discovered": run.resources_discovered,
            "created": created_count,
            "updated": updated_count,
            "removed": removed_count,
            "partial_errors_count": len(output.partial_errors),
        },
    )
    db.commit()
    db.refresh(run)
    return run


def run_discovery_in_background(run_id: uuid.UUID, settings: Settings) -> None:
    with SessionLocal() as db:
        execute_discovery_run(db, run_id=run_id, settings=settings)


def list_resources(
    db: Session,
    *,
    organization_id: uuid.UUID,
    aws_connection_id: uuid.UUID | None = None,
    region: str | None = None,
    resource_type: str | None = None,
    status: str | None = None,
    search: str | None = None,
    tag_key: str | None = None,
    tag_value: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> ResourceListResponse:
    filters: list[Any] = [AwsResource.organization_id == organization_id]
    if aws_connection_id is not None:
        filters.append(AwsResource.aws_connection_id == aws_connection_id)
    if region:
        filters.append(AwsResource.region == region.strip())
    if resource_type:
        filters.append(AwsResource.resource_type == resource_type.strip())
    if status:
        filters.append(AwsResource.status == status.strip().upper())
    if search:
        like = f"%{search.strip()}%"
        filters.append(
            or_(
                AwsResource.resource_name.ilike(like),
                AwsResource.resource_id.ilike(like),
                AwsResource.resource_arn.ilike(like),
            )
        )
    if tag_key and tag_value is not None:
        filters.append(AwsResource.tags.contains({tag_key: tag_value}))
    elif tag_key:
        filters.append(AwsResource.tags.has_key(tag_key))

    total = int(db.scalar(select(func.count(AwsResource.id)).where(*filters)) or 0)
    rows = list(
        db.scalars(
            select(AwsResource)
            .where(*filters)
            .order_by(AwsResource.last_observed_at.desc(), AwsResource.resource_name.asc())
            .offset(offset)
            .limit(limit)
        )
    )
    return ResourceListResponse(
        organization_id=organization_id,
        total=total,
        items=[AwsResourcePublic.model_validate(r) for r in rows],
    )


def get_resource_detail(
    db: Session,
    *,
    organization_id: uuid.UUID,
    resource_uuid: uuid.UUID,
) -> ResourceDetailResponse:
    res = db.scalar(
        select(AwsResource).where(
            AwsResource.id == resource_uuid,
            AwsResource.organization_id == organization_id,
        )
    )
    if res is None:
        raise AuthServiceError(404, "RESOURCE_NOT_FOUND", "AWS resource not found.")

    rels = list(
        db.scalars(
            select(AwsResourceRelationship).where(
                AwsResourceRelationship.organization_id == organization_id,
                AwsResourceRelationship.aws_connection_id == res.aws_connection_id,
                or_(
                    AwsResourceRelationship.source_resource_id == res.resource_id,
                    AwsResourceRelationship.target_resource_id == res.resource_id,
                ),
            )
        )
    )
    hist = list(
        db.scalars(
            select(AwsResourceHistory)
            .where(
                AwsResourceHistory.organization_id == organization_id,
                AwsResourceHistory.aws_resource_id == res.id,
            )
            .order_by(AwsResourceHistory.observed_at.desc())
            .limit(25)
        )
    )
    return ResourceDetailResponse(
        resource=AwsResourcePublic.model_validate(res),
        relationships=[ResourceRelationshipPublic.model_validate(r) for r in rels],
        history=[ResourceHistoryPublic.model_validate(h) for h in hist],
    )


def get_inventory_summary(
    db: Session,
    *,
    organization_id: uuid.UUID,
) -> InventorySummaryResponse:
    connected_accounts = list(
        db.scalars(
            select(AwsConnection).where(
                AwsConnection.organization_id == organization_id,
                AwsConnection.status == AwsConnectionStatus.CONNECTED.value,
            )
        )
    )
    type_rows = db.execute(
        select(AwsResource.resource_type, func.count(AwsResource.id))
        .where(
            AwsResource.organization_id == organization_id,
            AwsResource.status != "REMOVED",
        )
        .group_by(AwsResource.resource_type)
    ).all()
    region_rows = db.execute(
        select(AwsResource.region, func.count(AwsResource.id))
        .where(
            AwsResource.organization_id == organization_id,
            AwsResource.status != "REMOVED",
        )
        .group_by(AwsResource.region)
    ).all()

    by_type = {str(k): int(v) for k, v in type_rows}
    by_region = {str(k): int(v) for k, v in region_rows}
    total = sum(by_type.values())
    last_sync_at = max(
        (c.last_sync_at for c in connected_accounts if c.last_sync_at is not None),
        default=None,
    )
    return InventorySummaryResponse(
        organization_id=organization_id,
        aws_connected=len(connected_accounts) > 0,
        connected_accounts_count=len(connected_accounts),
        total_resources=total,
        by_type=by_type,
        by_region=by_region,
        last_sync_at=last_sync_at,
        message=(
            f"Discovered {total} normalized AWS resources across {len(by_region)} region(s)."
            if connected_accounts
            else "AWS account not connected. Connect a verified IAM Role to begin resource discovery."
        ),
    )


def list_discovery_runs(
    db: Session,
    *,
    organization_id: uuid.UUID,
    limit: int = 25,
) -> list[DiscoveryRunPublic]:
    rows = list(
        db.scalars(
            select(AwsDiscoveryRun)
            .where(AwsDiscoveryRun.organization_id == organization_id)
            .order_by(AwsDiscoveryRun.started_at.desc())
            .limit(limit)
        )
    )
    return [DiscoveryRunPublic.model_validate(r) for r in rows]
