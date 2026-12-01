from __future__ import annotations

from typing import Any

from botocore.exceptions import ClientError
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.integrations.aws.discovery import AwsDiscoveryAdapter
from app.integrations.aws.sts_client import AwsStsService
from app.services.inventory_service import create_discovery_run_record, execute_discovery_run
from tests.test_phase1_users_sessions import _create_verified_user, _login
from tests.test_phase3_aws_sts import _MockStsClient


class _MockAwsServiceClient:
    def __init__(self, service: str, state: dict[str, Any]) -> None:
        self.service = service
        self.state = state
        self._ec2_calls = 0

    def can_paginate(self, op_name: str) -> bool:
        return False

    def describe_vpcs(self, **kwargs: Any) -> dict[str, Any]:
        return {"Vpcs": [{"VpcId": "vpc-111", "CidrBlock": "10.0.0.0/16", "State": "available", "Tags": [{"Key": "Name", "Value": "prod-vpc"}]}]}

    def describe_subnets(self, **kwargs: Any) -> dict[str, Any]:
        return {"Subnets": [{"SubnetId": "subnet-111", "VpcId": "vpc-111", "CidrBlock": "10.0.1.0/24", "AvailabilityZone": "us-east-1a", "Tags": [{"Key": "Name", "Value": "prod-sub-a"}]}]}

    def describe_security_groups(self, **kwargs: Any) -> dict[str, Any]:
        return {"SecurityGroups": [{"GroupId": "sg-111", "GroupName": "web-sg", "VpcId": "vpc-111", "IpPermissions": [{"FromPort": 443, "ToPort": 443, "IpRanges": [{"CidrIp": "0.0.0.0/0"}]}]}]}

    def describe_instances(self, **kwargs: Any) -> dict[str, Any]:
        # Simulate throttling once + pagination across two pages
        self._ec2_calls += 1
        if self._ec2_calls == 1:
            raise ClientError({"Error": {"Code": "ThrottlingException", "Message": "Rate exceeded"}}, "DescribeInstances")
        token = kwargs.get("NextToken")
        if not token:
            return {
                "Reservations": [
                    {
                        "Instances": [
                            {
                                "InstanceId": "i-111",
                                "InstanceType": self.state.get("instance_type", "t3.medium"),
                                "State": {"Name": "running"},
                                "VpcId": "vpc-111",
                                "SubnetId": "subnet-111",
                                "SecurityGroups": [{"GroupId": "sg-111"}],
                                "Tags": [{"Key": "Env", "Value": "prod"}, {"Key": "Name", "Value": "api-node-1"}],
                            }
                        ]
                    }
                ],
                "NextToken": "page-2",
            }
        items = (
            [
                {
                    "InstanceId": "i-222",
                    "InstanceType": "t3.small",
                    "State": {"Name": "running"},
                    "VpcId": "vpc-111",
                    "SubnetId": "subnet-111",
                    "SecurityGroups": [{"GroupId": "sg-111"}],
                    "Tags": [{"Key": "Env", "Value": "staging"}, {"Key": "Name", "Value": "api-node-2"}],
                }
            ]
            if self.state.get("include_second_instance", True)
            else []
        )
        return {"Reservations": [{"Instances": items}]}

    def describe_volumes(self, **kwargs: Any) -> dict[str, Any]:
        return {"Volumes": [{"VolumeId": "vol-111", "Size": 100, "VolumeType": "gp3", "Encrypted": True, "State": "in-use", "Attachments": [{"InstanceId": "i-111"}]}]}

    def describe_load_balancers(self, **kwargs: Any) -> dict[str, Any]:
        return {"LoadBalancers": []}

    def describe_db_instances(self, **kwargs: Any) -> dict[str, Any]:
        if self.state.get("fail_rds"):
            raise ClientError({"Error": {"Code": "AccessDenied", "Message": "RDS denied"}}, "DescribeDBInstances")
        return {"DBInstances": []}

    def list_buckets(self, **kwargs: Any) -> dict[str, Any]:
        return {"Buckets": [{"Name": "argyron-customer-telemetry-meta"}]}

    def get_bucket_location(self, Bucket: str) -> dict[str, Any]:
        return {"LocationConstraint": "us-east-1"}

    def get_public_access_block(self, Bucket: str) -> dict[str, Any]:
        return {"PublicAccessBlockConfiguration": {"BlockPublicAcls": True, "IgnorePublicAcls": True, "BlockPublicPolicy": True, "RestrictPublicBuckets": True}}

    def get_bucket_encryption(self, Bucket: str) -> dict[str, Any]:
        return {"ServerSideEncryptionConfiguration": {}}

    def list_functions(self, **kwargs: Any) -> dict[str, Any]:
        return {"Functions": []}

    def list_clusters(self, **kwargs: Any) -> dict[str, Any]:
        return {"clusterArns": [], "clusters": []}

    def list_roles(self, **kwargs: Any) -> dict[str, Any]:
        return {"Roles": []}

    def list_hosted_zones(self, **kwargs: Any) -> dict[str, Any]:
        return {"HostedZones": []}

    def describe_alarms(self, **kwargs: Any) -> dict[str, Any]:
        return {"MetricAlarms": []}

    def get_resources(self, **kwargs: Any) -> dict[str, Any]:
        return {"ResourceTagMappingList": []}


