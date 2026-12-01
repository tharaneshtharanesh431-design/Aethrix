from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class TopologySyncRequest(BaseModel):
    aws_connection_id: uuid.UUID | None = None


class TopologySnapshotPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    version: int
    region_scope: str
    node_count: int
    edge_count: int
    provenance: dict[str, Any]
    discovered_at: datetime


class TopologyNodePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    node_key: str
    aws_account_id: str
    region: str
    resource_type: str
    label: str
    layer: str
    status: str
    position_x: float
    position_y: float
    metadata_json: dict[str, Any]


class TopologyEdgePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    source_node_key: str
    target_node_key: str
    relation: str
    metadata_json: dict[str, Any]


class TopologyGraphResponse(BaseModel):
    organization_id: uuid.UUID
    aws_connected: bool
    data_available: bool
    snapshot: TopologySnapshotPublic | None = None
    nodes: list[TopologyNodePublic]
    edges: list[TopologyEdgePublic]
    message: str


class DependencyTraceResponse(BaseModel):
    node_key: str
    upstream: list[str]
    downstream: list[str]


class BlastRadiusTraceResponse(BaseModel):
    node_key: str
    impacted_node_keys: list[str]
    impact_count: int
