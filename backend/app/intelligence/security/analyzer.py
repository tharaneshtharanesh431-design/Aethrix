from __future__ import annotations

from collections import defaultdict, deque
from typing import Any

from app.models.inventory import AwsResource, AwsResourceRelationship

SENSITIVE_PORTS = {22, 3389, 3306, 5432, 6379, 27017, 9200}


def compute_blast_radius(
    start_resource_id: str,
    relationships: list[AwsResourceRelationship],
    max_depth: int = 3,
) -> list[str]:
    adj: dict[str, list[str]] = defaultdict(list)
    for rel in relationships:
        adj[rel.source_resource_id].append(rel.target_resource_id)
        if rel.relation_type in {"protects", "hosts", "attaches"}:
            adj[rel.target_resource_id].append(rel.source_resource_id)

    visited: set[str] = {start_resource_id}
    reachable: list[str] = []
    q: deque[tuple[str, int]] = deque([(start_resource_id, 0)])
    while q:
        curr, depth = q.popleft()
        if depth >= max_depth:
            continue
        for nxt in adj.get(curr, []):
            if nxt not in visited:
                visited.add(nxt)
                reachable.append(nxt)
                q.append((nxt, depth + 1))
    return reachable


def evaluate_inventory_security(
    resources: list[AwsResource],
    relationships: list[AwsResourceRelationship],
) -> list[dict[str, Any]]:
    """Produce strictly evidence-backed findings from real discovered AWS configurations."""
    findings: list[dict[str, Any]] = []

    for res in resources:
        if res.status == "REMOVED":
            continue
        cfg = res.configuration or {}
        blast = compute_blast_radius(res.resource_id, relationships)
        blast_score = round(min(100.0, 20.0 + len(blast) * 15.0), 1)

        if res.resource_type == "ec2:security_group":
            open_rules: list[dict[str, Any]] = []
            max_sev = "LOW"
            for perm in cfg.get("ip_permissions", []):
                cidrs = [r.get("CidrIp") for r in perm.get("IpRanges", []) if r.get("CidrIp") in {"0.0.0.0/0"}]
                cidrs6 = [r.get("CidrIpv6") for r in perm.get("IpRanges", []) + perm.get("Ipv6Ranges", []) if r.get("CidrIpv6") in {"::/0"}]
                if not cidrs and not cidrs6:
                    continue
                from_p = perm.get("FromPort")
                to_p = perm.get("ToPort")
                proto = perm.get("IpProtocol")
                open_rules.append({"from_port": from_p, "to_port": to_p, "protocol": proto, "cidrs": cidrs + cidrs6})
                if proto == "-1" or from_p in SENSITIVE_PORTS or to_p in SENSITIVE_PORTS:
                    max_sev = "CRITICAL"
                elif max_sev != "CRITICAL" and from_p not in {80, 443}:
                    max_sev = "HIGH"
                elif max_sev == "LOW":
                    max_sev = "MEDIUM"

            if open_rules:
                findings.append(
                    {
                        "aws_connection_id": res.aws_connection_id,
                        "aws_resource_id": res.id,
                        "finding_key": f"sg_public_ingress:{res.region}:{res.resource_id}",
                        "resource_id": res.resource_id,
                        "resource_type": res.resource_type,
                        "region": res.region,
                        "severity": max_sev,
                        "category": "PUBLIC_EXPOSURE",
                        "title": f"Security Group {res.resource_name} allows unrestricted public ingress",
                        "description": f"Ingress rules permit 0.0.0.0/0 or ::/0 on {len(open_rules)} rule(s), impacting {len(blast)} connected resource(s).",
                        "evidence": {"security_group_id": res.resource_id, "open_rules": open_rules},
                        "source_service": "EC2SecurityGroups",
                        "compliance_status": "FAILED",
                        "blast_radius_score": blast_score,
                        "blast_radius_resources": blast,
                        "recommended_action": "Restrict ingress CIDR ranges to trusted VPN/bastion or ALB security groups under change control.",
                    }
                )

        elif res.resource_type == "ec2:ebs_volume":
            if cfg.get("encrypted") is False:
                findings.append(
                    {
                        "aws_connection_id": res.aws_connection_id,
                        "aws_resource_id": res.id,
                        "finding_key": f"ebs_unencrypted:{res.region}:{res.resource_id}",
                        "resource_id": res.resource_id,
                        "resource_type": res.resource_type,
                        "region": res.region,
                        "severity": "HIGH",
                        "category": "ENCRYPTION",
                        "title": f"Unencrypted EBS Volume {res.resource_id}",
                        "description": "EBS volume storage encryption at rest is disabled.",
                        "evidence": {"volume_id": res.resource_id, "encrypted": False, "size_gb": cfg.get("size_gb")},
                        "source_service": "EC2",
                        "compliance_status": "FAILED",
                        "blast_radius_score": blast_score,
                        "blast_radius_resources": blast,
                        "recommended_action": "Create an encrypted snapshot copy and migrate workload to an encrypted KMS-backed EBS volume.",
                    }
                )

        elif res.resource_type == "rds:db_instance":
            if cfg.get("publicly_accessible") is True:
                findings.append(
                    {
                        "aws_connection_id": res.aws_connection_id,
                        "aws_resource_id": res.id,
                        "finding_key": f"rds_public:{res.region}:{res.resource_id}",
                        "resource_id": res.resource_id,
                        "resource_type": res.resource_type,
                        "region": res.region,
                        "severity": "CRITICAL",
                        "category": "PUBLIC_EXPOSURE",
                        "title": f"RDS Instance {res.resource_id} has PubliclyAccessible enabled",
                        "description": "Relational database endpoint permits public DNS/IP routing.",
                        "evidence": {"db_instance": res.resource_id, "publicly_accessible": True, "engine": cfg.get("engine")},
                        "source_service": "RDS",
                        "compliance_status": "FAILED",
                        "blast_radius_score": min(100.0, blast_score + 20.0),
                        "blast_radius_resources": blast,
                        "recommended_action": "Disable PubliclyAccessible and place database inside private VPC subnets.",
                    }
                )
            if cfg.get("storage_encrypted") is False:
                findings.append(
                    {
                        "aws_connection_id": res.aws_connection_id,
                        "aws_resource_id": res.id,
                        "finding_key": f"rds_unencrypted:{res.region}:{res.resource_id}",
                        "resource_id": res.resource_id,
                        "resource_type": res.resource_type,
                        "region": res.region,
                        "severity": "HIGH",
                        "category": "ENCRYPTION",
                        "title": f"RDS Instance {res.resource_id} storage encryption disabled",
                        "description": "RDS persistent storage and automated snapshots lack KMS encryption.",
                        "evidence": {"db_instance": res.resource_id, "storage_encrypted": False},
                        "source_service": "RDS",
                        "compliance_status": "FAILED",
                        "blast_radius_score": blast_score,
                        "blast_radius_resources": blast,
                        "recommended_action": "Snapshot DB instance, encrypt snapshot via KMS, and restore into encrypted DB.",
                    }
                )

        elif res.resource_type == "s3:bucket":
            pab = cfg.get("public_access_block") or {}
            pab_gaps = [
                k for k in ("BlockPublicAcls", "IgnorePublicAcls", "BlockPublicPolicy", "RestrictPublicBuckets")
                if pab.get(k) is not True
            ]
            if pab.get("not_configured") or pab_gaps:
                findings.append(
                    {
                        "aws_connection_id": res.aws_connection_id,
                        "aws_resource_id": res.id,
                        "finding_key": f"s3_public_access_block:{res.resource_id}",
                        "resource_id": res.resource_id,
                        "resource_type": res.resource_type,
                        "region": res.region,
                        "severity": "HIGH",
                        "category": "PUBLIC_EXPOSURE",
                        "title": f"S3 Bucket {res.resource_id} lacks complete Public Access Block controls",
                        "description": "One or more S3 Block Public Access safeguards are missing or disabled.",
                        "evidence": {"bucket": res.resource_id, "public_access_block": pab, "gaps": pab_gaps},
                        "source_service": "S3Metadata",
                        "compliance_status": "FAILED",
                        "blast_radius_score": 65.0,
                        "blast_radius_resources": [],
                        "recommended_action": "Enable all four S3 Public Access Block settings unless intentionally serving public static assets.",
                    }
                )
            if cfg.get("encryption_enabled") is False:
                findings.append(
                    {
                        "aws_connection_id": res.aws_connection_id,
                        "aws_resource_id": res.id,
                        "finding_key": f"s3_unencrypted:{res.resource_id}",
                        "resource_id": res.resource_id,
                        "resource_type": res.resource_type,
                        "region": res.region,
                        "severity": "MEDIUM",
                        "category": "ENCRYPTION",
                        "title": f"S3 Bucket {res.resource_id} default server-side encryption missing",
                        "description": "Bucket metadata indicates no default SSE-S3/SSE-KMS encryption configuration.",
                        "evidence": {"bucket": res.resource_id, "encryption_enabled": False},
                        "source_service": "S3Metadata",
                        "compliance_status": "FAILED",
                        "blast_radius_score": 45.0,
                        "blast_radius_resources": [],
                        "recommended_action": "Configure default SSE-KMS or SSE-S3 bucket encryption.",
                    }
                )

        elif res.resource_type == "iam:role":
            trust = cfg.get("assume_role_policy_document") or {}
            stmts = trust.get("Statement", []) if isinstance(trust, dict) else []
            for stmt in stmts:
                principal = stmt.get("Principal")
                cond = stmt.get("Condition")
                if (principal == "*" or (isinstance(principal, dict) and principal.get("AWS") == "*")) and not cond:
                    findings.append(
                        {
                            "aws_connection_id": res.aws_connection_id,
                            "aws_resource_id": res.id,
                            "finding_key": f"iam_wildcard_trust:{res.resource_id}",
                            "resource_id": res.resource_id,
                            "resource_type": res.resource_type,
                            "region": "global",
                            "severity": "CRITICAL",
                            "category": "IAM_RISK",
                            "title": f"IAM Role {res.resource_name} allows wildcard Principal trust without Condition",
                            "description": "AssumeRole trust policy allows Principal='*' without condition scoping.",
                            "evidence": {"role_arn": res.resource_arn, "statement": stmt},
                            "source_service": "IAM",
                            "compliance_status": "FAILED",
                            "blast_radius_score": 90.0,
                            "blast_radius_resources": blast,
                            "recommended_action": "Scope IAM trust policy Principal to explicit AWS account/service ARNs and ExternalId conditions.",
                        }
                    )

    return findings