def test_discovery_pagination_throttling_partial_error_incremental_sync_and_isolation(
    client: TestClient,
    db_session: Session,
    monkeypatch,
) -> None:
    u1 = _create_verified_user(
        client, username="inv.eng", email="inv.eng@argyron.ai", mobile="+14155550401"
    )
    client.cookies.clear()
    u2 = _create_verified_user(
        client, username="inv.other", email="inv.other@argyron.ai", mobile="+14155550402"
    )

    state: dict[str, Any] = {
        "instance_type": "t3.medium",
        "include_second_instance": True,
        "fail_rds": True,
    }
    mock_sts = _MockStsClient(account_id="123456789012")
    monkeypatch.setattr(AwsStsService, "_base_sts_client", lambda self, region: mock_sts)

    def _mock_scoped(self, service_name: str, creds: Any, region: str) -> Any:
        if service_name == "sts":
            return mock_sts
        return _MockAwsServiceClient(service_name, state)

    monkeypatch.setattr(AwsStsService, "_scoped_client", _mock_scoped)

    client.cookies.clear()
    l1 = _login(client, u1["email"], u1["password"])
    csrf1 = l1["csrf_token"]
    org1_id = client.get("/api/v1/organizations/current").json()["organization"]["id"]

    chal = client.post(
        "/api/v1/integrations/aws/challenges",
        json={"target_account_id": "123456789012"},
        headers={"X-CSRF-Token": csrf1},
    ).json()
    conn = client.post(
        "/api/v1/integrations/aws/connections",
        json={
            "display_name": "Discovery Core",
            "aws_account_id": "123456789012",
            "role_arn": "arn:aws:iam::123456789012:role/ArgyronReadOnlyIntelligenceRole",
            "external_id": chal["external_id"],
        },
        headers={"X-CSRF-Token": csrf1},
    ).json()
    conn_id = conn["id"]

    # Trigger sync endpoint asynchronously
    sync_resp = client.post(
        "/api/v1/inventory/sync",
        json={"aws_connection_id": conn_id},
        headers={"X-CSRF-Token": csrf1},
    )
    assert sync_resp.status_code == 202, sync_resp.text
    assert sync_resp.json()["queued"] is True

    summary = client.get("/api/v1/inventory/summary").json()
    assert summary["aws_connected"] is True
    assert summary["total_resources"] >= 7  # vpc, subnet, sg, 2 ec2, ebs, s3

    runs = client.get("/api/v1/inventory/runs").json()
    assert runs[0]["status"] == "COMPLETED_WITH_PARTIAL_ERRORS"
    assert runs[0]["partial_errors"][0]["service"] == "rds"

    # Filtering by type and tag
    ec2_only = client.get("/api/v1/inventory/resources?resource_type=ec2:instance&tag_key=Env&tag_value=prod").json()
    assert ec2_only["total"] == 1
    inst_uuid = ec2_only["items"][0]["id"]
    detail = client.get(f"/api/v1/inventory/resources/{inst_uuid}").json()
    assert len(detail["relationships"]) >= 3
    assert detail["history"][0]["change_type"] == "CREATED"

    # Incremental second run: mutate instance_type & remove second instance -> detect UPDATED + REMOVED
    state["instance_type"] = "m6i.large"
    state["include_second_instance"] = False
    state["fail_rds"] = False

    run2 = create_discovery_run_record(
        db_session,
        organization_id=__import__("uuid").UUID(org1_id),
        aws_connection_id=__import__("uuid").UUID(conn_id),
        actor_user_id=None,
    )
    db_session.commit()
    run2_done = execute_discovery_run(
        db_session,
        run_id=run2.id,
        settings=get_settings(),
        adapter=AwsDiscoveryAdapter(get_settings()),
    )
    assert run2_done.status == "COMPLETED"
    assert run2_done.resources_updated >= 1
    assert run2_done.resources_removed == 1

    # Cross-tenant user sees zero resources and cannot inspect org1 resources
    client.cookies.clear()
    _login(client, u2["email"], u2["password"])
    assert client.get("/api/v1/inventory/summary").json()["total_resources"] == 0
    assert client.get(f"/api/v1/inventory/resources/{inst_uuid}").status_code == 404
