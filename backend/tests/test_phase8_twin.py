from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient

from app.integrations.aws.sts_client import AwsStsService
from tests.test_phase1_users_sessions import _create_verified_user, _login
from tests.test_phase3_aws_sts import _MockStsClient
from tests.test_phase6_security import (
    _MockCloudTrailClient,
    _MockConfigClient,
    _MockSecurityHubClient,
    _RiskySecurityInventoryMock,
)
from tests.test_phase7_reliability import _MockCloudWatchClient, _MockLogsClient


def test_digital_twin_topology_snapshots_dependencies_blast_radius_and_isolation(
    client: TestClient,
    monkeypatch,
) -> None:
    u1 = _create_verified_user(
        client, username="twin.eng", email="twin.eng@argyron.ai", mobile="+14155550801"
    )
    client.cookies.clear()
    u2 = _create_verified_user(
        client, username="twin.other", email="twin.other@argyron.ai", mobile="+14155550802"
    )

    client.cookies.clear()
    l1 = _login(client, u1["email"], u1["password"])
    csrf1 = l1["csrf_token"]

    empty = client.get("/api/v1/twin/topology").json()
    assert empty["aws_connected"] is False
    assert empty["data_available"] is False
    assert empty["nodes"] == []
    assert empty["edges"] == []

    mock_sts = _MockStsClient(account_id="123456789012")
    monkeypatch.setattr(AwsStsService, "_base_sts_client", lambda self, region: mock_sts)

    def _mock_scoped(self, service_name: str, creds: Any, region: str) -> Any:
        if service_name == "sts":
            return mock_sts
        if service_name == "securityhub":
            return _MockSecurityHubClient()
        if service_name == "config":
            return _MockConfigClient()
        if service_name == "cloudtrail":
            return _MockCloudTrailClient()
        if service_name == "cloudwatch":
            return _MockCloudWatchClient()
        if service_name == "logs":
            return _MockLogsClient()
        return _RiskySecurityInventoryMock(service_name, {})

    monkeypatch.setattr(AwsStsService, "_scoped_client", _mock_scoped)

    chal = client.post(
        "/api/v1/integrations/aws/challenges",
        json={"target_account_id": "123456789012"},
        headers={"X-CSRF-Token": csrf1},
    ).json()
    conn = client.post(
        "/api/v1/integrations/aws/connections",
        json={
            "display_name": "Twin Prod",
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
            "/api/v1/security/sync",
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
    assert (
        client.post(
            "/api/v1/twin/sync",
            json={"aws_connection_id": conn["id"]},
            headers={"X-CSRF-Token": csrf1},
        ).status_code
        == 202
    )

    topo = client.get("/api/v1/twin/topology").json()
    assert topo["aws_connected"] is True
    assert topo["data_available"] is True
    assert topo["snapshot"]["version"] == 1
    assert len(topo["nodes"]) >= 6
    assert len(topo["edges"]) >= 3

    node_keys = {n["node_key"] for n in topo["nodes"]}
    for edge in topo["edges"]:
        assert edge["source_node_key"] in node_keys
        assert edge["target_node_key"] in node_keys

    sg_nodes = [n for n in topo["nodes"] if n["node_key"].endswith(":sg-risk-1")]
    assert len(sg_nodes) == 1
    assert sg_nodes[0]["status"] == "CRITICAL"

    deps = client.get("/api/v1/twin/dependencies/i-risk-1").json()
    assert len(deps["upstream"]) >= 1 or len(deps["downstream"]) >= 1

    blast = client.get("/api/v1/twin/blast-radius/sg-risk-1").json()
    assert blast["impact_count"] >= 2

    # Build snapshot v2 cleanly
    assert (
        client.post(
            "/api/v1/twin/sync",
            json={"aws_connection_id": conn["id"]},
            headers={"X-CSRF-Token": csrf1},
        ).status_code
        == 202
    )
    snaps = client.get("/api/v1/twin/snapshots").json()
    assert len(snaps) == 2
    assert snaps[0]["version"] == 2

    # Cross-tenant isolation
    client.cookies.clear()
    _login(client, u2["email"], u2["password"])
    assert client.get("/api/v1/twin/topology").json()["data_available"] is False
    assert client.get("/api/v1/twin/dependencies/i-risk-1").status_code == 404
