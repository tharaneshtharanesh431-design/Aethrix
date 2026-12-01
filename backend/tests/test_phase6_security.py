from __future__ import annotations

from typing import Any

from botocore.exceptions import ClientError
from fastapi.testclient import TestClient

from app.integrations.aws.sts_client import AwsStsService
from tests.test_phase1_users_sessions import _create_verified_user, _login
from tests.test_phase3_aws_sts import _MockStsClient
from tests.test_phase4_inventory import _MockAwsServiceClient


class _RiskySecurityInventoryMock(_MockAwsServiceClient):
    def describe_security_groups(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "SecurityGroups": [
                {
                    "GroupId": "sg-risk-1",
                    "GroupName": "open-ssh-sg",
                    "VpcId": "vpc-111",
                    "IpPermissions": [
                        {
                            "IpProtocol": "tcp",
                            "FromPort": 22,
                            "ToPort": 22,
                            "IpRanges": [{"CidrIp": "0.0.0.0/0"}],
                        }
                    ],
                }
            ]
        }

    def describe_instances(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "Reservations": [
                {
                    "Instances": [
                        {
                            "InstanceId": "i-risk-1",
                            "InstanceType": "t3.medium",
                            "State": {"Name": "running"},
                            "VpcId": "vpc-111",
                            "SubnetId": "subnet-111",
                            "SecurityGroups": [{"GroupId": "sg-risk-1"}],
                            "Tags": [{"Key": "Name", "Value": "app-prod-1"}],
                        }
                    ]
                }
            ]
        }

    def describe_volumes(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "Volumes": [
                {
                    "VolumeId": "vol-unenc-1",
                    "Size": 250,
                    "VolumeType": "gp3",
                    "Encrypted": False,
                    "State": "in-use",
                    "Attachments": [{"InstanceId": "i-risk-1"}],
                }
            ]
        }

    def describe_db_instances(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "DBInstances": [
                {
                    "DBInstanceIdentifier": "prod-pg-db",
                    "DBInstanceArn": "arn:aws:rds:us-east-1:123456789012:db:prod-pg-db",
                    "Engine": "postgres",
                    "EngineVersion": "16.3",
                    "DBInstanceClass": "db.t4g.medium",
                    "DBInstanceStatus": "available",
                    "MultiAZ": False,
                    "StorageEncrypted": False,
                    "PubliclyAccessible": True,
                    "DBSubnetGroup": {"VpcId": "vpc-111"},
                    "VpcSecurityGroups": [{"VpcSecurityGroupId": "sg-risk-1"}],
                }
            ]
        }

    def get_public_access_block(self, Bucket: str) -> dict[str, Any]:
        return {
            "PublicAccessBlockConfiguration": {
                "BlockPublicAcls": False,
                "IgnorePublicAcls": True,
                "BlockPublicPolicy": True,
                "RestrictPublicBuckets": False,
            }
        }

    def get_bucket_encryption(self, Bucket: str) -> dict[str, Any]:
        raise ClientError(
            {"Error": {"Code": "ServerSideEncryptionConfigurationNotFoundError", "Message": "None"}},
            "GetBucketEncryption",
        )

    def list_roles(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "Roles": [
                {
                    "RoleId": "AROATESTWILDCARD1",
                    "RoleName": "WildcardAssumableRole",
                    "Arn": "arn:aws:iam::123456789012:role/WildcardAssumableRole",
                    "AssumeRolePolicyDocument": {
                        "Version": "2012-10-17",
                        "Statement": [
                            {"Effect": "Allow", "Principal": "*", "Action": "sts:AssumeRole"}
                        ],
                    },
                }
            ]
        }


class _MockSecurityHubClient:
    def get_findings(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "Findings": [
                {
                    "Id": "arn:aws:securityhub:us-east-1:123456789012:finding/sh-001",
                    "Title": "AWS.EC2.18 Security group allows unrestricted ingress",
                    "Description": "Security Hub benchmark CIS 5.2 failure.",
                    "Severity": {"Label": "HIGH"},
                    "Resources": [{"Id": "sg-risk-1", "Type": "AwsEc2SecurityGroup"}],
                    "Types": ["Software and Configuration Checks/Industry and Regulatory Standards"],
                    "Compliance": {"Status": "FAILED"},
                    "Remediation": {"Recommendation": {"Text": "Restrict port 22 CIDR."}},
                }
            ]
        }


