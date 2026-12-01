from __future__ import annotations

import uuid

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import utc_now
from app.db.session import SessionLocal, set_rls_organization_context
from app.integrations.aws.reliability import AwsReliabilityAdapter
from app.intelligence.reliability.correlator import (
    correlate_reliability_incidents,
    derive_service_dependencies,
)
from app.models.aws import AwsConnection, AwsConnectionStatus
from app.models.inventory import AwsResource, AwsResourceRelationship
from app.models.reliability import CloudAlarm, Incident, ServiceDependency, TelemetryMetric
from app.schemas.reliability import (
    CloudAlarmPublic,
    IncidentPublic,
    ReliabilityOverviewResponse,
    ServiceDependencyPublic,
    TelemetryMetricPublic,
)
from app.services.auth_service import AuthServiceError
from app.services.org_service import record_audit_log


def sync_reliability_for_organization(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    settings: Settings,
    aws_connection_id: uuid.UUID | None = None,
    adapter: AwsReliabilityAdapter | None = None,
) -> dict:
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
            "Connect an AWS account before syncing SRE telemetry.",
        )

    rel_adapter = adapter or AwsReliabilityAdapter(settings)
    now = utc_now()
    metrics_saved = 0
    alarms_saved = 0
    incidents_upserted = 0

    for conn in connections:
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
        sig = rel_adapter.fetch_reliability_signals(
            aws_account_id=conn.aws_account_id,
            role_arn=conn.role_arn,
            external_id=conn.external_id,
            regions=conn.regions_enabled,
            default_region=conn.default_region,
            resources=resources,
        )

        # Store real CloudWatch metrics (refresh recent connection window to avoid unbounded dupes per sync)
        db.execute(
            delete(TelemetryMetric).where(
                TelemetryMetric.organization_id == organization_id,
                TelemetryMetric.aws_connection_id == conn.id,
            )
        )
        for m in sig.metrics:
            db.add(
                TelemetryMetric(
                    organization_id=organization_id,
                    aws_connection_id=conn.id,
                    aws_resource_id=m.get("aws_resource_id"),
                    resource_id=m["resource_id"],
                    region=m["region"],
                    namespace=m["namespace"],
                    metric_name=m["metric_name"],
                    dimensions=m.get("dimensions", {}),
                    statistic=m.get("statistic", "Average"),
                    value=float(m["value"]),
                    unit=m.get("unit", "None"),
                    collected_at=m["collected_at"],
                )
            )
            metrics_saved += 1

        # Upsert CloudWatch Alarms
        existing_alarms = {
            (a.region, a.alarm_name): a
            for a in db.scalars(
                select(CloudAlarm).where(
                    CloudAlarm.organization_id == organization_id,
                    CloudAlarm.aws_connection_id == conn.id,
                )
            )
        }
        res_by_id = {r.resource_id: r.id for r in resources}
        for al in sig.alarms:
            k = (al["region"], al["alarm_name"])
            row = existing_alarms.get(k)
            dims = al.get("dimensions") or {}
            linked_res_uuid = None
            for v in dims.values():
                if str(v) in res_by_id:
                    linked_res_uuid = res_by_id[str(v)]
                    break
            if row is None:
                db.add(
                    CloudAlarm(
                        organization_id=organization_id,
                        aws_connection_id=conn.id,
                        aws_resource_id=linked_res_uuid,
                        alarm_name=al["alarm_name"],
                        alarm_arn=al.get("alarm_arn"),
                        region=al["region"],
                        namespace=al.get("namespace"),
                        metric_name=al.get("metric_name"),
                        state_value=al["state_value"],
                        state_reason=al.get("state_reason"),
                        threshold=al.get("threshold"),
                        comparison_operator=al.get("comparison_operator"),
                        dimensions=dims,
                        state_updated_at=al.get("state_updated_at"),
                        last_observed_at=now,
                    )
                )
            else:
                row.state_value = al["state_value"]
                row.state_reason = al.get("state_reason")
                row.threshold = al.get("threshold")
                row.dimensions = dims
                row.last_observed_at = now
            alarms_saved += 1

        # Rebuild ServiceDependency map from actual relationships
        db.execute(
            delete(ServiceDependency).where(
                ServiceDependency.organization_id == organization_id,
                ServiceDependency.aws_connection_id == conn.id,
            )
        )
        deps = derive_service_dependencies(resources, relationships)
        for d in deps:
            db.add(
                ServiceDependency(
                    organization_id=organization_id,
                    aws_connection_id=conn.id,
                    source_service=d["source_service"],
                    target_service=d["target_service"],
                    source_resource_id=d["source_resource_id"],
                    target_resource_id=d["target_resource_id"],
                    protocol=d["protocol"],
                    dependency_type=d["dependency_type"],
                    evidence=d["evidence"],
                    last_observed_at=now,
                )
            )

        # Correlate incidents
        candidates = correlate_reliability_incidents(
            alarms=sig.alarms,
            metrics=sig.metrics,
            dependencies=deps,
            resources=resources,
        )
        existing_inc = {
            (inc.title, inc.affected_resource_id): inc
            for inc in db.scalars(
                select(Incident).where(
                    Incident.organization_id == organization_id,
                    Incident.aws_connection_id == conn.id,
                )
            )
        }
        for c in candidates:
            if not c.get("correlation_evidence"):
                continue
            cur = existing_inc.get((c["title"], c["affected_resource_id"]))
            if cur is None:
                db.add(
                    Incident(
                        organization_id=organization_id,
                        aws_connection_id=conn.id,
                        title=c["title"],
                        severity=c["severity"],
                        status="OPEN",
                        affected_service=c["affected_service"],
                        affected_resource_id=c["affected_resource_id"],
                        root_cause_summary=c["root_cause_summary"],
                        correlation_evidence=c["correlation_evidence"],
                        started_at=now,
                    )
                )
            else:
                cur.severity = c["severity"]
                cur.root_cause_summary = c["root_cause_summary"]
                cur.correlation_evidence = c["correlation_evidence"]
            incidents_upserted += 1

    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="sre.telemetry_synced",
        resource_type="telemetry_metrics",
        details={
            "metrics_saved": metrics_saved,
            "alarms_saved": alarms_saved,
            "incidents_upserted": incidents_upserted,
        },
    )
    db.commit()
    return {
        "metrics_saved": metrics_saved,
        "alarms_saved": alarms_saved,
        "incidents_upserted": incidents_upserted,
    }


