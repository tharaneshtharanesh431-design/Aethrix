from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict


class FinOpsSyncRequest(BaseModel):
    aws_connection_id: uuid.UUID | None = None
    lookback_days: int = 30


class FinOpsTrendPoint(BaseModel):
    date: date
    unblended_cost_usd: float
    amortized_cost_usd: float


class CostBreakdownItem(BaseModel):
    key: str
    unblended_cost_usd: float
    share_percent: float


class CostAnomalyPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    aws_account_id: str
    anomaly_date: date
    service: str
    region: str
    expected_cost: float
    actual_cost: float
    impact_usd: float
    severity: str
    confidence: float
    evidence: dict[str, Any]
    status: str
    detected_at: datetime


class BudgetRecordPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    aws_account_id: str
    budget_name: str
    budget_type: str
    limit_amount: float
    actual_spend: float
    forecasted_spend: float | None = None
    currency: str
    last_synced_at: datetime


class OptimizationRecommendationPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    resource_ref: str
    category: str
    finding: str
    evidence: dict[str, Any]
    estimated_monthly_savings_usd: float
    savings_disclaimer: str
    confidence: float
    recommendation: str
    risk: str
    status: str
    generated_at: datetime


class RecommendationStatusUpdateRequest(BaseModel):
    status: Literal["OPEN", "REVIEWED", "DISMISSED"]


class FinOpsOverviewResponse(BaseModel):
    organization_id: uuid.UUID
    data_available: bool
    aws_connected: bool
    currency: str = "USD"
    total_spend_usd: float | None = None
    monthly_spend_usd: float | None = None
    budget_utilization_percent: float | None = None
    anomaly_count: int
    open_recommendations_count: int
    estimated_monthly_savings_usd: float | None = None
    daily_trend: list[FinOpsTrendPoint]
    service_breakdown: list[CostBreakdownItem]
    account_breakdown: list[CostBreakdownItem]
    region_breakdown: list[CostBreakdownItem]
    unavailable_reason: str | None = None


class FinOpsForecastResponse(BaseModel):
    organization_id: uuid.UUID
    available: bool
    projected_total_usd: float | None = None
    method: str
    points: list[dict[str, Any]]
    message: str


class FinOpsSyncResponse(BaseModel):
    synced: bool
    connections_processed: int
    records_ingested: int
    anomalies_detected: int
    recommendations_generated: int
    unavailable_reasons: list[str]
