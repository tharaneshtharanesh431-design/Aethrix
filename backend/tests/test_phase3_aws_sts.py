from __future__ import annotations

from typing import Any

from botocore.exceptions import ClientError, NoCredentialsError
from fastapi.testclient import TestClient

from app.integrations.aws.sts_client import AwsStsService
from tests.test_phase1_users_sessions import _create_verified_user, _login


class _MockStsClient:
    def __init__(self, *, account_id: str = "123456789012", fail_code: str | None = None) -> None:
        self.account_id = account_id
        self.fail_code = fail_code

    def assume_role(self, **kwargs: Any) -> dict[str, Any]:
        if self.fail_code == "NO_CREDS":
            raise NoCredentialsError()
        if self.fail_code:
            raise ClientError(
                {"Error": {"Code": self.fail_code, "Message": "Simulated STS error"}},
                "AssumeRole",
            )
        return {
            "Credentials": {
                "AccessKeyId": "ASIATEST1234567890",
                "SecretAccessKey": "mock_secret_never_persisted",
                "SessionToken": "mock_session_token_never_persisted",
                "Expiration": "2026-11-30T16:00:00Z",
            }
        }

    def get_caller_identity(self) -> dict[str, Any]:
        return {
            "Account": self.account_id,
            "Arn": f"arn:aws:sts::{self.account_id}:assumed-role/ArgyronReadOnlyIntelligenceRole/argyron-test",
            "UserId": "AROATEST12345:argyron-test",
        }