def run_reliability_sync_in_background(
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    aws_connection_id: uuid.UUID | None,
    settings: Settings,
) -> None:
    with SessionLocal() as db:
        sync_reliability_for_organization(
            db,
            organization_id=organization_id,
            actor_user_id=actor_user_id,
            settings=settings,
            aws_connection_id=aws_connection_id,
        )


def get_reliability_overview(db: Session, *, organization_id: uuid.UUID) -> ReliabilityOverviewResponse:
    aws_connected = (
        db.scalar(
            select(func.count(AwsConnection.id)).where(
                AwsConnection.organization_id == organization_id,
                AwsConnection.status == AwsConnectionStatus.CONNECTED.value,
            )
        )
        or 0
    ) > 0
    alarms = list(db.scalars(select(CloudAlarm).where(CloudAlarm.organization_id == organization_id)))
    active_alarms = sum(1 for a in alarms if a.state_value == "ALARM")
    open_incidents = int(
        db.scalar(
            select(func.count(Incident.id)).where(
                Incident.organization_id == organization_id,
                Incident.status != "RESOLVED",
            )
        )
        or 0
    )
    dep_count = int(
        db.scalar(
            select(func.count(ServiceDependency.id)).where(
                ServiceDependency.organization_id == organization_id
            )
        )
        or 0
    )
    total_metrics = int(
        db.scalar(
            select(func.count(TelemetryMetric.id)).where(
                TelemetryMetric.organization_id == organization_id
            )
        )
        or 0
    )
    avg_cpu_row = db.scalar(
        select(func.avg(TelemetryMetric.value)).where(
            TelemetryMetric.organization_id == organization_id,
            TelemetryMetric.metric_name == "CPUUtilization",
        )
    )
    avg_cpu = round(float(avg_cpu_row), 2) if avg_cpu_row is not None else None
    latest = list(
        db.scalars(
            select(TelemetryMetric)
            .where(TelemetryMetric.organization_id == organization_id)
            .order_by(TelemetryMetric.collected_at.desc())
            .limit(40)
        )
    )
    data_available = aws_connected and (len(alarms) > 0 or total_metrics > 0 or dep_count > 0)
    return ReliabilityOverviewResponse(
        organization_id=organization_id,
        aws_connected=aws_connected,
        data_available=data_available,
        alarm_count=len(alarms),
        active_alarms_count=active_alarms,
        open_incidents_count=open_incidents,
        dependency_count=dep_count,
        metrics_datapoints_count=total_metrics,
        avg_cpu_percent=avg_cpu,
        latest_metrics=[TelemetryMetricPublic.model_validate(m) for m in latest],
        message=(
            f"Telemetry active: {len(alarms)} CloudWatch alarm(s), {total_metrics} real metric point(s)."
            if data_available
            else "No CloudWatch telemetry collected yet. Connect AWS and sync telemetry to populate SRE intelligence."
        ),
    )