class _MockConfigClient:
    def describe_compliance_by_config_rule(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "ComplianceByConfigRules": [
                {"ConfigRuleName": "encrypted-volumes", "Compliance": {"ComplianceType": "NON_COMPLIANT"}}
            ]
        }


class _MockCloudTrailClient:
    def lookup_events(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "Events": [
                {
                    "EventId": "ct-ev-1",
                    "EventName": "AuthorizeSecurityGroupIngress",
                    "EventSource": "ec2.amazonaws.com",
                    "Username": "ops-admin",
                    "EventTime": "2026-11-30T10:00:00Z",
                }
            ]
        }


def test_security_findings_blast_radius_evidence_and_isolation(
    client: TestClient,
    monkeypatch,
) -> None:
    u1 = _create_verified_user(
        client, username="sec.eng", email="sec.eng@argyron.ai", mobile="+14155550601"
    )
    client.cookies.clear()
    u2 = _create_verified_user(
        client, username="sec.other", email="sec.other@argyron.ai", mobile="+14155550602"
    )

    client.cookies.clear()
    l1 = _login(client, u1["email"], u1["password"])
    csrf1 = l1["csrf_token"]

    # Honest empty state before AWS connection
    empty = client.get("/api/v1/security/overview").json()
    assert empty["aws_connected"] is False
    assert empty["open_findings_count"] == 0
    assert empty["posture_score"] is None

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
            "display_name": "Sec Prod",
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

    ov = client.get("/api/v1/security/overview").json()
    assert ov["aws_connected"] is True
    assert ov["assessed_resources_count"] >= 6
    assert ov["open_findings_count"] >= 7
    assert ov["critical_count"] >= 3  # sg_public_ingress, rds_public, iam_wildcard_trust
    assert ov["posture_score"] is not None

    findings = client.get("/api/v1/security/findings").json()
    finding_keys = {f["finding_key"] for f in findings}
    assert any(k.startswith("sg_public_ingress:") for k in finding_keys)
    assert any(k.startswith("ebs_unencrypted:") for k in finding_keys)
    assert any(k.startswith("rds_public:") for k in finding_keys)
    assert any(k.startswith("rds_unencrypted:") for k in finding_keys)
    assert any(k.startswith("s3_public_access_block:") for k in finding_keys)
    assert any(k.startswith("s3_unencrypted:") for k in finding_keys)
    assert any(k.startswith("iam_wildcard_trust:") for k in finding_keys)
    assert any(k.startswith("securityhub:") for k in finding_keys)

    # Evidence enforcement & blast radius checks
    for f in findings:
        assert isinstance(f["evidence"], dict) and len(f["evidence"]) > 0

    sg_finding = next(f for f in findings if f["finding_key"].startswith("sg_public_ingress:"))
    assert "i-risk-1" in sg_finding["blast_radius_resources"] or "prod-pg-db" in sg_finding["blast_radius_resources"]

    blast = client.get("/api/v1/security/blast-radius").json()
    assert len(blast) >= 1
    assert blast[0]["blast_radius_score"] >= blast[-1]["blast_radius_score"]

    # Finding status update
    upd = client.patch(
        f"/api/v1/security/findings/{sg_finding['id']}",
        json={"status": "SUPPRESSED"},
        headers={"X-CSRF-Token": csrf1},
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "SUPPRESSED"

    suppressed = client.get("/api/v1/security/findings?status=SUPPRESSED").json()
    assert len(suppressed) == 1
    assert suppressed[0]["id"] == sg_finding["id"]

    # Cross-tenant isolation
    client.cookies.clear()
    l2 = _login(client, u2["email"], u2["password"])
    assert client.get("/api/v1/security/overview").json()["aws_connected"] is False
    assert client.get("/api/v1/security/findings").json() == []
    assert (
        client.patch(
            f"/api/v1/security/findings/{sg_finding['id']}",
            json={"status": "RESOLVED"},
            headers={"X-CSRF-Token": l2["csrf_token"]},
        ).status_code
        == 404
    )
