from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict


class SecuritySyncRequest(BaseModel):
    aws_connection_id: uuid.UUID | None = None


class SecurityFindingPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    finding_key: str
    resource_id: str
    resource_type: str
    region: str
    severity: str
    category: str
    title: str
    description: str
    evidence: dict[str, Any]
    source_service: str
    compliance_status: str
    blast_radius_score: float
    blast_radius_resources: list[str]
    first_observed_at: datetime
    last_observed_at: datetime
    status: str
    recommended_action: str


class SecurityFindingStatusUpdate(BaseModel):
    status: Literal["OPEN", "SUPPRESSED", "RESOLVED"]


class SecurityOverviewResponse(BaseModel):
    organization_id: uuid.UUID
    aws_connected: bool
    assessed_resources_count: int
    open_findings_count: int
    critical_count: int
    high_count: int
    medium_count: int
    low_count: int
    posture_score: float | None = None
    severity_breakdown: dict[str, int]
    category_breakdown: dict[str, int]
    message: str


class BlastRadiusEntry(BaseModel):
    finding_id: uuid.UUID
    resource_id: str
    resource_type: str
    severity: str
    blast_radius_score: float
    impacted_resources: list[str]
    recommended_action: str