def list_telemetry_metrics(
    db: Session,
    *,
    organization_id: uuid.UUID,
    resource_id: str | None = None,
    metric_name: str | None = None,
    limit: int = 100,
) -> list[TelemetryMetricPublic]:
    filters = [TelemetryMetric.organization_id == organization_id]
    if resource_id:
        filters.append(TelemetryMetric.resource_id == resource_id)
    if metric_name:
        filters.append(TelemetryMetric.metric_name == metric_name)
    rows = list(
        db.scalars(
            select(TelemetryMetric)
            .where(*filters)
            .order_by(TelemetryMetric.collected_at.desc())
            .limit(limit)
        )
    )
    return [TelemetryMetricPublic.model_validate(r) for r in rows]


def list_cloud_alarms(db: Session, *, organization_id: uuid.UUID) -> list[CloudAlarmPublic]:
    rows = list(
        db.scalars(
            select(CloudAlarm)
            .where(CloudAlarm.organization_id == organization_id)
            .order_by(CloudAlarm.last_observed_at.desc())
        )
    )
    return [CloudAlarmPublic.model_validate(r) for r in rows]


def list_incidents(db: Session, *, organization_id: uuid.UUID) -> list[IncidentPublic]:
    rows = list(
        db.scalars(
            select(Incident)
            .where(Incident.organization_id == organization_id)
            .order_by(Incident.started_at.desc())
        )
    )
    return [IncidentPublic.model_validate(r) for r in rows]


def get_incident_detail(
    db: Session, *, organization_id: uuid.UUID, incident_id: uuid.UUID
) -> IncidentPublic:
    row = db.scalar(
        select(Incident).where(
            Incident.id == incident_id, Incident.organization_id == organization_id
        )
    )
    if row is None:
        raise AuthServiceError(404, "INCIDENT_NOT_FOUND", "Incident not found.")
    return IncidentPublic.model_validate(row)


def update_incident_status(
    db: Session,
    *,
    organization_id: uuid.UUID,
    incident_id: uuid.UUID,
    new_status: str,
) -> IncidentPublic:
    row = db.scalar(
        select(Incident).where(
            Incident.id == incident_id, Incident.organization_id == organization_id
        )
    )
    if row is None:
        raise AuthServiceError(404, "INCIDENT_NOT_FOUND", "Incident not found.")
    row.status = new_status
    if new_status == "RESOLVED":
        row.resolved_at = utc_now()
    db.commit()
    db.refresh(row)
    return IncidentPublic.model_validate(row)


def list_service_dependencies(
    db: Session, *, organization_id: uuid.UUID
) -> list[ServiceDependencyPublic]:
    rows = list(
        db.scalars(
            select(ServiceDependency).where(
                ServiceDependency.organization_id == organization_id
            )
        )
    )
    return [ServiceDependencyPublic.model_validate(r) for r in rows]
