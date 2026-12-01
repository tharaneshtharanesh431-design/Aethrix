from __future__ import annotations

import uuid
from collections import Counter

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import utc_now
from app.db.session import SessionLocal, set_rls_organization_context
from app.integrations.aws.security import AwsSecurityAdapter
from app.intelligence.security.analyzer import evaluate_inventory_security
from app.models.aws import AwsConnection, AwsConnectionStatus
from app.models.inventory import AwsResource, AwsResourceRelationship
from app.models.security_domain import SecurityFinding
from app.schemas.security_domain import (
    BlastRadiusEntry,
    SecurityFindingPublic,
    SecurityOverviewResponse,
)
from app.services.auth_service import AuthServiceError
from app.services.org_service import record_audit_log


def sync_security_for_organization(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    settings: Settings,
    aws_connection_id: uuid.UUID | None = None,
    adapter: AwsSecurityAdapter | None = None,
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
            "Connect an AWS account before running Cloud Security evaluation.",
        )

    sec_adapter = adapter or AwsSecurityAdapter(settings)
    now = utc_now()
    findings_upserted = 0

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
        candidate_findings = evaluate_inventory_security(resources, relationships)

        sig_out = sec_adapter.fetch_security_signals(
            aws_account_id=conn.aws_account_id,
            role_arn=conn.role_arn,
            external_id=conn.external_id,
            regions=conn.regions_enabled,
            default_region=conn.default_region,
        )
        for hub_f in sig_out.hub_findings:
            hub_id = str(hub_f.get("Id") or uuid.uuid4())
            sev_label = str((hub_f.get("Severity") or {}).get("Label", "MEDIUM")).upper()
            if sev_label not in {"CRITICAL", "HIGH", "MEDIUM", "LOW", "INFORMATIONAL"}:
                sev_label = "MEDIUM"
            res_list = hub_f.get("Resources") or [{}]
            res_id = str(res_list[0].get("Id") or hub_id)
            res_type = str(res_list[0].get("Type") or "AwsResource")
            candidate_findings.append(
                {
                    "aws_connection_id": conn.id,
                    "aws_resource_id": None,
                    "finding_key": f"securityhub:{hub_id[:200]}",
                    "resource_id": res_id[:256],
                    "resource_type": res_type[:64],
                    "region": str(hub_f.get("_region") or conn.default_region),
                    "severity": sev_label,
                    "category": "SECURITY_HUB",
                    "title": str(hub_f.get("Title") or "Security Hub Finding")[:256],
                    "description": str(hub_f.get("Description") or "Security Hub compliance finding."),
                    "evidence": {
                        "security_hub_id": hub_id,
                        "types": hub_f.get("Types", []),
                        "compliance": hub_f.get("Compliance", {}),
                    },
                    "source_service": "SecurityHub",
                    "compliance_status": str((hub_f.get("Compliance") or {}).get("Status", "FAILED")),
                    "blast_radius_score": 50.0,
                    "blast_radius_resources": [],
                    "recommended_action": str(
                        ((hub_f.get("Remediation") or {}).get("Recommendation") or {}).get("Text")
                        or "Review Security Hub finding evidence and verify least-privilege posture."
                    ),
                }
            )

        existing = {
            f.finding_key: f
            for f in db.scalars(
                select(SecurityFinding).where(SecurityFinding.organization_id == organization_id)
            )
        }
        for item in candidate_findings:
            if not item.get("evidence"):
                continue  # Strict rule: never persist security claims without evidence
            cur = existing.get(item["finding_key"])
            if cur is None:
                db.add(
                    SecurityFinding(
                        organization_id=organization_id,
                        aws_connection_id=item["aws_connection_id"],
                        aws_resource_id=item["aws_resource_id"],
                        finding_key=item["finding_key"],
                        resource_id=item["resource_id"],
                        resource_type=item["resource_type"],
                        region=item["region"],
                        severity=item["severity"],
                        category=item["category"],
                        title=item["title"],
                        description=item["description"],
                        evidence=item["evidence"],
                        source_service=item["source_service"],
                        compliance_status=item["compliance_status"],
                        blast_radius_score=item["blast_radius_score"],
                        blast_radius_resources=item["blast_radius_resources"],
                        first_observed_at=now,
                        last_observed_at=now,
                        status="OPEN",
                        recommended_action=item["recommended_action"],
                    )
                )
            else:
                cur.severity = item["severity"]
                cur.evidence = item["evidence"]
                cur.blast_radius_score = item["blast_radius_score"]
                cur.blast_radius_resources = item["blast_radius_resources"]
                cur.last_observed_at = now
            findings_upserted += 1

    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="security.scan_completed",
        resource_type="security_findings",
        details={"findings_upserted": findings_upserted},
    )
    db.commit()
    return {"findings_upserted": findings_upserted}