def test_aws_sts_onboarding_verify_rotate_reconnect_disconnect_and_tenant_isolation(
    client: TestClient,
    monkeypatch,
) -> None:
    u1 = _create_verified_user(
        client, username="aws.eng", email="aws.eng@argyron.ai", mobile="+14155550301"
    )
    client.cookies.clear()
    u2 = _create_verified_user(
        client, username="aws.other", email="aws.other@argyron.ai", mobile="+14155550302"
    )

    client.cookies.clear()
    login1 = _login(client, u1["email"], u1["password"])
    csrf1 = login1["csrf_token"]
    org1_id = client.get("/api/v1/organizations/current").json()["organization"]["id"]

    # 1. Generate onboarding challenge
    chal = client.post(
        "/api/v1/integrations/aws/challenges",
        json={"target_account_id": "123456789012"},
        headers={"X-CSRF-Token": csrf1},
    )
    assert chal.status_code == 201, chal.text
    chal_json = chal.json()
    ext_id = chal_json["external_id"]
    assert chal_json["trust_policy"]["Statement"][0]["Condition"]["StringEquals"]["sts:ExternalId"] == ext_id

    # 2. Permanent AWS key payload fields strictly forbidden
    bad_keys = client.post(
        "/api/v1/integrations/aws/connections",
        json={
            "display_name": "Prod AWS",
            "aws_account_id": "123456789012",
            "role_arn": "arn:aws:iam::123456789012:role/ArgyronReadOnlyIntelligenceRole",
            "external_id": ext_id,
            "aws_access_key_id": "AKIA_FORBIDDEN",
        },
        headers={"X-CSRF-Token": csrf1},
    )
    assert bad_keys.status_code == 422

    # 3. Missing runtime credentials returns honest 503 without persisting bogus CONNECTED row
    monkeypatch.setattr(
        AwsStsService,
        "_base_sts_client",
        lambda self, region: _MockStsClient(fail_code="NO_CREDS"),
    )
    no_creds = client.post(
        "/api/v1/integrations/aws/connections",
        json={
            "display_name": "Prod AWS",
            "aws_account_id": "123456789012",
            "role_arn": "arn:aws:iam::123456789012:role/ArgyronReadOnlyIntelligenceRole",
            "external_id": ext_id,
        },
        headers={"X-CSRF-Token": csrf1},
    )
    assert no_creds.status_code == 503
    assert client.get("/api/v1/integrations/aws/connections").json()["connected_count"] == 0

    # 4. Valid mocked STS verification creates CONNECTED integration cleanly
    mock_sts = _MockStsClient(account_id="123456789012")
    monkeypatch.setattr(AwsStsService, "_base_sts_client", lambda self, region: mock_sts)
    monkeypatch.setattr(
        AwsStsService,
        "_scoped_client",
        lambda self, service_name, creds, region: mock_sts,
    )

    conn = client.post(
        "/api/v1/integrations/aws/connections",
        json={
            "display_name": "Prod AWS Core",
            "aws_account_id": "123456789012",
            "role_arn": "arn:aws:iam::123456789012:role/ArgyronReadOnlyIntelligenceRole",
            "external_id": ext_id,
            "default_region": "us-east-1",
            "regions_enabled": ["us-east-1", "eu-west-1"],
        },
        headers={"X-CSRF-Token": csrf1},
    )
    assert conn.status_code == 201, conn.text
    conn_json = conn.json()
    conn_id = conn_json["id"]
    assert conn_json["status"] == "CONNECTED"
    assert "encrypted_metadata" not in conn_json

    # Reusing already-consumed External ID fails cleanly
    reuse = client.post(
        "/api/v1/integrations/aws/connections",
        json={
            "display_name": "Duplicate Attempt",
            "aws_account_id": "123456789012",
            "role_arn": "arn:aws:iam::123456789012:role/ArgyronReadOnlyIntelligenceRole",
            "external_id": ext_id,
        },
        headers={"X-CSRF-Token": csrf1},
    )
    assert reuse.status_code == 409

    # 5. Cross-tenant user CANNOT view, verify, or disconnect org1's AWS connection
    client.cookies.clear()
    login2 = _login(client, u2["email"], u2["password"])
    csrf2 = login2["csrf_token"]
    assert (
        client.get(
            f"/api/v1/integrations/aws/connections/{conn_id}",
            headers={"X-Organization-Id": org1_id},
        ).status_code
        == 403
    )
    assert client.get(f"/api/v1/integrations/aws/connections/{conn_id}").status_code == 404
    assert (
        client.post(
            f"/api/v1/integrations/aws/connections/{conn_id}/disconnect",
            headers={"X-CSRF-Token": csrf2},
        ).status_code
        == 404
    )

    # 6. Health check, rotate external ID, reconnect, and disconnect lifecycle
    client.cookies.clear()
    login1 = _login(client, u1["email"], u1["password"])
    csrf1 = login1["csrf_token"]

    rot = client.post(
        f"/api/v1/integrations/aws/connections/{conn_id}/rotate-external-id",
        headers={"X-CSRF-Token": csrf1},
    )
    assert rot.status_code == 200
    assert rot.json()["connection"]["status"] == "PENDING_VERIFICATION"
    assert rot.json()["new_external_id"] != ext_id

    rec = client.post(
        f"/api/v1/integrations/aws/connections/{conn_id}/reconnect",
        json={"default_region": "eu-west-1"},
        headers={"X-CSRF-Token": csrf1},
    )
    assert rec.status_code == 200
    assert rec.json()["status"] == "CONNECTED"
    assert rec.json()["default_region"] == "eu-west-1"

    # Simulated AccessDenied marks connection ERROR cleanly
    monkeypatch.setattr(
        AwsStsService,
        "_base_sts_client",
        lambda self, region: _MockStsClient(fail_code="AccessDenied"),
    )
    hc_fail = client.post(
        f"/api/v1/integrations/aws/connections/{conn_id}/verify",
        headers={"X-CSRF-Token": csrf1},
    )
    assert hc_fail.status_code == 422
    assert (
        client.get(f"/api/v1/integrations/aws/connections/{conn_id}").json()["status"]
        == "ERROR"
    )

    disc = client.post(
        f"/api/v1/integrations/aws/connections/{conn_id}/disconnect",
        headers={"X-CSRF-Token": csrf1},
    )
    assert disc.status_code == 200
    assert disc.json()["status"] == "DISCONNECTED"
