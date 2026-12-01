from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class PlatformEventPublic(BaseModel):
    id: uuid.UUID
    domain: str
    event_type: str
    severity: str
    resource_type: str | None = None
    resource_id: str | None = None
    title: str
    details: dict[str, Any]
    source: Literal["platform_event", "audit_log"]
    occurred_at: datetime


class BackgroundJobCreate(BaseModel):
    job_type: Literal[
        "aws_discovery",
        "finops_sync",
        "security_sync",
        "sre_sync",
        "twin_sync",
        "ai_index",
    ]
    aws_connection_id: uuid.UUID | None = None
    idempotency_key: str | None = Field(default=None, max_length=128)


class BackgroundJobPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    job_type: str
    status: str
    celery_task_id: str | None
    idempotency_key: str | None
    attempts: int
    max_attempts: int
    payload: dict[str, Any]
    result: dict[str, Any]
    error_message: str | None
    queued_at: datetime
    started_at: datetime | None
    completed_at: datetime | None


class SubscriptionPlanPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    name: str
    monthly_price_usd: float
    included_resources_limit: int
    included_ai_tokens: int
    features: dict[str, Any]


class OrganizationSubscriptionPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    plan_id: uuid.UUID
    status: str
    payment_provider: str
    current_period_start: datetime
    current_period_end: datetime


class InvoicePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    invoice_number: str
    status: str
    currency: str
    amount_usd: float
    period_start: datetime
    period_end: datetime
    line_items: list[dict[str, Any]]
    issued_at: datetime


class UsageRecordPublic(BaseModel):
    metric_name: str
    quantity: float
    unit: str
    included_limit: float | None = None


class BillingOverviewResponse(BaseModel):
    organization_id: uuid.UUID
    payment_provider_configured: bool
    payment_provider: str
    plan: SubscriptionPlanPublic
    subscription: OrganizationSubscriptionPublic
    usage: list[UsageRecordPublic]
    invoices: list[InvoicePublic]
    message: str


class PlanChangeRequest(BaseModel):
    plan_code: Literal["starter", "enterprise", "sovereign"]
