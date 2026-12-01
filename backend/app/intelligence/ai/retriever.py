from __future__ import annotations

import hashlib
import math
import uuid
from typing import Any

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.models.finops import CostAnomaly, OptimizationRecommendation
from app.models.inventory import AwsResource
from app.models.investigator import EvidenceRecord
from app.models.reliability import CloudAlarm, Incident
from app.models.security_domain import SecurityFinding
from app.models.topology import TopologySnapshot

EMBEDDING_DIM = 64


def compute_local_feature_embedding(text: str) -> list[float]:
    """Deterministic unit-norm 64-dim character-trigram + token feature vector."""
    vec = np.zeros(EMBEDDING_DIM, dtype=np.float64)
    normalized = " ".join((text or "").lower().split())
    if not normalized:
        return vec.tolist()

    tokens = normalized.split(" ")
    features: list[str] = list(tokens)
    for tok in tokens:
        if len(tok) >= 3:
            features.extend(tok[i : i + 3] for i in range(len(tok) - 2))

    for feat in features:
        digest = hashlib.sha256(feat.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:2], "big") % EMBEDDING_DIM
        sign = 1.0 if (digest[2] & 1) == 0 else -1.0
        vec[idx] += sign

    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec /= norm
    return [round(float(x), 6) for x in vec.tolist()]


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    va = np.asarray(a, dtype=np.float64)
    vb = np.asarray(b, dtype=np.float64)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    if denom == 0.0 or math.isnan(denom):
        return 0.0
    return float(np.dot(va, vb) / denom)


def _upsert_evidence(
    db: Session,
    *,
    organization_id: uuid.UUID,
    existing_map: dict[tuple[str, str], EvidenceRecord],
    domain: str,
    source_table: str,
    source_id: str,
    title: str,
    summary_text: str,
    structured_facts: dict[str, Any],
) -> EvidenceRecord:
    key = (source_table, source_id)
    emb = compute_local_feature_embedding(f"{title} {summary_text}")
    now = utc_now()
    rec = existing_map.get(key)
    if rec is None:
        rec = EvidenceRecord(
            organization_id=organization_id,
            domain=domain,
            source_table=source_table,
            source_id=source_id,
            title=title[:256],
            summary_text=summary_text,
            structured_facts=structured_facts,
            embedding=emb,
            embedding_model="local-feature-hash-v1",
            updated_at=now,
        )
        db.add(rec)
        existing_map[key] = rec
    else:
        rec.domain = domain
        rec.title = title[:256]
        rec.summary_text = summary_text
        rec.structured_facts = structured_facts
        rec.embedding = emb
        rec.updated_at = now
    return rec


