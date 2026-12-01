from __future__ import annotations

import hashlib
import json
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from botocore.exceptions import BotoCoreError, ClientError

from app.core.config import Settings
from app.integrations.aws.sts_client import AwsStsService, StsTemporaryCredentials

THROTTLE_CODES = {
    "Throttling",
    "ThrottlingException",
    "RequestLimitExceeded",
    "TooManyRequestsException",
    "SlowDown",
}


def _tags_to_dict(raw_tags: Any) -> dict[str, str]:
    if isinstance(raw_tags, dict):
        return {str(k): str(v) for k, v in raw_tags.items()}
    if isinstance(raw_tags, list):
        out: dict[str, str] = {}
        for item in raw_tags:
            if isinstance(item, dict) and "Key" in item:
                out[str(item["Key"])] = str(item.get("Value", ""))
        return out
    return {}


def compute_resource_hash(
    *,
    resource_type: str,
    resource_name: str,
    tags: dict[str, str],
    configuration: dict[str, Any],
    status: str,
) -> str:
    canonical = json.dumps(
        {
            "resource_type": resource_type,
            "resource_name": resource_name,
            "tags": tags,
            "configuration": configuration,
            "status": status,
        },
        sort_keys=True,
        default=str,
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


@dataclass
class DiscoveredResourceItem:
    region: str
    resource_id: str
    resource_arn: str | None
    resource_type: str
    resource_name: str
    tags: dict[str, str]
    configuration: dict[str, Any]
    status: str = "ACTIVE"


@dataclass
class DiscoveredRelationshipItem:
    source_resource_id: str
    target_resource_id: str
    relation_type: str
    metadata: dict[str, Any] = field(default_factory=dict)


@dataclass
class DiscoveryOutput:
    regions_scanned: list[str]
    resources: list[DiscoveredResourceItem]
    relationships: list[DiscoveredRelationshipItem]
    partial_errors: list[dict[str, Any]]


def call_with_backoff(
    fn: Callable[[], Any],
    *,
    max_attempts: int = 4,
    base_delay_seconds: float = 0.05,
) -> Any:
    attempt = 0
    while True:
        try:
            return fn()
        except ClientError as exc:
            code = str(exc.response.get("Error", {}).get("Code", "")) if hasattr(exc, "response") else ""
            attempt += 1
            if code in THROTTLE_CODES and attempt < max_attempts:
                time.sleep(base_delay_seconds * (2 ** (attempt - 1)))
                continue
            raise


def _paginate(client: Any, op_name: str, result_key: str, **kwargs: Any) -> list[Any]:
    if hasattr(client, "get_paginator") and client.can_paginate(op_name):
        items: list[Any] = []
        paginator = client.get_paginator(op_name)
        for page in call_with_backoff(lambda: list(paginator.paginate(**kwargs))):
            items.extend(page.get(result_key, []))
        return items

    items = []
    next_token: str | None = None
    while True:
        call_kwargs = dict(kwargs)
        if next_token:
            call_kwargs["NextToken"] = next_token
        resp = call_with_backoff(lambda: getattr(client, op_name)(**call_kwargs))
        items.extend(resp.get(result_key, []))
        next_token = resp.get("NextToken") or resp.get("NextMarker") or resp.get("Marker")
        if not next_token:
            break
    return items


class AwsDiscoveryAdapter:
    """Extensible read-only multi-region AWS discovery engine with throttling backoff."""

    def __init__(self, settings: Settings, sts_service: AwsStsService | None = None) -> None:
        self._settings = settings
        self._sts = sts_service or AwsStsService(settings)

    def _client(self, service: str, creds: StsTemporaryCredentials, region: str) -> Any:
        return self._sts._scoped_client(service, creds=creds, region=region)

    def _discover_regions(self, creds: StsTemporaryCredentials, configured_regions: list[str], default_region: str) -> list[str]:
        if configured_regions and "*" not in configured_regions:
            return configured_regions
        try:
            ec2 = self._client("ec2", creds, default_region)
            resp = call_with_backoff(lambda: ec2.describe_regions(AllRegions=False))
            regions = [r["RegionName"] for r in resp.get("Regions", []) if r.get("RegionName")]
            return regions or [default_region]
        except (ClientError, BotoCoreError):
            return [default_region]

    def discover_account(
        self,
        *,
        aws_account_id: str,
        role_arn: str,
        external_id: str,
        default_region: str,
        configured_regions: list[str],
    ) -> DiscoveryOutput:
        sts_result = self._sts.assume_and_verify_role(
            aws_account_id=aws_account_id,
            role_arn=role_arn,
            external_id=external_id,
            session_name=f"argyron-disc-{aws_account_id}",
            region=default_region,
        )
        creds = sts_result.credentials
        regions = self._discover_regions(creds, configured_regions, default_region)

        resources: list[DiscoveredResourceItem] = []
        relationships: list[DiscoveredRelationshipItem] = []
        partial_errors: list[dict[str, Any]] = []

        # Account-wide global services (run once against default_region)
        self._collect_s3(creds, aws_account_id, default_region, resources, partial_errors)
        self._collect_iam(creds, aws_account_id, default_region, resources, partial_errors)
        self._collect_route53(creds, aws_account_id, default_region, resources, partial_errors)

        for region in regions:
            self._collect_ec2_network_compute(
                creds, aws_account_id, region, resources, relationships, partial_errors
            )
            self._collect_elbv2(creds, aws_account_id, region, resources, relationships, partial_errors)
            self._collect_rds(creds, aws_account_id, region, resources, relationships, partial_errors)
            self._collect_lambda(creds, aws_account_id, region, resources, relationships, partial_errors)
            self._collect_ecs(creds, aws_account_id, region, resources, relationships, partial_errors)
            self._collect_eks(creds, aws_account_id, region, resources, relationships, partial_errors)
            self._collect_cloudwatch(creds, aws_account_id, region, resources, relationships, partial_errors)
            self._enrich_tags_api(creds, region, resources, partial_errors)

        return DiscoveryOutput(
            regions_scanned=regions,
            resources=resources,
            relationships=relationships,
            partial_errors=partial_errors,
        )

    def _record_partial_error(
        self,
        partial_errors: list[dict[str, Any]],
        *,
        service: str,
        region: str,
        exc: Exception,
    ) -> None:
        code = exc.__class__.__name__
        if isinstance(exc, ClientError) and hasattr(exc, "response"):
            code = str(exc.response.get("Error", {}).get("Code", code))
        partial_errors.append({"service": service, "region": region, "code": code})

    def _collect_ec2_network_compute(
        self,
        creds: StsTemporaryCredentials,
        account_id: str,
        region: str,
        resources: list[DiscoveredResourceItem],
        relationships: list[DiscoveredRelationshipItem],
        partial_errors: list[dict[str, Any]],
    ) -> None:
        ec2 = self._client("ec2", creds, region)

        # VPCs
        try:
            for vpc in _paginate(ec2, "describe_vpcs", "Vpcs"):
                tags = _tags_to_dict(vpc.get("Tags"))
                vpc_id = vpc["VpcId"]
                resources.append(
                    DiscoveredResourceItem(
                        region=region,
                        resource_id=vpc_id,
                        resource_arn=f"arn:aws:ec2:{region}:{account_id}:vpc/{vpc_id}",
                        resource_type="ec2:vpc",
                        resource_name=tags.get("Name", vpc_id),
                        tags=tags,
                        configuration={
                            "cidr_block": vpc.get("CidrBlock"),
                            "is_default": bool(vpc.get("IsDefault", False)),
                            "state": vpc.get("State"),
                        },
                        status="ACTIVE" if vpc.get("State") == "available" else str(vpc.get("State", "ACTIVE")).upper(),
                    )
                )
        except Exception as exc:
            self._record_partial_error(partial_errors, service="ec2:vpc", region=region, exc=exc)

        # Subnets
        try:
            for sn in _paginate(ec2, "describe_subnets", "Subnets"):
                tags = _tags_to_dict(sn.get("Tags"))
                sn_id = sn["SubnetId"]
                vpc_id = sn.get("VpcId")
                resources.append(
                    DiscoveredResourceItem(
                        region=region,
                        resource_id=sn_id,
                        resource_arn=f"arn:aws:ec2:{region}:{account_id}:subnet/{sn_id}",
                        resource_type="ec2:subnet",
                        resource_name=tags.get("Name", sn_id),
                        tags=tags,
                        configuration={
                            "vpc_id": vpc_id,
                            "cidr_block": sn.get("CidrBlock"),
                            "availability_zone": sn.get("AvailabilityZone"),
                            "map_public_ip_on_launch": bool(sn.get("MapPublicIpOnLaunch", False)),
                        },
                    )
                )
                if vpc_id:
                    relationships.append(
                        DiscoveredRelationshipItem(vpc_id, sn_id, "contains")
                    )
        except Exception as exc:
            self._record_partial_error(partial_errors, service="ec2:subnet", region=region, exc=exc)

        # Security Groups
        try:
            for sg in _paginate(ec2, "describe_security_groups", "SecurityGroups"):
                tags = _tags_to_dict(sg.get("Tags"))
                sg_id = sg["GroupId"]
                vpc_id = sg.get("VpcId")
                resources.append(
                    DiscoveredResourceItem(
                        region=region,
                        resource_id=sg_id,
                        resource_arn=f"arn:aws:ec2:{region}:{account_id}:security-group/{sg_id}",
                        resource_type="ec2:security_group",
                        resource_name=tags.get("Name") or sg.get("GroupName") or sg_id,
                        tags=tags,
                        configuration={
                            "group_name": sg.get("GroupName"),
                            "vpc_id": vpc_id,
                            "ip_permissions": sg.get("IpPermissions", []),
                            "ip_permissions_egress": sg.get("IpPermissionsEgress", []),
                        },
                    )
                )
                if vpc_id:
                    relationships.append(
                        DiscoveredRelationshipItem(vpc_id, sg_id, "contains")
                    )
        except Exception as exc:
            self._record_partial_error(partial_errors, service="ec2:security_group", region=region, exc=exc)

        # EC2 Instances
        try:
            for resv in _paginate(ec2, "describe_instances", "Reservations"):
                for inst in resv.get("Instances", []):
                    tags = _tags_to_dict(inst.get("Tags"))
                    inst_id = inst["InstanceId"]
                    state_name = str(inst.get("State", {}).get("Name", "running"))
                    vpc_id = inst.get("VpcId")
                    subnet_id = inst.get("SubnetId")
                    sg_ids = [s.get("GroupId") for s in inst.get("SecurityGroups", []) if s.get("GroupId")]
                    resources.append(
                        DiscoveredResourceItem(
                            region=region,
                            resource_id=inst_id,
                            resource_arn=f"arn:aws:ec2:{region}:{account_id}:instance/{inst_id}",
                            resource_type="ec2:instance",
                            resource_name=tags.get("Name", inst_id),
                            tags=tags,
                            configuration={
                                "instance_type": inst.get("InstanceType"),
                                "state": state_name,
                                "vpc_id": vpc_id,
                                "subnet_id": subnet_id,
                                "public_ip": inst.get("PublicIpAddress"),
                                "private_ip": inst.get("PrivateIpAddress"),
                                "security_group_ids": sg_ids,
                                "iam_instance_profile": (inst.get("IamInstanceProfile") or {}).get("Arn"),
                            },
                            status=state_name.upper(),
                        )
                    )
                    if subnet_id:
                        relationships.append(DiscoveredRelationshipItem(subnet_id, inst_id, "hosts"))
                    elif vpc_id:
                        relationships.append(DiscoveredRelationshipItem(vpc_id, inst_id, "contains"))
                    for sg_id in sg_ids:
                        relationships.append(DiscoveredRelationshipItem(sg_id, inst_id, "protects"))
        except Exception as exc:
            self._record_partial_error(partial_errors, service="ec2:instance", region=region, exc=exc)

        # EBS Volumes
        try:
            for vol in _paginate(ec2, "describe_volumes", "Volumes"):
                tags = _tags_to_dict(vol.get("Tags"))
                vol_id = vol["VolumeId"]
                attachments = vol.get("Attachments", [])
                resources.append(
                    DiscoveredResourceItem(
                        region=region,
                        resource_id=vol_id,
                        resource_arn=f"arn:aws:ec2:{region}:{account_id}:volume/{vol_id}",
                        resource_type="ec2:ebs_volume",
                        resource_name=tags.get("Name", vol_id),
                        tags=tags,
                        configuration={
                            "size_gb": vol.get("Size"),
                            "volume_type": vol.get("VolumeType"),
                            "encrypted": bool(vol.get("Encrypted", False)),
                            "kms_key_id": vol.get("KmsKeyId"),
                            "state": vol.get("State"),
                            "attachments": [a.get("InstanceId") for a in attachments if a.get("InstanceId")],
                        },
                        status=str(vol.get("State", "available")).upper(),
                    )
                )
                for att in attachments:
                    if att.get("InstanceId"):
                        relationships.append(DiscoveredRelationshipItem(att["InstanceId"], vol_id, "attaches"))
        except Exception as exc:
            self._record_partial_error(partial_errors, service="ec2:ebs_volume", region=region, exc=exc)

    def _collect_elbv2(
        self,
        creds: StsTemporaryCredentials,
        account_id: str,
        region: str,
        resources: list[DiscoveredResourceItem],
        relationships: list[DiscoveredRelationshipItem],
        partial_errors: list[dict[str, Any]],
    ) -> None:
        try:
            elbv2 = self._client("elbv2", creds, region)
            for lb in _paginate(elbv2, "describe_load_balancers", "LoadBalancers"):
                arn = lb["LoadBalancerArn"]
                vpc_id = lb.get("VpcId")
                resources.append(
                    DiscoveredResourceItem(
                        region=region,
                        resource_id=arn,
                        resource_arn=arn,
                        resource_type="elbv2:loadbalancer",
                        resource_name=lb.get("LoadBalancerName", arn),
                        tags={},
                        configuration={
                            "dns_name": lb.get("DNSName"),
                            "scheme": lb.get("Scheme"),
                            "type": lb.get("Type"),
                            "vpc_id": vpc_id,
                            "security_groups": lb.get("SecurityGroups", []),
                            "availability_zones": [az.get("ZoneName") for az in lb.get("AvailabilityZones", [])],
                        },
                    )
                )
                if vpc_id:
                    relationships.append(DiscoveredRelationshipItem(vpc_id, arn, "contains"))
                for sg_id in lb.get("SecurityGroups", []):
                    relationships.append(DiscoveredRelationshipItem(sg_id, arn, "protects"))
        except Exception as exc:
            self._record_partial_error(partial_errors, service="elbv2", region=region, exc=exc)

    def _collect_rds(
        self,
        creds: StsTemporaryCredentials,
        account_id: str,
        region: str,
        resources: list[DiscoveredResourceItem],
        relationships: list[DiscoveredRelationshipItem],
        partial_errors: list[dict[str, Any]],
    ) -> None:
        try:
            rds = self._client("rds", creds, region)
            for db in _paginate(rds, "describe_db_instances", "DBInstances"):
                db_id = db["DBInstanceIdentifier"]
                arn = db.get("DBInstanceArn") or f"arn:aws:rds:{region}:{account_id}:db:{db_id}"
                vpc_id = (db.get("DBSubnetGroup") or {}).get("VpcId")
                sg_ids = [s.get("VpcSecurityGroupId") for s in db.get("VpcSecurityGroups", []) if s.get("VpcSecurityGroupId")]
                resources.append(
                    DiscoveredResourceItem(
                        region=region,
                        resource_id=db_id,
                        resource_arn=arn,
                        resource_type="rds:db_instance",
                        resource_name=db_id,
                        tags=_tags_to_dict(db.get("TagList")),
                        configuration={
                            "engine": db.get("Engine"),
                            "engine_version": db.get("EngineVersion"),
                            "instance_class": db.get("DBInstanceClass"),
                            "multi_az": bool(db.get("MultiAZ", False)),
                            "publicly_accessible": bool(db.get("PubliclyAccessible", False)),
                            "storage_encrypted": bool(db.get("StorageEncrypted", False)),
                            "allocated_storage_gb": db.get("AllocatedStorage"),
                            "vpc_id": vpc_id,
                        },
                        status=str(db.get("DBInstanceStatus", "available")).upper(),
                    )
                )
                if vpc_id:
                    relationships.append(DiscoveredRelationshipItem(vpc_id, db_id, "contains"))
                for sg_id in sg_ids:
                    relationships.append(DiscoveredRelationshipItem(sg_id, db_id, "protects"))
        except Exception as exc:
            self._record_partial_error(partial_errors, service="rds", region=region, exc=exc)

    def _collect_s3(
        self,
        creds: StsTemporaryCredentials,
        account_id: str,
        default_region: str,
        resources: list[DiscoveredResourceItem],
        partial_errors: list[dict[str, Any]],
    ) -> None:
        try:
            s3 = self._client("s3", creds, default_region)
            resp = call_with_backoff(lambda: s3.list_buckets())
            for bucket in resp.get("Buckets", []):
                name = bucket["Name"]
                loc = default_region
                public_block: dict[str, Any] = {}
                encrypted: bool | None = None
                try:
                    loc_resp = call_with_backoff(lambda: s3.get_bucket_location(Bucket=name))
                    loc = loc_resp.get("LocationConstraint") or "us-east-1"
                except Exception:
                    pass
                try:
                    pab = call_with_backoff(lambda: s3.get_public_access_block(Bucket=name))
                    public_block = pab.get("PublicAccessBlockConfiguration", {})
                except Exception:
                    public_block = {"not_configured": True}
                try:
                    call_with_backoff(lambda: s3.get_bucket_encryption(Bucket=name))
                    encrypted = True
                except ClientError as exc:
                    code = exc.response.get("Error", {}).get("Code", "") if hasattr(exc, "response") else ""
                    if code == "ServerSideEncryptionConfigurationNotFoundError":
                        encrypted = False
                except Exception:
                    pass

                resources.append(
                    DiscoveredResourceItem(
                        region=loc,
                        resource_id=name,
                        resource_arn=f"arn:aws:s3:::{name}",
                        resource_type="s3:bucket",
                        resource_name=name,
                        tags={},
                        configuration={
                            "public_access_block": public_block,
                            "encryption_enabled": encrypted,
                        },
                    )
                )
        except Exception as exc:
            self._record_partial_error(partial_errors, service="s3", region=default_region, exc=exc)

    def _collect_lambda(
        self,
        creds: StsTemporaryCredentials,
        account_id: str,
        region: str,
        resources: list[DiscoveredResourceItem],
        relationships: list[DiscoveredRelationshipItem],
        partial_errors: list[dict[str, Any]],
    ) -> None:
        try:
            lam = self._client("lambda", creds, region)
            for fn in _paginate(lam, "list_functions", "Functions"):
                name = fn["FunctionName"]
                vpc_cfg = fn.get("VpcConfig") or {}
                resources.append(
                    DiscoveredResourceItem(
                        region=region,
                        resource_id=name,
                        resource_arn=fn.get("FunctionArn"),
                        resource_type="lambda:function",
                        resource_name=name,
                        tags={},
                        configuration={
                            "runtime": fn.get("Runtime"),
                            "memory_size_mb": fn.get("MemorySize"),
                            "timeout_seconds": fn.get("Timeout"),
                            "role_arn": fn.get("Role"),
                            "vpc_id": vpc_cfg.get("VpcId"),
                        },
                    )
                )
                if vpc_cfg.get("VpcId"):
                    relationships.append(DiscoveredRelationshipItem(vpc_cfg["VpcId"], name, "contains"))
                if fn.get("Role"):
                    relationships.append(DiscoveredRelationshipItem(name, fn["Role"], "assumes_role"))
        except Exception as exc:
            self._record_partial_error(partial_errors, service="lambda", region=region, exc=exc)

    def _collect_ecs(
        self,
        creds: StsTemporaryCredentials,
        account_id: str,
        region: str,
        resources: list[DiscoveredResourceItem],
        relationships: list[DiscoveredRelationshipItem],
        partial_errors: list[dict[str, Any]],
    ) -> None:
        try:
            ecs = self._client("ecs", creds, region)
            cluster_arns = _paginate(ecs, "list_clusters", "clusterArns")
            if cluster_arns:
                desc = call_with_backoff(lambda: ecs.describe_clusters(clusters=cluster_arns[:100]))
                for c in desc.get("clusters", []):
                    c_arn = c["clusterArn"]
                    c_name = c.get("clusterName", c_arn)
                    resources.append(
                        DiscoveredResourceItem(
                            region=region,
                            resource_id=c_arn,
                            resource_arn=c_arn,
                            resource_type="ecs:cluster",
                            resource_name=c_name,
                            tags={},
                            configuration={
                                "running_tasks_count": c.get("runningTasksCount"),
                                "active_services_count": c.get("activeServicesCount"),
                                "status": c.get("status"),
                            },
                            status=str(c.get("status", "ACTIVE")).upper(),
                        )
                    )
                    svc_arns = _paginate(ecs, "list_services", "serviceArns", cluster=c_arn)
                    if svc_arns:
                        svc_desc = call_with_backoff(
                            lambda: ecs.describe_services(cluster=c_arn, services=svc_arns[:10])
                        )
                        for s in svc_desc.get("services", []):
                            s_arn = s["serviceArn"]
                            resources.append(
                                DiscoveredResourceItem(
                                    region=region,
                                    resource_id=s_arn,
                                    resource_arn=s_arn,
                                    resource_type="ecs:service",
                                    resource_name=s.get("serviceName", s_arn),
                                    tags={},
                                    configuration={
                                        "cluster_arn": c_arn,
                                        "desired_count": s.get("desiredCount"),
                                        "running_count": s.get("runningCount"),
                                        "launch_type": s.get("launchType"),
                                    },
                                    status=str(s.get("status", "ACTIVE")).upper(),
                                )
                            )
                            relationships.append(DiscoveredRelationshipItem(c_arn, s_arn, "hosts"))
        except Exception as exc:
            self._record_partial_error(partial_errors, service="ecs", region=region, exc=exc)

    def _collect_eks(
        self,
        creds: StsTemporaryCredentials,
        account_id: str,
        region: str,
        resources: list[DiscoveredResourceItem],
        relationships: list[DiscoveredRelationshipItem],
        partial_errors: list[dict[str, Any]],
    ) -> None:
        try:
            eks = self._client("eks", creds, region)
            names = _paginate(eks, "list_clusters", "clusters")
            for name in names:
                desc = call_with_backoff(lambda: eks.describe_cluster(name=name)).get("cluster", {})
                vpc_cfg = desc.get("resourcesVpcConfig") or {}
                resources.append(
                    DiscoveredResourceItem(
                        region=region,
                        resource_id=name,
                        resource_arn=desc.get("arn"),
                        resource_type="eks:cluster",
                        resource_name=name,
                        tags=_tags_to_dict(desc.get("tags")),
                        configuration={
                            "version": desc.get("version"),
                            "vpc_id": vpc_cfg.get("vpcId"),
                            "endpoint_public_access": vpc_cfg.get("endpointPublicAccess"),
                            "status": desc.get("status"),
                        },
                        status=str(desc.get("status", "ACTIVE")).upper(),
                    )
                )
                if vpc_cfg.get("vpcId"):
                    relationships.append(DiscoveredRelationshipItem(vpc_cfg["vpcId"], name, "contains"))
        except Exception as exc:
            self._record_partial_error(partial_errors, service="eks", region=region, exc=exc)

    def _collect_iam(
        self,
        creds: StsTemporaryCredentials,
        account_id: str,
        default_region: str,
        resources: list[DiscoveredResourceItem],
        partial_errors: list[dict[str, Any]],
    ) -> None:
        try:
            iam = self._client("iam", creds, default_region)
            for role in _paginate(iam, "list_roles", "Roles"):
                resources.append(
                    DiscoveredResourceItem(
                        region="global",
                        resource_id=role["RoleId"],
                        resource_arn=role["Arn"],
                        resource_type="iam:role",
                        resource_name=role["RoleName"],
                        tags=_tags_to_dict(role.get("Tags")),
                        configuration={
                            "path": role.get("Path"),
                            "assume_role_policy_document": role.get("AssumeRolePolicyDocument"),
                            "max_session_duration": role.get("MaxSessionDuration"),
                        },
                    )
                )
        except Exception as exc:
            self._record_partial_error(partial_errors, service="iam", region="global", exc=exc)

    def _collect_route53(
        self,
        creds: StsTemporaryCredentials,
        account_id: str,
        default_region: str,
        resources: list[DiscoveredResourceItem],
        partial_errors: list[dict[str, Any]],
    ) -> None:
        try:
            r53 = self._client("route53", creds, default_region)
            for zone in _paginate(r53, "list_hosted_zones", "HostedZones"):
                zid = zone["Id"]
                resources.append(
                    DiscoveredResourceItem(
                        region="global",
                        resource_id=zid,
                        resource_arn=f"arn:aws:route53:::hostedzone/{zid.split('/')[-1]}",
                        resource_type="route53:hostedzone",
                        resource_name=zone.get("Name", zid),
                        tags={},
                        configuration={
                            "resource_record_set_count": zone.get("ResourceRecordSetCount"),
                            "private_zone": bool((zone.get("Config") or {}).get("PrivateZone", False)),
                        },
                    )
                )
        except Exception as exc:
            self._record_partial_error(partial_errors, service="route53", region="global", exc=exc)

    def _collect_cloudwatch(
        self,
        creds: StsTemporaryCredentials,
        account_id: str,
        region: str,
        resources: list[DiscoveredResourceItem],
        relationships: list[DiscoveredRelationshipItem],
        partial_errors: list[dict[str, Any]],
    ) -> None:
        try:
            cw = self._client("cloudwatch", creds, region)
            for alarm in _paginate(cw, "describe_alarms", "MetricAlarms"):
                arn = alarm.get("AlarmArn") or f"arn:aws:cloudwatch:{region}:{account_id}:alarm:{alarm['AlarmName']}"
                resources.append(
                    DiscoveredResourceItem(
                        region=region,
                        resource_id=alarm["AlarmName"],
                        resource_arn=arn,
                        resource_type="cloudwatch:alarm",
                        resource_name=alarm["AlarmName"],
                        tags={},
                        configuration={
                            "namespace": alarm.get("Namespace"),
                            "metric_name": alarm.get("MetricName"),
                            "state_value": alarm.get("StateValue"),
                            "dimensions": alarm.get("Dimensions", []),
                        },
                        status=str(alarm.get("StateValue", "OK")).upper(),
                    )
                )
                for dim in alarm.get("Dimensions", []):
                    if dim.get("Value"):
                        relationships.append(
                            DiscoveredRelationshipItem(alarm["AlarmName"], str(dim["Value"]), "monitors")
                        )
        except Exception as exc:
            self._record_partial_error(partial_errors, service="cloudwatch", region=region, exc=exc)

    def _enrich_tags_api(
        self,
        creds: StsTemporaryCredentials,
        region: str,
        resources: list[DiscoveredResourceItem],
        partial_errors: list[dict[str, Any]],
    ) -> None:
        by_arn = {r.resource_arn: r for r in resources if r.resource_arn}
        if not by_arn:
            return
        try:
            tagging = self._client("resourcegroupstaggingapi", creds, region)
            for mapping in _paginate(tagging, "get_resources", "ResourceTagMappingList"):
                arn = mapping.get("ResourceARN")
                if arn and arn in by_arn:
                    merged = dict(by_arn[arn].tags)
                    merged.update(_tags_to_dict(mapping.get("Tags")))
                    by_arn[arn].tags = merged
        except Exception as exc:
            self._record_partial_error(partial_errors, service="resourcegroupstaggingapi", region=region, exc=exc)
