from __future__ import annotations

import re
import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.security import normalize_email
from app.models.organization import OrganizationRole

SLUG_PATTERN = re.compile(r"^[a-z0-9](?:[a-z0-9-]{1,76}[a-z0-9])?$")


class WorkspacePublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_id: uuid.UUID
    name: str
    slug: str
    environment: str
    is_default: bool
    created_at: datetime


class OrganizationSettingsPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    organization_id: uuid.UUID
    default_aws_region: str
    require_mfa_for_admins: bool
    allowed_ip_cidrs: list[str]
    cost_budget_monthly_usd: float | None = None
    retention_days: int
    metadata_json: dict[str, Any]
    updated_at: datetime


class OrganizationPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    slug: str
    owner_user_id: uuid.UUID
    status: str
    created_at: datetime
    updated_at: datetime


class OrganizationSummary(BaseModel):
    organization: OrganizationPublic
    role: str
    permissions: list[str]
    is_active: bool
    workspaces: list[WorkspacePublic]


class OrganizationListResponse(BaseModel):
    active_organization_id: uuid.UUID | None = None
    organizations: list[OrganizationSummary]


class OrganizationDetailResponse(BaseModel):
    organization: OrganizationPublic
    role: str
    permissions: list[str]
    workspaces: list[WorkspacePublic]
    settings: OrganizationSettingsPublic | None = None


class CreateOrganizationRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    slug: str | None = Field(default=None, min_length=3, max_length=80)
    default_workspace_name: str = Field(
        default="Production Cloud Boundary", min_length=2, max_length=120
    )
    default_aws_region: str = Field(default="us-east-1", min_length=4, max_length=32)

    @field_validator("slug")
    @classmethod
    def check_slug(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if not SLUG_PATTERN.match(cleaned):
            raise ValueError(
                "Organization slug must be 3-80 lowercase letters, numbers, or hyphens."
            )
        return cleaned


class UpdateOrganizationRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)


class SwitchOrganizationRequest(BaseModel):
    organization_id: uuid.UUID


class SwitchOrganizationResponse(BaseModel):
    switched: bool
    active_organization_id: uuid.UUID
    organization: OrganizationPublic
    role: str
    permissions: list[str]


class CreateWorkspaceRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    slug: str | None = Field(default=None, min_length=2, max_length=80)
    environment: Literal["production", "staging", "sandbox", "development"] = "production"


class OrganizationSettingsUpdateRequest(BaseModel):
    default_aws_region: str | None = Field(default=None, min_length=4, max_length=32)
    require_mfa_for_admins: bool | None = None
    allowed_ip_cidrs: list[str] | None = None
    cost_budget_monthly_usd: float | None = Field(default=None, ge=0.0)
    retention_days: int | None = Field(default=None, ge=7, le=3650)


class MemberPublic(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    user_id: uuid.UUID
    username: str
    email: str
    role: str
    user_status: str
    joined_at: datetime


class MemberListResponse(BaseModel):
    organization_id: uuid.UUID
    members: list[MemberPublic]


class InviteMemberRequest(BaseModel):
    email: EmailStr
    role: Literal["ADMIN", "ENGINEER", "VIEWER"] = "ENGINEER"

    @field_validator("email")
    @classmethod
    def norm_email(cls, value: EmailStr) -> str:
        return normalize_email(str(value))


class InvitationPublic(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    email: str
    role: str
    status: str
    expires_at: datetime
    accepted_at: datetime | None = None
    created_at: datetime
    development_preview_token: str | None = None


class InvitationListResponse(BaseModel):
    organization_id: uuid.UUID
    invitations: list[InvitationPublic]


class AcceptInvitationRequest(BaseModel):
    token: str = Field(..., min_length=12, max_length=512)


class AcceptInvitationResponse(BaseModel):
    accepted: bool
    organization: OrganizationPublic
    role: str
    message: str


class UpdateMemberRoleRequest(BaseModel):
    role: OrganizationRole


class TransferOwnershipRequest(BaseModel):
    target_user_id: uuid.UUID


class AuditLogPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_id: uuid.UUID
    actor_user_id: uuid.UUID | None = None
    action: str
    resource_type: str
    resource_id: str | None = None
    ip_address: str | None = None
    details: dict[str, Any]
    created_at: datetime


class AuditLogListResponse(BaseModel):
    organization_id: uuid.UUID
    total: int
    items: list[AuditLogPublic]
