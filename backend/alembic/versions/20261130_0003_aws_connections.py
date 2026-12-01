"""AWS STS cross-account connections and onboarding challenges with RLS.

Revision ID: 20261130_0003
Revises: 20261130_0002
Create Date: 2026-11-30 14:40:00
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "20261130_0003"
down_revision: Union[str, Sequence[str], None] = "20261130_0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

RLS_TABLES = ("aws_connections", "aws_onboarding_challenges")


def upgrade() -> None:
    op.create_table(
        "aws_connections",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("workspace_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("aws_account_id", sa.String(length=12), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False),
        sa.Column("role_arn", sa.String(length=256), nullable=False),
        sa.Column("external_id", sa.String(length=128), nullable=False),
        sa.Column("external_id_expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("default_region", sa.String(length=32), server_default="us-east-1", nullable=False),
        sa.Column("regions_enabled", postgresql.JSONB(astext_type=sa.Text()), server_default='["us-east-1"]', nullable=False),
        sa.Column("status", sa.String(length=32), server_default="PENDING_VERIFICATION", nullable=False),
        sa.Column("caller_arn", sa.String(length=256), nullable=True),
        sa.Column("assumed_user_id", sa.String(length=128), nullable=True),
        sa.Column("encrypted_metadata", sa.Text(), nullable=True),
        sa.Column("last_verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_sync_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_error_code", sa.String(length=64), nullable=True),
        sa.Column("last_error_message", sa.String(length=512), nullable=True),
        sa.Column("created_by_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("aws_account_id ~ '^[0-9]{12}$'", name=op.f("ck_aws_connections_valid_aws_account_id")),
        sa.CheckConstraint(
            "status IN ('PENDING_VERIFICATION', 'CONNECTED', 'ERROR', 'DISCONNECTED')",
            name=op.f("ck_aws_connections_valid_aws_connection_status"),
        ),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], name=op.f("fk_aws_connections_created_by_user_id_users"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_aws_connections_organization_id_organizations"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], name=op.f("fk_aws_connections_workspace_id_workspaces"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_aws_connections")),
        sa.UniqueConstraint("organization_id", "aws_account_id", name="uq_aws_connection_org_account"),
    )
    op.create_index("ix_aws_connections_org_status", "aws_connections", ["organization_id", "status"], unique=False)
    op.create_index(op.f("ix_aws_connections_organization_id"), "aws_connections", ["organization_id"], unique=False)
    op.create_index(op.f("ix_aws_connections_workspace_id"), "aws_connections", ["workspace_id"], unique=False)

    op.create_table(
        "aws_onboarding_challenges",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("created_by_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("external_id", sa.String(length=128), nullable=False),
        sa.Column("suggested_role_name", sa.String(length=96), nullable=False),
        sa.Column("target_account_id", sa.String(length=12), nullable=True),
        sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], name=op.f("fk_aws_onboarding_challenges_created_by_user_id_users"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_aws_onboarding_challenges_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_aws_onboarding_challenges")),
        sa.UniqueConstraint("external_id", name=op.f("uq_aws_onboarding_challenges_external_id")),
    )
    op.create_index("ix_aws_challenges_org_expires", "aws_onboarding_challenges", ["organization_id", "expires_at"], unique=False)
    op.create_index(op.f("ix_aws_onboarding_challenges_organization_id"), "aws_onboarding_challenges", ["organization_id"], unique=False)

    for tbl in RLS_TABLES:
        op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY")
        op.execute(
            f"CREATE POLICY tenant_isolation_{tbl} ON {tbl} "
            f"USING (organization_id = NULLIF(current_setting('app.current_organization_id', true), '')::uuid)"
        )


def downgrade() -> None:
    for tbl in RLS_TABLES:
        op.execute(f"DROP POLICY IF EXISTS tenant_isolation_{tbl} ON {tbl}")
        op.execute(f"ALTER TABLE {tbl} DISABLE ROW LEVEL SECURITY")
    op.drop_table("aws_onboarding_challenges")
    op.drop_table("aws_connections")
