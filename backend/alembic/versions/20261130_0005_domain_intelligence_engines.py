"""FinOps, Cloud Security, SRE Reliability & Digital Twin schema with RLS.

Revision ID: 20261130_0005
Revises: 20261130_0004
Create Date: 2026-11-30 14:52:00
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "20261130_0005"
down_revision: Union[str, Sequence[str], None] = "20261130_0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

RLS_TABLES = (
    "cost_records",
    "budget_records",
    "cost_anomalies",
    "optimization_recommendations",
    "security_findings",
    "telemetry_metrics",
    "cloud_alarms",
    "incidents",
    "service_dependencies",
    "topology_snapshots",
    "topology_nodes",
    "topology_edges",
)


def upgrade() -> None:
    op.create_table(
        "cost_records",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_account_id", sa.String(length=12), nullable=False),
        sa.Column("period_date", sa.Date(), nullable=False),
        sa.Column("granularity", sa.String(length=16), nullable=False),
        sa.Column("service", sa.String(length=128), nullable=False),
        sa.Column("region", sa.String(length=32), nullable=False),
        sa.Column("tag_key", sa.String(length=128), nullable=True),
        sa.Column("tag_value", sa.String(length=256), nullable=True),
        sa.Column("unblended_cost", sa.Numeric(precision=14, scale=4), nullable=False),
        sa.Column("amortized_cost", sa.Numeric(precision=14, scale=4), nullable=False),
        sa.Column("usage_quantity", sa.Numeric(precision=18, scale=6), nullable=False),
        sa.Column("usage_unit", sa.String(length=64), nullable=True),
        sa.Column("currency", sa.String(length=8), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_cost_records_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_cost_records_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_cost_records")),
    )
    op.create_index("ix_cost_records_org_date_gran", "cost_records", ["organization_id", "period_date", "granularity"], unique=False)
    op.create_index("ix_cost_records_org_service", "cost_records", ["organization_id", "service"], unique=False)
    op.create_index(op.f("ix_cost_records_organization_id"), "cost_records", ["organization_id"], unique=False)

    op.create_table(
        "budget_records",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_account_id", sa.String(length=12), nullable=False),
        sa.Column("budget_name", sa.String(length=128), nullable=False),
        sa.Column("budget_type", sa.String(length=32), nullable=False),
        sa.Column("limit_amount", sa.Float(), nullable=False),
        sa.Column("actual_spend", sa.Float(), nullable=False),
        sa.Column("forecasted_spend", sa.Float(), nullable=True),
        sa.Column("currency", sa.String(length=8), nullable=False),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_budget_records_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_budget_records_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_budget_records")),
    )
    op.create_index(op.f("ix_budget_records_organization_id"), "budget_records", ["organization_id"], unique=False)

    op.create_table(
        "cost_anomalies",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_account_id", sa.String(length=12), nullable=False),
        sa.Column("anomaly_date", sa.Date(), nullable=False),
        sa.Column("service", sa.String(length=128), nullable=False),
        sa.Column("region", sa.String(length=32), nullable=False),
        sa.Column("expected_cost", sa.Float(), nullable=False),
        sa.Column("actual_cost", sa.Float(), nullable=False),
        sa.Column("impact_usd", sa.Float(), nullable=False),
        sa.Column("severity", sa.String(length=24), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=False),
        sa.Column("evidence", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("detected_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_cost_anomalies_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_cost_anomalies_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_cost_anomalies")),
    )
    op.create_index("ix_cost_anomalies_org_date", "cost_anomalies", ["organization_id", "anomaly_date"], unique=False)
    op.create_index(op.f("ix_cost_anomalies_organization_id"), "cost_anomalies", ["organization_id"], unique=False)

    op.create_table(
        "optimization_recommendations",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_resource_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("resource_ref", sa.String(length=256), nullable=False),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("finding", sa.Text(), nullable=False),
        sa.Column("evidence", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.Column("estimated_monthly_savings_usd", sa.Float(), nullable=False),
        sa.Column("savings_disclaimer", sa.String(length=256), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=False),
        sa.Column("recommendation", sa.Text(), nullable=False),
        sa.Column("risk", sa.String(length=24), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("generated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_optimization_recommendations_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["aws_resource_id"], ["aws_resources.id"], name=op.f("fk_optimization_recommendations_aws_resource_id_aws_resources"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_optimization_recommendations_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_optimization_recommendations")),
    )
    op.create_index("ix_opt_recs_org_status", "optimization_recommendations", ["organization_id", "status"], unique=False)
    op.create_index(op.f("ix_optimization_recommendations_organization_id"), "optimization_recommendations", ["organization_id"], unique=False)

    op.create_table(
        "security_findings",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_resource_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("finding_key", sa.String(length=256), nullable=False),
        sa.Column("resource_id", sa.String(length=256), nullable=False),
        sa.Column("resource_type", sa.String(length=64), nullable=False),
        sa.Column("region", sa.String(length=32), nullable=False),
        sa.Column("severity", sa.String(length=24), nullable=False),
        sa.Column("category", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=256), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("evidence", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.Column("source_service", sa.String(length=64), nullable=False),
        sa.Column("compliance_status", sa.String(length=32), nullable=False),
        sa.Column("blast_radius_score", sa.Float(), nullable=False),
        sa.Column("blast_radius_resources", postgresql.JSONB(astext_type=sa.Text()), server_default="[]", nullable=False),
        sa.Column("first_observed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("last_observed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("status", sa.String(length=24), nullable=False),
        sa.Column("recommended_action", sa.Text(), nullable=False),
        sa.CheckConstraint("severity IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFORMATIONAL')", name=op.f("ck_security_findings_valid_security_severity")),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_security_findings_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["aws_resource_id"], ["aws_resources.id"], name=op.f("fk_security_findings_aws_resource_id_aws_resources"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_security_findings_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_security_findings")),
        sa.UniqueConstraint("organization_id", "finding_key", name="uq_security_finding_org_key"),
    )
    op.create_index("ix_security_findings_org_sev_status", "security_findings", ["organization_id", "severity", "status"], unique=False)
    op.create_index(op.f("ix_security_findings_organization_id"), "security_findings", ["organization_id"], unique=False)

    op.create_table(
        "telemetry_metrics",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_resource_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("resource_id", sa.String(length=256), nullable=False),
        sa.Column("region", sa.String(length=32), nullable=False),
        sa.Column("namespace", sa.String(length=128), nullable=False),
        sa.Column("metric_name", sa.String(length=128), nullable=False),
        sa.Column("dimensions", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.Column("statistic", sa.String(length=32), nullable=False),
        sa.Column("value", sa.Float(), nullable=False),
        sa.Column("unit", sa.String(length=32), nullable=False),
        sa.Column("collected_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_telemetry_metrics_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["aws_resource_id"], ["aws_resources.id"], name=op.f("fk_telemetry_metrics_aws_resource_id_aws_resources"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_telemetry_metrics_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_telemetry_metrics")),
    )
    op.create_index("ix_telemetry_metrics_org_name", "telemetry_metrics", ["organization_id", "metric_name"], unique=False)
    op.create_index("ix_telemetry_metrics_org_ts", "telemetry_metrics", ["organization_id", "collected_at"], unique=False)
    op.create_index(op.f("ix_telemetry_metrics_organization_id"), "telemetry_metrics", ["organization_id"], unique=False)

    op.create_table(
        "cloud_alarms",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_resource_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("alarm_name", sa.String(length=256), nullable=False),
        sa.Column("alarm_arn", sa.String(length=512), nullable=True),
        sa.Column("region", sa.String(length=32), nullable=False),
        sa.Column("namespace", sa.String(length=128), nullable=True),
        sa.Column("metric_name", sa.String(length=128), nullable=True),
        sa.Column("state_value", sa.String(length=32), nullable=False),
        sa.Column("state_reason", sa.Text(), nullable=True),
        sa.Column("threshold", sa.Float(), nullable=True),
        sa.Column("comparison_operator", sa.String(length=64), nullable=True),
        sa.Column("dimensions", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.Column("state_updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_observed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_cloud_alarms_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["aws_resource_id"], ["aws_resources.id"], name=op.f("fk_cloud_alarms_aws_resource_id_aws_resources"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_cloud_alarms_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_cloud_alarms")),
    )
    op.create_index("ix_cloud_alarms_org_state", "cloud_alarms", ["organization_id", "state_value"], unique=False)
    op.create_index(op.f("ix_cloud_alarms_organization_id"), "cloud_alarms", ["organization_id"], unique=False)

    op.create_table(
        "incidents",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("title", sa.String(length=256), nullable=False),
        sa.Column("severity", sa.String(length=24), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("affected_service", sa.String(length=128), nullable=False),
        sa.Column("affected_resource_id", sa.String(length=256), nullable=True),
        sa.Column("root_cause_summary", sa.Text(), nullable=False),
        sa.Column("correlation_evidence", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_incidents_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_incidents_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_incidents")),
    )
    op.create_index("ix_incidents_org_status", "incidents", ["organization_id", "status"], unique=False)
    op.create_index(op.f("ix_incidents_organization_id"), "incidents", ["organization_id"], unique=False)

    op.create_table(
        "service_dependencies",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_service", sa.String(length=128), nullable=False),
        sa.Column("target_service", sa.String(length=128), nullable=False),
        sa.Column("source_resource_id", sa.String(length=256), nullable=False),
        sa.Column("target_resource_id", sa.String(length=256), nullable=False),
        sa.Column("protocol", sa.String(length=32), nullable=False),
        sa.Column("dependency_type", sa.String(length=64), nullable=False),
        sa.Column("evidence", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.Column("last_observed_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_service_dependencies_aws_connection_id_aws_connections"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_service_dependencies_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_service_dependencies")),
    )
    op.create_index("ix_service_dependencies_org_src", "service_dependencies", ["organization_id", "source_service"], unique=False)
    op.create_index(op.f("ix_service_dependencies_organization_id"), "service_dependencies", ["organization_id"], unique=False)

    op.create_table(
        "topology_snapshots",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_connection_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("region_scope", sa.String(length=64), nullable=False),
        sa.Column("node_count", sa.Integer(), nullable=False),
        sa.Column("edge_count", sa.Integer(), nullable=False),
        sa.Column("provenance", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.Column("discovered_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["aws_connection_id"], ["aws_connections.id"], name=op.f("fk_topology_snapshots_aws_connection_id_aws_connections"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_topology_snapshots_organization_id_organizations"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_topology_snapshots")),
    )
    op.create_index("ix_topology_snapshots_org_ver", "topology_snapshots", ["organization_id", "version"], unique=False)
    op.create_index(op.f("ix_topology_snapshots_organization_id"), "topology_snapshots", ["organization_id"], unique=False)

    op.create_table(
        "topology_nodes",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("snapshot_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("aws_resource_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("node_key", sa.String(length=256), nullable=False),
        sa.Column("aws_account_id", sa.String(length=12), nullable=False),
        sa.Column("region", sa.String(length=32), nullable=False),
        sa.Column("resource_type", sa.String(length=64), nullable=False),
        sa.Column("label", sa.String(length=256), nullable=False),
        sa.Column("layer", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=32), nullable=False),
        sa.Column("position_x", sa.Float(), nullable=False),
        sa.Column("position_y", sa.Float(), nullable=False),
        sa.Column("metadata_json", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.ForeignKeyConstraint(["aws_resource_id"], ["aws_resources.id"], name=op.f("fk_topology_nodes_aws_resource_id_aws_resources"), ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_topology_nodes_organization_id_organizations"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["snapshot_id"], ["topology_snapshots.id"], name=op.f("fk_topology_nodes_snapshot_id_topology_snapshots"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_topology_nodes")),
    )
    op.create_index("ix_topology_nodes_org_snap", "topology_nodes", ["organization_id", "snapshot_id"], unique=False)
    op.create_index(op.f("ix_topology_nodes_organization_id"), "topology_nodes", ["organization_id"], unique=False)

    op.create_table(
        "topology_edges",
        sa.Column("id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("organization_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("snapshot_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("source_node_key", sa.String(length=256), nullable=False),
        sa.Column("target_node_key", sa.String(length=256), nullable=False),
        sa.Column("relation", sa.String(length=64), nullable=False),
        sa.Column("metadata_json", postgresql.JSONB(astext_type=sa.Text()), server_default="{}", nullable=False),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], name=op.f("fk_topology_edges_organization_id_organizations"), ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["snapshot_id"], ["topology_snapshots.id"], name=op.f("fk_topology_edges_snapshot_id_topology_snapshots"), ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_topology_edges")),
    )
    op.create_index("ix_topology_edges_org_snap", "topology_edges", ["organization_id", "snapshot_id"], unique=False)
    op.create_index(op.f("ix_topology_edges_organization_id"), "topology_edges", ["organization_id"], unique=False)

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
    for tbl in reversed(RLS_TABLES):
        op.drop_table(tbl)
