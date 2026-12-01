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
from app.schemas.finops import (
    BudgetRecordPublic,
    CostAnomalyPublic,
    FinOpsForecastResponse,
    FinOpsOverviewResponse,
    FinOpsSyncRequest,
    OptimizationRecommendationPublic,
    RecommendationStatusUpdateRequest,
)
from app.services.auth_service import AuthServiceError
from app.services.finops_service import (
    get_finops_forecast,
    get_finops_overview,
    list_budgets,
    list_cost_anomalies,
    list_recommendations,
    run_finops_sync_in_background,
    update_recommendation_status,
)

router = APIRouter(prefix="/api/v1/finops", tags=["FinOps Intelligence"])


@router.get("/overview", response_model=FinOpsOverviewResponse)
def finops_overview(
    days: int = Query(default=30, ge=1, le=365),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> FinOpsOverviewResponse:
    return get_finops_overview(db, organization_id=tenant.organization.id, days=days)


@router.get("/forecast", response_model=FinOpsForecastResponse)
def finops_forecast(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> FinOpsForecastResponse:
    return get_finops_forecast(db, organization_id=tenant.organization.id)


@router.get("/anomalies", response_model=list[CostAnomalyPublic])
def finops_anomalies(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[CostAnomalyPublic]:
    return list_cost_anomalies(db, organization_id=tenant.organization.id)


@router.get("/budgets", response_model=list[BudgetRecordPublic])
def finops_budgets(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[BudgetRecordPublic]:
    return list_budgets(db, organization_id=tenant.organization.id)


@router.get("/recommendations", response_model=list[OptimizationRecommendationPublic])
def finops_recommendations(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[OptimizationRecommendationPublic]:
    return list_recommendations(db, organization_id=tenant.organization.id)


@router.patch("/recommendations/{recommendation_id}", response_model=OptimizationRecommendationPublic)
def patch_finops_recommendation(
    recommendation_id: uuid.UUID,
    payload: RecommendationStatusUpdateRequest,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> OptimizationRecommendationPublic:
    return update_recommendation_status(
        db,
        organization_id=tenant.organization.id,
        recommendation_id=recommendation_id,
        new_status=payload.status,
    )


@router.post("/sync", status_code=status.HTTP_202_ACCEPTED)
def sync_finops(
    background_tasks: BackgroundTasks,
    payload: FinOpsSyncRequest | None = None,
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
            "Connect an AWS account before synchronizing FinOps billing data.",
        )

    lookback = payload.lookback_days if payload else 30
    conn_id = payload.aws_connection_id if payload else None
    background_tasks.add_task(
        run_finops_sync_in_background,
        tenant.organization.id,
        tenant.user.id,
        conn_id,
        lookback,
        settings,
    )
    return {"queued": True, "message": "Queued asynchronous FinOps Cost Explorer synchronization."}
