from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class InvestigatorStatusResponse(BaseModel):
    configured: bool
    provider: str
    model: str
    evidence_count: int
    pgvector_enabled: bool
    message: str


class EvidenceRecordPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    domain: str
    source_table: str
    source_id: str
    title: str
    summary_text: str
    structured_facts: dict[str, Any]
    updated_at: datetime


class InvestigationSessionCreate(BaseModel):
    title: str = Field(min_length=2, max_length=256)
    domain_focus: str | None = Field(default=None, max_length=32)


class InvestigationMessageCreate(BaseModel):
    prompt: str = Field(min_length=2, max_length=4000)
    domain_focus: str | None = Field(default=None, max_length=32)


class InvestigationMessagePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    session_id: uuid.UUID
    role: str
    content: str
    verified_facts: list[dict[str, Any]]
    explanations: list[dict[str, Any]]
    recommendations: list[dict[str, Any]]
    unverified_hypotheses: list[dict[str, Any]]
    cited_evidence_ids: list[str]
    model_name: str | None
    prompt_version: str | None
    token_usage: dict[str, Any]
    created_at: datetime


class InvestigationSessionPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    domain_focus: str | None
    status: str
    created_at: datetime
    updated_at: datetime


class InvestigationSessionDetailResponse(BaseModel):
    session: InvestigationSessionPublic
    messages: list[InvestigationMessagePublic]
