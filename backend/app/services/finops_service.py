from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import date, timedelta
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import utc_now
from app.db.session import SessionLocal, set_rls_organization_context
from app.integrations.aws.finops import AwsFinOpsAdapter
from app.intelligence.finops.analyzer import (
    derive_resource_optimization_recommendations,
    detect_statistical_cost_anomalies,
    forecast_monthly_spend,
)
from app.models.aws import AwsConnection, AwsConnectionStatus
from app.models.finops import (
    BudgetRecord,
    CostAnomaly,
    CostRecord,
    OptimizationRecommendation,
)
from app.models.inventory import AwsResource
from app.schemas.finops import (
    BudgetRecordPublic,
    CostAnomalyPublic,
    CostBreakdownItem,
    FinOpsForecastResponse,
    FinOpsOverviewResponse,
    FinOpsSyncResponse,
    FinOpsTrendPoint,
    OptimizationRecommendationPublic,
)
from app.services.auth_service import AuthServiceError
from app.services.org_service import record_audit_log


def sync_finops_for_organization(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    settings: Settings,
    aws_connection_id: uuid.UUID | None = None,
    lookback_days: int = 30,
    adapter: AwsFinOpsAdapter | None = None,
) -> FinOpsSyncResponse:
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
            "Connect an AWS account before synchronizing FinOps telemetry.",
        )

    finops_adapter = adapter or AwsFinOpsAdapter(settings)
    total_ingested = 0
    total_anomalies = 0
    total_recs = 0
    unavailable_reasons: list[str] = []

    for conn in connections:
        out = finops_adapter.fetch_cost_data(
            aws_account_id=conn.aws_account_id,
            role_arn=conn.role_arn,
            external_id=conn.external_id,
            default_region=conn.default_region,
            lookback_days=lookback_days,
        )
        if out.unavailable_reason:
            unavailable_reasons.append(f"{conn.aws_account_id}: {out.unavailable_reason}")

        if out.cost_records:
            min_date = min(r.period_date for r in out.cost_records)
            db.execute(
                delete(CostRecord).where(
                    CostRecord.organization_id == organization_id,
                    CostRecord.aws_connection_id == conn.id,
                    CostRecord.period_date >= min_date,
                )
            )
            serialized_rows: list[dict[str, Any]] = []
            for pt in out.cost_records:
                db.add(
                    CostRecord(
                        organization_id=organization_id,
                        aws_connection_id=conn.id,
                        aws_account_id=conn.aws_account_id,
                        period_date=pt.period_date,
                        granularity=pt.granularity,
                        service=pt.service,
                        region=pt.region,
                        tag_key=pt.tag_key,
                        tag_value=pt.tag_value,
                        unblended_cost=pt.unblended_cost,
                        amortized_cost=pt.amortized_cost,
                        usage_quantity=pt.usage_quantity,
                        usage_unit=pt.usage_unit,
                        currency=pt.currency,
                    )
                )
                serialized_rows.append(
                    {
                        "aws_connection_id": conn.id,
                        "aws_account_id": conn.aws_account_id,
                        "period_date": pt.period_date,
                        "service": pt.service,
                        "region": pt.region,
                        "unblended_cost": pt.unblended_cost,
                    }
                )
                total_ingested += 1

            stat_anomalies = detect_statistical_cost_anomalies(serialized_rows)
            for a in stat_anomalies:
                db.add(
                    CostAnomaly(
                        organization_id=organization_id,
                        aws_connection_id=a["aws_connection_id"],
                        aws_account_id=a["aws_account_id"],
                        anomaly_date=a["anomaly_date"],
                        service=a["service"],
                        region=a["region"],
                        expected_cost=a["expected_cost"],
                        actual_cost=a["actual_cost"],
                        impact_usd=a["impact_usd"],
                        severity=a["severity"],
                        confidence=a["confidence"],
                        evidence=a["evidence"],
                    )
                )
                total_anomalies += 1

        if out.budgets:
            db.execute(
                delete(BudgetRecord).where(
                    BudgetRecord.organization_id == organization_id,
                    BudgetRecord.aws_connection_id == conn.id,
                )
            )
            for b in out.budgets:
                db.add(
                    BudgetRecord(
                        organization_id=organization_id,
                        aws_connection_id=conn.id,
                        aws_account_id=conn.aws_account_id,
                        budget_name=b.budget_name,
                        budget_type=b.budget_type,
                        limit_amount=b.limit_amount,
                        actual_spend=b.actual_spend,
                        forecasted_spend=b.forecasted_spend,
                        currency=b.currency,
                        last_synced_at=utc_now(),
                    )
                )

        # Resource-driven optimization recommendations from real inventory
        resources = list(
            db.scalars(
                select(AwsResource).where(
                    AwsResource.organization_id == organization_id,
                    AwsResource.aws_connection_id == conn.id,
                )
            )
        )
        db.execute(
            delete(OptimizationRecommendation).where(
                OptimizationRecommendation.organization_id == organization_id,
                OptimizationRecommendation.aws_connection_id == conn.id,
                OptimizationRecommendation.status == "OPEN",
            )
        )
        for rec in derive_resource_optimization_recommendations(resources):
            db.add(
                OptimizationRecommendation(
                    organization_id=organization_id,
                    aws_connection_id=rec["aws_connection_id"],
                    aws_resource_id=rec["aws_resource_id"],
                    resource_ref=rec["resource_ref"],
                    category=rec["category"],
                    finding=rec["finding"],
                    evidence=rec["evidence"],
                    estimated_monthly_savings_usd=rec["estimated_monthly_savings_usd"],
                    confidence=rec["confidence"],
                    recommendation=rec["recommendation"],
                    risk=rec["risk"],
                )
            )
            total_recs += 1

    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="finops.sync_completed",
        resource_type="finops",
        details={
            "records_ingested": total_ingested,
            "anomalies_detected": total_anomalies,
            "recommendations_generated": total_recs,
        },
    )
    db.commit()
    return FinOpsSyncResponse(
        synced=True,
        connections_processed=len(connections),
        records_ingested=total_ingested,
        anomalies_detected=total_anomalies,
        recommendations_generated=total_recs,
        unavailable_reasons=unavailable_reasons,
    )


