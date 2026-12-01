from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict


class ReliabilitySyncRequest(BaseModel):
    aws_connection_id: uuid.UUID | None = None


class TelemetryMetricPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    resource_id: str
    region: str
    namespace: str
    metric_name: str
    dimensions: dict[str, Any]
    statistic: str
    value: float
    unit: str
    collected_at: datetime


class CloudAlarmPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    alarm_name: str
    alarm_arn: str | None
    region: str
    namespace: str | None
    metric_name: str | None
    state_value: str
    state_reason: str | None
    threshold: float | None
    comparison_operator: str | None
    dimensions: dict[str, Any]
    last_observed_at: datetime


class IncidentPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    severity: str
    status: str
    affected_service: str
    affected_resource_id: str | None
    root_cause_summary: str
    correlation_evidence: dict[str, Any]
    started_at: datetime
    resolved_at: datetime | None


class IncidentStatusUpdate(BaseModel):
    status: Literal["OPEN", "ACKNOWLEDGED", "RESOLVED"]


class ServiceDependencyPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    source_service: str
    target_service: str
    source_resource_id: str
    target_resource_id: str
    protocol: str
    dependency_type: str
    evidence: dict[str, Any]
    last_observed_at: datetime


class ReliabilityOverviewResponse(BaseModel):
    organization_id: uuid.UUID
    aws_connected: bool
    data_available: bool
    alarm_count: int
    active_alarms_count: int
    open_incidents_count: int
    dependency_count: int
    metrics_datapoints_count: int
    avg_cpu_percent: float | None = None
    latest_metrics: list[TelemetryMetricPublic]
    message: str
