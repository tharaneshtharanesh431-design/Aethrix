from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi.testclient import TestClient

from app.integrations.aws.sts_client import AwsStsService
from tests.test_phase1_users_sessions import _create_verified_user, _login
from tests.test_phase3_aws_sts import _MockStsClient
from tests.test_phase4_inventory import _MockAwsServiceClient


class _MockCloudWatchClient:
    def can_paginate(self, op_name: str) -> bool:
        return False

    def describe_alarms(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "MetricAlarms": [
                {
                    "AlarmName": "HighCPU-api-node-1",
                    "AlarmArn": "arn:aws:cloudwatch:us-east-1:123456789012:alarm:HighCPU-api-node-1",
                    "Namespace": "AWS/EC2",
                    "MetricName": "CPUUtilization",
                    "StateValue": "ALARM",
                    "StateReason": "Threshold Crossed: 1 datapoint [91.5] was greater than the threshold (80.0).",
                    "Threshold": 80.0,
                    "ComparisonOperator": "GreaterThanThreshold",
                    "Dimensions": [{"Name": "InstanceId", "Value": "i-111"}],
                    "StateUpdatedTimestamp": datetime(2026, 11, 30, 12, 0, tzinfo=timezone.utc),
                }
            ]
        }

    def get_metric_statistics(self, **kwargs: Any) -> dict[str, Any]:
        dims = kwargs.get("Dimensions") or []
        val = next((d.get("Value") for d in dims), "")
        if val == "i-111" and kwargs.get("MetricName") == "CPUUtilization":
            return {
                "Datapoints": [
                    {
                        "Timestamp": datetime(2026, 11, 30, 11, 55, tzinfo=timezone.utc),
                        "Average": 91.5,
                        "Unit": "Percent",
                    }
                ]
            }
        # Honest missing telemetry for other instances -> empty Datapoints
        return {"Datapoints": []}


class _MockLogsClient:
    def can_paginate(self, op_name: str) -> bool:
        return False

    def describe_log_groups(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "logGroups": [
                {
                    "logGroupName": "/aws/ec2/api-node-1",
                    "arn": "arn:aws:logs:us-east-1:123456789012:log-group:/aws/ec2/api-node-1:*",
                    "storedBytes": 102400,
                    "retentionInDays": 14,
                }
            ]
        }


def test_sre_alarms_metrics_correlation_dependencies_and_isolation(
    client: TestClient,
    monkeypatch,
) -> None:
    u1 = _create_verified_user(
        client, username="sre.eng", email="sre.eng@argyron.ai", mobile="+14155550701"
    )
    client.cookies.clear()
    u2 = _create_verified_user(
        client, username="sre.other", email="sre.other@argyron.ai", mobile="+14155550702"
    )

    client.cookies.clear()
    l1 = _login(client, u1["email"], u1["password"])
    csrf1 = l1["csrf_token"]

    # Honest empty state before AWS connection
    empty = client.get("/api/v1/sre/overview").json()
    assert empty["aws_connected"] is False
    assert empty["data_available"] is False
    assert empty["avg_cpu_percent"] is None
    assert empty["latest_metrics"] == []

    mock_sts = _MockStsClient(account_id="123456789012")
    monkeypatch.setattr(AwsStsService, "_base_sts_client", lambda self, region: mock_sts)

    def _mock_scoped(self, service_name: str, creds: Any, region: str) -> Any:
        if service_name == "sts":
            return mock_sts
        if service_name == "cloudwatch":
            return _MockCloudWatchClient()
        if service_name == "logs":
            return _MockLogsClient()
        return _MockAwsServiceClient(service_name, {})

    monkeypatch.setattr(AwsStsService, "_scoped_client", _mock_scoped)

    chal = client.post(
        "/api/v1/integrations/aws/challenges",
        json={"target_account_id": "123456789012"},
        headers={"X-CSRF-Token": csrf1},
    ).json()
    conn = client.post(
        "/api/v1/integrations/aws/connections",
        json={
            "display_name": "SRE Prod",
            "aws_account_id": "123456789012",
            "role_arn": "arn:aws:iam::123456789012:role/ArgyronReadOnlyIntelligenceRole",
            "external_id": chal["external_id"],
        },
        headers={"X-CSRF-Token": csrf1},
    ).json()

    assert (
        client.post(
            "/api/v1/inventory/sync",
            json={"aws_connection_id": conn["id"]},
            headers={"X-CSRF-Token": csrf1},
        ).status_code
        == 202
    )
    assert (
        client.post(
            "/api/v1/sre/sync",
            json={"aws_connection_id": conn["id"]},
            headers={"X-CSRF-Token": csrf1},
        ).status_code
        == 202
    )

    ov = client.get("/api/v1/sre/overview").json()
    assert ov["aws_connected"] is True
    assert ov["data_available"] is True
    assert ov["alarm_count"] == 1
    assert ov["active_alarms_count"] == 1
    assert ov["open_incidents_count"] >= 1
    assert ov["dependency_count"] >= 1
    assert ov["metrics_datapoints_count"] == 1
    assert ov["avg_cpu_percent"] == 91.5

    alarms = client.get("/api/v1/sre/alarms").json()
    assert alarms[0]["alarm_name"] == "HighCPU-api-node-1"

    incidents = client.get("/api/v1/sre/incidents").json()
    assert len(incidents) >= 1
    inc_id = incidents[0]["id"]
    assert incidents[0]["affected_resource_id"] == "i-111"
    assert len(incidents[0]["correlation_evidence"]["connected_resources"]) >= 1

    detail = client.get(f"/api/v1/sre/incidents/{inc_id}").json()
    assert detail["id"] == inc_id

    resolved = client.patch(
        f"/api/v1/sre/incidents/{inc_id}",
        json={"status": "RESOLVED"},
        headers={"X-CSRF-Token": csrf1},
    )
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "RESOLVED"
    assert resolved.json()["resolved_at"] is not None

    deps = client.get("/api/v1/sre/dependencies").json()
    assert len(deps) >= 1

    # Cross-tenant isolation
    client.cookies.clear()
    l2 = _login(client, u2["email"], u2["password"])
    assert client.get("/api/v1/sre/overview").json()["data_available"] is False
    assert client.get("/api/v1/sre/incidents").json() == []
    assert client.get(f"/api/v1/sre/incidents/{inc_id}").status_code == 404
    assert (
        client.patch(
            f"/api/v1/sre/incidents/{inc_id}",
            json={"status": "ACKNOWLEDGED"},
            headers={"X-CSRF-Token": l2["csrf_token"]},
        ).status_code
        == 404
    )
