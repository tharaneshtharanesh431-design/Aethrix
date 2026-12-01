from __future__ import annotations

import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class AwsConnectionStatus(StrEnum):
    PENDING_VERIFICATION = "PENDING_VERIFICATION"
    CONNECTED = "CONNECTED"
    ERROR = "ERROR"
    DISCONNECTED = "DISCONNECTED"


class AwsConnection(Base):
    __tablename__ = "aws_connections"
    __table_args__ = (
        UniqueConstraint(
            "organization_id", "aws_account_id", name="uq_aws_connection_org_account"
        ),
        CheckConstraint(
            "aws_account_id ~ '^[0-9]{12}$'",
            name="valid_aws_account_id",
        ),
        CheckConstraint(
            "status IN ('PENDING_VERIFICATION', 'CONNECTED', 'ERROR', 'DISCONNECTED')",
            name="valid_aws_connection_status",
        ),
        Index("ix_aws_connections_org_status", "organization_id", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    organization_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    workspace_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("workspaces.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    aws_account_id: Mapped[str] = mapped_column(String(12), nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role_arn: Mapped[str] = mapped_column(String(256), nullable=False)
    external_id: Mapped[str] = mapped_column(String(128), nullable=False)
    external_id_expires_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    default_region: Mapped[str] = mapped_column(
        String(32), nullable=False, default="us-east-1", server_default="us-east-1"
    )
    regions_enabled: Mapped[list[str]] = mapped_column(
        JSONB, nullable=False, default=lambda: ["us-east-1"], server_default='["us-east-1"]'
    )
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default=AwsConnectionStatus.PENDING_VERIFICATION.value,
        server_default=AwsConnectionStatus.PENDING_VERIFICATION.value,
    )
    caller_arn: Mapped[str | None] = mapped_column(String(256), nullable=True)
    assumed_user_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    encrypted_metadata: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_verified_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_sync_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_error_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    last_error_message: Mapped[str | None] = mapped_column(String(512), nullable=True)
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class AwsOnboardingChallenge(Base):
    __tablename__ = "aws_onboarding_challenges"
    __table_args__ = (
        Index("ix_aws_challenges_org_expires", "organization_id", "expires_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    organization_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    created_by_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    external_id: Mapped[str] = mapped_column(String(128), nullable=False, unique=True)
    suggested_role_name: Mapped[str] = mapped_column(
        String(96), nullable=False, default="ArgyronReadOnlyIntelligenceRole"
    )
    target_account_id: Mapped[str | None] = mapped_column(String(12), nullable=True)
    consumed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