def run_finops_sync_in_background(
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID | None,
    aws_connection_id: uuid.UUID | None,
    lookback_days: int,
    settings: Settings,
) -> None:
    with SessionLocal() as db:
        sync_finops_for_organization(
            db,
            organization_id=organization_id,
            actor_user_id=actor_user_id,
            settings=settings,
            aws_connection_id=aws_connection_id,
            lookback_days=lookback_days,
        )


def _breakdown(mapping: dict[str, float], total: float) -> list[CostBreakdownItem]:
    items = sorted(mapping.items(), key=lambda kv: kv[1], reverse=True)
    return [
        CostBreakdownItem(
            key=k,
            unblended_cost_usd=round(v, 2),
            share_percent=round((v / total * 100.0) if total > 0 else 0.0, 2),
        )
        for k, v in items
    ]


def get_finops_overview(
    db: Session,
    *,
    organization_id: uuid.UUID,
    days: int = 30,
) -> FinOpsOverviewResponse:
    aws_connected = (
        db.scalar(
            select(func.count(AwsConnection.id)).where(
                AwsConnection.organization_id == organization_id,
                AwsConnection.status == AwsConnectionStatus.CONNECTED.value,
            )
        )
        or 0
    ) > 0

    cutoff = date.today() - timedelta(days=days)
    records = list(
        db.scalars(
            select(CostRecord).where(
                CostRecord.organization_id == organization_id,
                CostRecord.period_date >= cutoff,
            )
        )
    )
    anomaly_count = int(
        db.scalar(
            select(func.count(CostAnomaly.id)).where(
                CostAnomaly.organization_id == organization_id,
                CostAnomaly.status == "OPEN",
            )
        )
        or 0
    )
    open_recs = list(
        db.scalars(
            select(OptimizationRecommendation).where(
                OptimizationRecommendation.organization_id == organization_id,
                OptimizationRecommendation.status == "OPEN",
            )
        )
    )

    if not records:
        return FinOpsOverviewResponse(
            organization_id=organization_id,
            data_available=False,
            aws_connected=aws_connected,
            total_spend_usd=None,
            monthly_spend_usd=None,
            budget_utilization_percent=None,
            anomaly_count=anomaly_count,
            open_recommendations_count=len(open_recs),
            estimated_monthly_savings_usd=(
                round(sum(r.estimated_monthly_savings_usd for r in open_recs), 2)
                if open_recs
                else None
            ),
            daily_trend=[],
            service_breakdown=[],
            account_breakdown=[],
            region_breakdown=[],
            unavailable_reason=(
                "Cost Explorer data not yet synchronized for connected account."
                if aws_connected
                else "AWS account not connected. Connect an IAM role to ingest Cost Explorer billing data."
            ),
        )

    by_date: dict[date, list[float]] = defaultdict(lambda: [0.0, 0.0])
    by_service: dict[str, float] = defaultdict(float)
    by_account: dict[str, float] = defaultdict(float)
    by_region: dict[str, float] = defaultdict(float)
    total_spend = 0.0

    for r in records:
        u = float(r.unblended_cost)
        a = float(r.amortized_cost)
        total_spend += u
        by_date[r.period_date][0] += u
        by_date[r.period_date][1] += a
        by_service[r.service] += u
        by_account[r.aws_account_id] += u
        by_region[r.region] += u

    budgets = list(
        db.scalars(select(BudgetRecord).where(BudgetRecord.organization_id == organization_id))
    )
    budget_util: float | None = None
    if budgets:
        limit_sum = sum(b.limit_amount for b in budgets if b.limit_amount > 0)
        actual_sum = sum(b.actual_spend for b in budgets)
        if limit_sum > 0:
            budget_util = round(actual_sum / limit_sum * 100.0, 2)

    trend = [
        FinOpsTrendPoint(
            date=d,
            unblended_cost_usd=round(vals[0], 2),
            amortized_cost_usd=round(vals[1], 2),
        )
        for d, vals in sorted(by_date.items(), key=lambda kv: kv[0])
    ]

    return FinOpsOverviewResponse(
        organization_id=organization_id,
        data_available=True,
        aws_connected=aws_connected,
        total_spend_usd=round(total_spend, 2),
        monthly_spend_usd=round(total_spend, 2),
        budget_utilization_percent=budget_util,
        anomaly_count=anomaly_count,
        open_recommendations_count=len(open_recs),
        estimated_monthly_savings_usd=(
            round(sum(r.estimated_monthly_savings_usd for r in open_recs), 2)
            if open_recs
            else 0.0
        ),
        daily_trend=trend,
        service_breakdown=_breakdown(by_service, total_spend),
        account_breakdown=_breakdown(by_account, total_spend),
        region_breakdown=_breakdown(by_region, total_spend),
    )


