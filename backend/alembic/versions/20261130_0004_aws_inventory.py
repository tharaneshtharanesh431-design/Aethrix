"""AWS discovery runs, normalized inventory resources, relationships, history & RLS.

Revision ID: 20261130_0004
Revises: 20261130_0003
Create Date: 2026-11-30 14:46:00
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "20261130_0004"
down_revision: Union[str, Sequence[str], None] = "20261130_0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

RLS_TABLES = (
    "aws_discovery_runs",
    "aws_resources",
    "aws_resource_relationships",
    "aws_resource_history",
)


def upgrade() -> None:
    op.create_table(
        "aws_discovery_runs",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("triggered_by_user_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("status", sa.String(length=32), server_default="QUEUED", nullable=False),
        sa.Column("regions_scanned", postgresql.JSONB(astext_type=sa.Text()), server_default="[]", nullable=False),
        sa.Column("resources_discovered", sa.Integer(), server_default="0", nullable=False),
        sa.Column("resources_created", sa.Integer(), server_default="0", nullable=False),
        sa.Column("resources_updated", sa.Integer(), server_default="0", nullable=False),
        sa.Column("resources_removed", sa.Integer(), server_default="0", nullable=False),
        sa.Column("partial_errors", postgresql.JSONB(astext_type=sa.Text()), server_default="[]", nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_aws_discovery_runs_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_aws_discovery_runs_organization_id_organizations"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["triggered_by_user_id"], ["users.id"], name=op.f("fk_aws_discovery_runs_triggered_by_user_id_users"), ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_aws_discovery_runs")),
    )
    op.create_index("ix_aws_discovery_runs_org_started", "aws_discovery_runs", ["organization_id", "started_at"], unique=False)
    op.create_index(op.f("ix_aws_discovery_runs_aws_connection_id"), "aws_discovery_runs", ["aws_connection_id"], unique=False)
    op.create_index(op.f("ix_aws_discovery_runs_organization_id"), "aws_discovery_runs", ["organization_id"], unique=False)

    op.create_table(
        "aws_resources",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_account_id", sa.String(length=12), nullable=False),
        sa.Column("region", sa.String(length=32), nullable=False),
        sa.Column("resource_id", sa.String(length=256), nullable=False),
        sa.Column("resource_arn", sa.String(length=512), nullable=True),
        sa.Column("resource_type", sa.String(length=64), nullable=False),
        sa.Column("resource_name", sa.String(length=256), nullable=False),
        sa.Column("tags", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.Column("configuration", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.Column("status", sa.String(length=32), server_default="ACTIVE", nullable=False),
        sa.Column("change_hash", sa.String(length=64), nullable=False),
        sa.Column("discovered_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("last_observed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_aws_resources_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_aws_resources_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_aws_resources")),
        sa.UniqueConstraint("aws_connection_id", "region", "resource_type", "resource_id", name="uq_aws_resource_unique"),
    )
    op.create_index("ix_aws_resources_org_status", "aws_resources", ["organization_id", "status"], unique=False)
    op.create_index("ix_aws_resources_org_type_region", "aws_resources", ["organization_id", "resource_type", "region"], unique=False)
    op.create_index(op.f("ix_aws_resources_aws_account_id"), "aws_resources", ["aws_account_id"], unique=False)
    op.create_index(op.f("ix_aws_resources_aws_connection_id"), "aws_resources", ["aws_connection_id"], unique=False)
    op.create_index(op.f("ix_aws_resources_organization_id"), "aws_resources", ["organization_id"], unique=False)
    op.create_index(op.f("ix_aws_resources_region"), "aws_resources", ["region"], unique=False)
    op.create_index(op.f("ix_aws_resources_resource_arn"), "aws_resources", ["resource_arn"], unique=False)
    op.create_index(op.f("ix_aws_resources_resource_id"), "aws_resources", ["resource_id"], unique=False)
    op.create_index(op.f("ix_aws_resources_resource_type"), "aws_resources", ["resource_type"], unique=False)

    op.create_table(
        "aws_resource_relationships",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_resource_id", sa.String(length=256), nullable=False),
        sa.Column("target_resource_id", sa.String(length=256), nullable=False),
        sa.Column("relation_type", sa.String(length=64), nullable=False),
        sa.Column("metadata_json", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.Column("last_observed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_aws_resource_relationships_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_aws_resource_relationships_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_aws_resource_relationships")),
        sa.UniqueConstraint("aws_connection_id", "source_resource_id", "target_resource_id", "relation_type", name="uq_aws_resource_rel"),
    )
    op.create_index("ix_aws_rel_org_source", "aws_resource_relationships", ["organization_id", "source_resource_id"], unique=False)
    op.create_index(op.f("ix_aws_resource_relationships_aws_connection_id"), "aws_resource_relationships", ["aws_connection_id"], unique=False)
    op.create_index(op.f("ix_aws_resource_relationships_organization_id"), "aws_resource_relationships", ["organization_id"], unique=False)

    op.create_table(
        "aws_resource_history",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_resource_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("discovery_run_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("change_type", sa.String(length=32), nullable=False),
        sa.Column("previous_hash", sa.String(length=64), nullable=True),
        sa.Column("new_hash", sa.String(length=64), nullable=False),
        sa.Column("diff_summary", sa.Text(), nullable=True),
        sa.Column("observed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["aws_resource_id"], ["aws_resources.id"], name=op.f("fk_aws_resource_history_aws_resource_id_aws_resources"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["discovery_run_id"], ["aws_discovery_runs.id"], name=op.f("fk_aws_resource_history_discovery_run_id_aws_discovery_runs"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_aws_resource_history_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_aws_resource_history")),
    )
    op.create_index("ix_aws_res_history_org_observed", "aws_resource_history", ["organization_id", "observed_at"], unique=False)
    op.create_index(op.f("ix_aws_resource_history_aws_resource_id"), "aws_resource_history", ["aws_resource_id"], unique=False)
    op.create_index(op.f("ix_aws_resource_history_organization_id"), "aws_resource_history", ["organization_id"], unique=False)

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
    op.drop_table("aws_resource_history")
    op.drop_table("aws_resource_relationships")
    op.drop_table("aws_resources")
    op.drop_table("aws_discovery_runs")
