from __future__ import annotations

from collections import defaultdict, deque
from typing import Any

from app.models.inventory import AwsResource, AwsResourceRelationship
from app.models.reliability import CloudAlarm, Incident, ServiceDependency
from app.models.security_domain import SecurityFinding

_LAYER_MAP: dict[str, str] = {
    "route53:hostedzone": "global",
    "iam:role": "global",
    "elbv2:loadbalancer": "edge",
    "ec2:vpc": "network",
    "ec2:subnet": "network",
    "ec2:security_group": "network",
    "ec2:instance": "compute",
    "ecs:cluster": "compute",
    "ecs:service": "compute",
    "eks:cluster": "compute",
    "lambda:function": "compute",
    "rds:db_instance": "data",
    "ec2:ebs_volume": "data",
    "s3:bucket": "data",
    "cloudwatch:alarm": "observability",
}

_LAYER_Y: dict[str, float] = {
    "global": 60.0,
    "edge": 190.0,
    "network": 320.0,
    "compute": 450.0,
    "data": 580.0,
    "observability": 710.0,
}


def build_topology_graph(
    *,
    aws_account_id: str,
    resources: list[AwsResource],
    relationships: list[AwsResourceRelationship],
    dependencies: list[ServiceDependency],
    findings: list[SecurityFinding],
    alarms: list[CloudAlarm],
    incidents: list[Incident],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    findings_by_res: dict[str, list[SecurityFinding]] = defaultdict(list)
    for f in findings:
        if f.status == "OPEN":
            findings_by_res[f.resource_id].append(f)

    alarms_in_alarm: set[str] = {a.alarm_name for a in alarms if a.state_value == "ALARM"}
    incidents_by_res: dict[str, list[Incident]] = defaultdict(list)
    for inc in incidents:
        if inc.status != "RESOLVED" and inc.affected_resource_id:
            incidents_by_res[inc.affected_resource_id].append(inc)

    active_resources = [r for r in resources if r.status != "REMOVED"]
    by_layer: dict[str, list[AwsResource]] = defaultdict(list)
    for r in active_resources:
        layer = _LAYER_MAP.get(r.resource_type, "compute")
        by_layer[layer].append(r)

    nodes: list[dict[str, Any]] = []
    node_keys: set[str] = set()

    for layer, items in by_layer.items():
        items_sorted = sorted(items, key=lambda x: (x.region, x.resource_type, x.resource_id))
        y = _LAYER_Y.get(layer, 450.0)
        count = len(items_sorted)
        spacing = 210.0
        start_x = 120.0 if count <= 1 else max(80.0, 520.0 - ((count - 1) * spacing) / 2.0)

        for idx, r in enumerate(items_sorted):
            key = f"{aws_account_id}:{r.region}:{r.resource_id}"
            node_keys.add(key)
            r_findings = findings_by_res.get(r.resource_id, [])
            r_incs = incidents_by_res.get(r.resource_id, [])
            alarm_firing = r.resource_type == "cloudwatch:alarm" and r.resource_name in alarms_in_alarm

            derived_status = r.status
            if any(f.severity == "CRITICAL" for f in r_findings) or r_incs:
                derived_status = "CRITICAL"
            elif any(f.severity == "HIGH" for f in r_findings) or alarm_firing:
                derived_status = "WARNING"

            nodes.append(
                {
                    "aws_resource_id": r.id,
                    "node_key": key,
                    "resource_id": r.resource_id,
                    "aws_account_id": aws_account_id,
                    "region": r.region,
                    "resource_type": r.resource_type,
                    "label": r.resource_name or r.resource_id,
                    "layer": layer,
                    "status": derived_status,
                    "position_x": round(start_x + idx * spacing, 1),
                    "position_y": y,
                    "metadata_json": {
                        "resource_id": r.resource_id,
                        "resource_arn": r.resource_arn,
                        "open_findings": len(r_findings),
                        "open_incidents": len(r_incs),
                        "highest_severity": (
                            "CRITICAL"
                            if any(f.severity == "CRITICAL" for f in r_findings)
                            else "HIGH"
                            if any(f.severity == "HIGH" for f in r_findings)
                            else None
                        ),
                        "tags": r.tags,
                        "configuration": r.configuration,
                    },
                }
            )

    key_by_resource_id: dict[str, str] = {n["resource_id"]: n["node_key"] for n in nodes}

    edges: list[dict[str, Any]] = []
    seen_edges: set[tuple[str, str, str]] = set()

    for rel in relationships:
        src_key = key_by_resource_id.get(rel.source_resource_id)
        tgt_key = key_by_resource_id.get(rel.target_resource_id)
        if not src_key or not tgt_key or src_key == tgt_key:
            continue
        k = (src_key, tgt_key, rel.relation_type)
        if k in seen_edges:
            continue
        seen_edges.add(k)
        edges.append(
            {
                "source_node_key": src_key,
                "target_node_key": tgt_key,
                "relation": rel.relation_type,
                "metadata_json": rel.metadata_json or {},
            }
        )

    for dep in dependencies:
        src_key = key_by_resource_id.get(dep.source_resource_id)
        tgt_key = key_by_resource_id.get(dep.target_resource_id)
        if not src_key or not tgt_key or src_key == tgt_key:
            continue
        k = (src_key, tgt_key, dep.dependency_type)
        if k in seen_edges:
            continue
        seen_edges.add(k)
        edges.append(
            {
                "source_node_key": src_key,
                "target_node_key": tgt_key,
                "relation": dep.dependency_type,
                "metadata_json": dep.evidence or {},
            }
        )

    return nodes, edges


def bfs_dependencies(
    node_key: str,
    edges: list[tuple[str, str, str]],
    *,
    max_depth: int = 3,
) -> dict[str, list[str]]:
    fwd: dict[str, list[str]] = defaultdict(list)
    rev: dict[str, list[str]] = defaultdict(list)
    for src, tgt, _ in edges:
        fwd[src].append(tgt)
        rev[tgt].append(src)

    def _walk(adj: dict[str, list[str]]) -> list[str]:
        seen = {node_key}
        res: list[str] = []
        q: deque[tuple[str, int]] = deque([(node_key, 0)])
        while q:
            curr, depth = q.popleft()
            if depth >= max_depth:
                continue
            for nxt in adj.get(curr, []):
                if nxt not in seen:
                    seen.add(nxt)
                    res.append(nxt)
                    q.append((nxt, depth + 1))
        return res

    return {
        "downstream": _walk(fwd),
        "upstream": _walk(rev),
    }


def bfs_blast_radius(
    node_key: str,
    edges: list[tuple[str, str, str]],
    *,
    max_depth: int = 3,
) -> list[str]:
    undir: dict[str, list[str]] = defaultdict(list)
    for src, tgt, _ in edges:
        undir[src].append(tgt)
        undir[tgt].append(src)
    seen = {node_key}
    impacted: list[str] = []
    q: deque[tuple[str, int]] = deque([(node_key, 0)])
    while q:
        curr, depth = q.popleft()
        if depth >= max_depth:
            continue
        for nxt in undir.get(curr, []):
            if nxt not in seen:
                seen.add(nxt)
                impacted.append(nxt)
                q.append((nxt, depth + 1))
    return impacted
