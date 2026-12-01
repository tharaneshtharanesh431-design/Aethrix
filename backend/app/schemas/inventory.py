from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class DiscoverySyncRequest(BaseModel):
    aws_connection_id: uuid.UUID | None = None


class DiscoveryRunPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_id: uuid.UUID
    aws_connection_id: uuid.UUID
    status: str
    regions_scanned: list[str]
    resources_discovered: int
    resources_created: int
    resources_updated: int
    resources_removed: int
    partial_errors: list[dict[str, Any]]
    started_at: datetime
    completed_at: datetime | None = None


class AwsResourcePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_id: uuid.UUID
    aws_connection_id: uuid.UUID
    aws_account_id: str
    region: str
    resource_id: str
    resource_arn: str | None = None
    resource_type: str
    resource_name: str
    tags: dict[str, str]
    configuration: dict[str, Any]
    status: str
    discovered_at: datetime
    last_observed_at: datetime


class ResourceRelationshipPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    source_resource_id: str
    target_resource_id: str
    relation_type: str
    metadata_json: dict[str, Any]
    last_observed_at: datetime


class ResourceHistoryPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    change_type: str
    previous_hash: str | None = None
    new_hash: str
    diff_summary: str | None = None
    observed_at: datetime


class ResourceDetailResponse(BaseModel):
    resource: AwsResourcePublic
    relationships: list[ResourceRelationshipPublic]
    history: list[ResourceHistoryPublic]


class ResourceListResponse(BaseModel):
    organization_id: uuid.UUID
    total: int
    items: list[AwsResourcePublic]


class InventorySummaryResponse(BaseModel):
    organization_id: uuid.UUID
    aws_connected: bool
    connected_accounts_count: int
    total_resources: int
    by_type: dict[str, int]
    by_region: dict[str, int]
    last_sync_at: datetime | None = None
    message: str


class DiscoverySyncResponse(BaseModel):
    queued: bool
    runs: list[DiscoveryRunPublic]
    message: str