def run_security_sync_in_background(
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    aws_connection_id: uuid.UUID | None,
    settings: Settings,
) -> None:
    with SessionLocal() as db:
        sync_security_for_organization(
            db,
            organization_id=organization_id,
            actor_user_id=actor_user_id,
            settings=settings,
            aws_connection_id=aws_connection_id,
        )


def get_security_overview(db: Session, *, organization_id: uuid.UUID) -> SecurityOverviewResponse:
    aws_connected = (
        db.scalar(
            select(func.count(AwsConnection.id)).where(
                AwsConnection.organization_id == organization_id,
                AwsConnection.status == AwsConnectionStatus.CONNECTED.value,
            )
        )
        or 0
    ) > 0
    assessed_resources = int(
        db.scalar(
            select(func.count(AwsResource.id)).where(
                AwsResource.organization_id == organization_id,
                AwsResource.status != "REMOVED",
            )
        )
        or 0
    )
    findings = list(
        db.scalars(
            select(SecurityFinding).where(
                SecurityFinding.organization_id == organization_id,
                SecurityFinding.status == "OPEN",
            )
        )
    )
    sev_counts = Counter(f.severity for f in findings)
    cat_counts = Counter(f.category for f in findings)
    crit = sev_counts.get("CRITICAL", 0)
    high = sev_counts.get("HIGH", 0)
    med = sev_counts.get("MEDIUM", 0)
    low = sev_counts.get("LOW", 0)

    posture_score: float | None = None
    if aws_connected and (assessed_resources > 0 or findings):
        penalty = crit * 20.0 + high * 10.0 + med * 4.0 + low * 1.5
        posture_score = round(max(0.0, 100.0 - min(95.0, penalty)), 1)

    return SecurityOverviewResponse(
        organization_id=organization_id,
        aws_connected=aws_connected,
        assessed_resources_count=assessed_resources,
        open_findings_count=len(findings),
        critical_count=crit,
        high_count=high,
        medium_count=med,
        low_count=low,
        posture_score=posture_score,
        severity_breakdown=dict(sev_counts),
        category_breakdown=dict(cat_counts),
        message=(
            f"{len(findings)} evidence-backed finding(s) across {assessed_resources} discovered asset(s)."
            if aws_connected
            else "AWS account not connected. Zero security findings asserted without telemetry."
        ),
    )


def list_security_findings(
    db: Session,
    *,
    organization_id: uuid.UUID,
    severity: str | None = None,
    category: str | None = None,
    status: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[SecurityFindingPublic]:
    filters = [SecurityFinding.organization_id == organization_id]
    if severity:
        filters.append(SecurityFinding.severity == severity.strip().upper())
    if category:
        filters.append(SecurityFinding.category == category.strip().upper())
    if status:
        filters.append(SecurityFinding.status == status.strip().upper())

    rows = list(
        db.scalars(
            select(SecurityFinding)
            .where(*filters)
            .order_by(SecurityFinding.blast_radius_score.desc(), SecurityFinding.last_observed_at.desc())
            .offset(offset)
            .limit(limit)
        )
    )
    return [SecurityFindingPublic.model_validate(r) for r in rows]


def list_blast_radius(db: Session, *, organization_id: uuid.UUID) -> list[BlastRadiusEntry]:
    findings = list(
        db.scalars(
            select(SecurityFinding)
            .where(
                SecurityFinding.organization_id == organization_id,
                SecurityFinding.status == "OPEN",
            )
            .order_by(SecurityFinding.blast_radius_score.desc())
            .limit(25)
        )
    )
    return [
        BlastRadiusEntry(
            finding_id=f.id,
            resource_id=f.resource_id,
            resource_type=f.resource_type,
            severity=f.severity,
            blast_radius_score=f.blast_radius_score,
            impacted_resources=f.blast_radius_resources,
            recommended_action=f.recommended_action,
        )
        for f in findings
    ]


def update_security_finding_status(
    db: Session,
    *,
    organization_id: uuid.UUID,
    finding_id: uuid.UUID,
    new_status: str,
) -> SecurityFindingPublic:
    row = db.scalar(
        select(SecurityFinding).where(
            SecurityFinding.id == finding_id,
            SecurityFinding.organization_id == organization_id,
        )
    )
    if row is None:
        raise AuthServiceError(404, "SECURITY_FINDING_NOT_FOUND", "Security finding not found.")
    row.status = new_status
    db.commit()
    db.refresh(row)
    return SecurityFindingPublic.model_validate(row)
