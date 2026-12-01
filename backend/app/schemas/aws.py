from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class AwsChallengeCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    target_account_id: str | None = Field(default=None, pattern=r"^\d{12}$")
    suggested_role_name: str = Field(
        default="ArgyronReadOnlyIntelligenceRole", min_length=3, max_length=96
    )


class AwsOnboardingChallengeResponse(BaseModel):
    challenge_id: uuid.UUID
    organization_id: uuid.UUID
    external_id: str
    suggested_role_name: str
    target_account_id: str | None = None
    expires_at: datetime
    trust_policy: dict[str, Any]
    permissions_policy: dict[str, Any]


class AwsConnectionCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: str = Field(..., min_length=2, max_length=120)
    aws_account_id: str = Field(..., min_length=12, max_length=12)
    role_arn: str = Field(..., min_length=20, max_length=256)
    external_id: str = Field(..., min_length=16, max_length=128)
    default_region: str = Field(default="us-east-1", min_length=4, max_length=32)
    regions_enabled: list[str] = Field(default_factory=lambda: ["us-east-1"], min_length=1)
    workspace_id: uuid.UUID | None = None


class AwsConnectionReconnectRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role_arn: str | None = Field(default=None, min_length=20, max_length=256)
    default_region: str | None = Field(default=None, min_length=4, max_length=32)
    regions_enabled: list[str] | None = None


class AwsConnectionPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_id: uuid.UUID
    workspace_id: uuid.UUID | None = None
    aws_account_id: str
    display_name: str
    role_arn: str
    external_id: str
    default_region: str
    regions_enabled: list[str]
    status: str
    caller_arn: str | None = None
    last_verified_at: datetime | None = None
    last_sync_at: datetime | None = None
    last_error_code: str | None = None
    last_error_message: str | None = None
    created_at: datetime
    updated_at: datetime


class AwsConnectionListResponse(BaseModel):
    organization_id: uuid.UUID
    connected_count: int
    connections: list[AwsConnectionPublic]


class AwsExternalIdRotateResponse(BaseModel):
    connection: AwsConnectionPublic
    new_external_id: str
    trust_policy: dict[str, Any]
    message: str