def get_finops_forecast(
    db: Session,
    *,
    organization_id: uuid.UUID,
) -> FinOpsForecastResponse:
    rows = db.execute(
        select(CostRecord.period_date, func.sum(CostRecord.unblended_cost))
        .where(CostRecord.organization_id == organization_id)
        .group_by(CostRecord.period_date)
        .order_by(CostRecord.period_date.asc())
    ).all()
    daily_totals = [(r[0], float(r[1])) for r in rows]
    res = forecast_monthly_spend(daily_totals)
    return FinOpsForecastResponse(organization_id=organization_id, **res)


def list_cost_anomalies(db: Session, *, organization_id: uuid.UUID) -> list[CostAnomalyPublic]:
    rows = list(
        db.scalars(
            select(CostAnomaly)
            .where(CostAnomaly.organization_id == organization_id)
            .order_by(CostAnomaly.anomaly_date.desc(), CostAnomaly.impact_usd.desc())
        )
    )
    return [CostAnomalyPublic.model_validate(r) for r in rows]


def list_budgets(db: Session, *, organization_id: uuid.UUID) -> list[BudgetRecordPublic]:
    rows = list(
        db.scalars(select(BudgetRecord).where(BudgetRecord.organization_id == organization_id))
    )
    return [BudgetRecordPublic.model_validate(r) for r in rows]


def list_recommendations(
    db: Session, *, organization_id: uuid.UUID
) -> list[OptimizationRecommendationPublic]:
    rows = list(
        db.scalars(
            select(OptimizationRecommendation)
            .where(OptimizationRecommendation.organization_id == organization_id)
            .order_by(OptimizationRecommendation.estimated_monthly_savings_usd.desc())
        )
    )
    return [OptimizationRecommendationPublic.model_validate(r) for r in rows]


def update_recommendation_status(
    db: Session,
    *,
    organization_id: uuid.UUID,
    recommendation_id: uuid.UUID,
    new_status: str,
) -> OptimizationRecommendationPublic:
    rec = db.scalar(
        select(OptimizationRecommendation).where(
            OptimizationRecommendation.id == recommendation_id,
            OptimizationRecommendation.organization_id == organization_id,
        )
    )
    if rec is None:
        raise AuthServiceError(404, "RECOMMENDATION_NOT_FOUND", "Optimization recommendation not found.")
    rec.status = new_status
    db.commit()
    db.refresh(rec)
    return OptimizationRecommendationPublic.model_validate(rec)