def index_organization_evidence(
    db: Session, *, organization_id: uuid.UUID
) -> int:
    """Indexes real tenant AWS resources, security findings, incidents, alarms, anomalies, recommendations & snapshots."""
    existing = {
        (r.source_table, r.source_id): r
        for r in db.scalars(
            select(EvidenceRecord).where(EvidenceRecord.organization_id == organization_id)
        )
    }
    count = 0

    for res in db.scalars(
        select(AwsResource).where(
            AwsResource.organization_id == organization_id, AwsResource.status != "REMOVED"
        )
    ):
        _upsert_evidence(
            db,
            organization_id=organization_id,
            existing_map=existing,
            domain="inventory",
            source_table="aws_resources",
            source_id=str(res.id),
            title=f"{res.resource_type} {res.resource_name} ({res.resource_id})",
            summary_text=(
                f"AWS resource {res.resource_id} of type {res.resource_type} in region {res.region} "
                f"(status {res.status}). Tags: {res.tags}."
            ),
            structured_facts={
                "resource_id": res.resource_id,
                "resource_arn": res.resource_arn,
                "resource_type": res.resource_type,
                "region": res.region,
                "status": res.status,
                "tags": res.tags,
            },
        )
        count += 1

    for finding in db.scalars(
        select(SecurityFinding).where(SecurityFinding.organization_id == organization_id)
    ):
        _upsert_evidence(
            db,
            organization_id=organization_id,
            existing_map=existing,
            domain="security",
            source_table="security_findings",
            source_id=str(finding.id),
            title=f"[{finding.severity}] {finding.title}",
            summary_text=(
                f"{finding.category} finding on {finding.resource_id} ({finding.resource_type}) in {finding.region}. "
                f"{finding.description} Blast radius score: {finding.blast_radius_score}, impacted: {finding.blast_radius_resources}."
            ),
            structured_facts={
                "finding_key": finding.finding_key,
                "resource_id": finding.resource_id,
                "severity": finding.severity,
                "category": finding.category,
                "status": finding.status,
                "blast_radius_score": finding.blast_radius_score,
                "blast_radius_resources": finding.blast_radius_resources,
                "evidence": finding.evidence,
            },
        )
        count += 1

    for inc in db.scalars(
        select(Incident).where(Incident.organization_id == organization_id)
    ):
        _upsert_evidence(
            db,
            organization_id=organization_id,
            existing_map=existing,
            domain="sre",
            source_table="incidents",
            source_id=str(inc.id),
            title=f"[{inc.severity}] {inc.title}",
            summary_text=(
                f"Incident affecting {inc.affected_service} ({inc.affected_resource_id}) status {inc.status}: "
                f"{inc.root_cause_summary}"
            ),
            structured_facts={
                "incident_id": str(inc.id),
                "severity": inc.severity,
                "status": inc.status,
                "affected_service": inc.affected_service,
                "affected_resource_id": inc.affected_resource_id,
                "correlation_evidence": inc.correlation_evidence,
            },
        )
        count += 1

    for al in db.scalars(
        select(CloudAlarm).where(CloudAlarm.organization_id == organization_id)
    ):
        _upsert_evidence(
            db,
            organization_id=organization_id,
            existing_map=existing,
            domain="sre",
            source_table="cloud_alarms",
            source_id=str(al.id),
            title=f"CloudWatch Alarm {al.alarm_name} ({al.state_value})",
            summary_text=(
                f"Alarm {al.alarm_name} metric {al.metric_name} state {al.state_value} in {al.region}. "
                f"Reason: {al.state_reason or 'n/a'}."
            ),
            structured_facts={
                "alarm_name": al.alarm_name,
                "state_value": al.state_value,
                "metric_name": al.metric_name,
                "threshold": al.threshold,
                "dimensions": al.dimensions,
            },
        )
        count += 1

    for anom in db.scalars(
        select(CostAnomaly).where(CostAnomaly.organization_id == organization_id)
    ):
        _upsert_evidence(
            db,
            organization_id=organization_id,
            existing_map=existing,
            domain="finops",
            source_table="cost_anomalies",
            source_id=str(anom.id),
            title=f"[{anom.severity}] Cost Anomaly {anom.service} (${anom.actual_cost_usd:.2f})",
            summary_text=(
                f"Service {anom.service} in {anom.region} on {anom.anomaly_date}: actual ${anom.actual_cost_usd:.2f} "
                f"vs expected ${anom.expected_cost_usd:.2f} (+{anom.deviation_percent:.1f}%)."
            ),
            structured_facts={
                "service": anom.service,
                "region": anom.region,
                "anomaly_date": str(anom.anomaly_date),
                "expected_cost_usd": anom.expected_cost_usd,
                "actual_cost_usd": anom.actual_cost_usd,
                "deviation_percent": anom.deviation_percent,
                "evidence": anom.evidence,
            },
        )
        count += 1

    for rec in db.scalars(
        select(OptimizationRecommendation).where(
            OptimizationRecommendation.organization_id == organization_id
        )
    ):
        _upsert_evidence(
            db,
            organization_id=organization_id,
            existing_map=existing,
            domain="finops",
            source_table="optimization_recommendations",
            source_id=str(rec.id),
            title=f"FinOps {rec.category}: {rec.title}",
            summary_text=(
                f"{rec.description} Estimated monthly savings: ${rec.estimated_monthly_savings_usd or 0:.2f} "
                f"(status {rec.status})."
            ),
            structured_facts={
                "category": rec.category,
                "resource_id": rec.resource_id,
                "estimated_monthly_savings_usd": rec.estimated_monthly_savings_usd,
                "status": rec.status,
                "evidence": rec.evidence,
            },
        )
        count += 1

    latest_snap = db.scalars(
        select(TopologySnapshot)
        .where(TopologySnapshot.organization_id == organization_id)
        .order_by(TopologySnapshot.version.desc())
    ).first()
    if latest_snap is not None:
        _upsert_evidence(
            db,
            organization_id=organization_id,
            existing_map=existing,
            domain="topology",
            source_table="topology_snapshots",
            source_id=str(latest_snap.id),
            title=f"Digital Twin Snapshot v{latest_snap.version}",
            summary_text=(
                f"Topology snapshot v{latest_snap.version} spanning {latest_snap.region_scope}: "
                f"{latest_snap.node_count} nodes and {latest_snap.edge_count} edges."
            ),
            structured_facts={
                "version": latest_snap.version,
                "node_count": latest_snap.node_count,
                "edge_count": latest_snap.edge_count,
                "provenance": latest_snap.provenance,
            },
        )
        count += 1

    db.flush()
    return count


def search_tenant_evidence(
    db: Session,
    *,
    organization_id: uuid.UUID,
    query_text: str,
    domain_focus: str | None = None,
    top_k: int = 8,
) -> list[tuple[EvidenceRecord, float]]:
    q_emb = compute_local_feature_embedding(query_text)
    q_terms = {t.lower() for t in (query_text or "").split() if len(t) > 2}

    filters = [EvidenceRecord.organization_id == organization_id]
    if domain_focus and domain_focus.lower() != "all":
        filters.append(EvidenceRecord.domain == domain_focus.lower())
    records = list(db.scalars(select(EvidenceRecord).where(*filters)))

    scored: list[tuple[EvidenceRecord, float]] = []
    for rec in records:
        sim = _cosine_similarity(q_emb, rec.embedding or [])
        hay = f"{rec.title} {rec.summary_text}".lower()
        kw_hits = sum(1 for t in q_terms if t in hay)
        boost = min(0.5, kw_hits * 0.1)
        score = round(sim + boost, 4)
        scored.append((rec, score))

    scored.sort(key=lambda pair: pair[1], reverse=True)
    return scored[:top_k]
