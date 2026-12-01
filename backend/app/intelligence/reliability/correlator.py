from __future__ import annotations

from collections import defaultdict
from typing import Any

from app.models.inventory import AwsResource, AwsResourceRelationship


def derive_service_dependencies(
    resources: list[AwsResource],
    relationships: list[AwsResourceRelationship],
) -> list[dict[str, Any]]:
    by_id: dict[str, AwsResource] = {r.resource_id: r for r in resources}
    deps: list[dict[str, Any]] = []
    seen: set[tuple[str, str, str]] = set()

    for rel in relationships:
        src = by_id.get(rel.source_resource_id)
        tgt = by_id.get(rel.target_resource_id)
        src_label = src.resource_name if src else rel.source_resource_id
        tgt_label = tgt.resource_name if tgt else rel.target_resource_id
        key = (rel.source_resource_id, rel.target_resource_id, rel.relation_type)
        if key in seen:
            continue
        seen.add(key)

        proto = "https" if (src and src.resource_type == "elbv2:loadbalancer") else "tcp"
        deps.append(
            {
                "aws_connection_id": rel.aws_connection_id,
                "source_service": src_label[:128],
                "target_service": tgt_label[:128],
                "source_resource_id": rel.source_resource_id[:256],
                "target_resource_id": rel.target_resource_id[:256],
                "protocol": proto,
                "dependency_type": rel.relation_type[:64],
                "evidence": {
                    "relation": rel.relation_type,
                    "source_type": src.resource_type if src else "unknown",
                    "target_type": tgt.resource_type if tgt else "unknown",
                    **(rel.metadata_json or {}),
                },
            }
        )
    return deps


def _extract_resource_id_from_dimensions(dims: dict[str, Any]) -> str | None:
    for key in ("InstanceId", "DBInstanceIdentifier", "FunctionName", "LoadBalancer", "ClusterName"):
        if dims.get(key):
            return str(dims[key])
    for v in dims.values():
        if v:
            return str(v)
    return None


def correlate_reliability_incidents(
    *,
    alarms: list[dict[str, Any]],
    metrics: list[dict[str, Any]],
    dependencies: list[dict[str, Any]],
    resources: list[AwsResource],
) -> list[dict[str, Any]]:
    res_map = {r.resource_id: r for r in resources}
    adj: dict[str, list[str]] = defaultdict(list)
    for d in dependencies:
        adj[d["source_resource_id"]].append(d["target_resource_id"])
        adj[d["target_resource_id"]].append(d["source_resource_id"])

    latest_metrics_by_res: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for m in metrics:
        latest_metrics_by_res[m["resource_id"]].append(m)

    incidents: list[dict[str, Any]] = []
    seen_keys: set[tuple[str, str]] = set()

    # 1. Correlate firing CloudWatch Alarms
    for al in alarms:
        if str(al.get("state_value", "")).upper() != "ALARM":
            continue
        dims = al.get("dimensions") or {}
        res_id = _extract_resource_id_from_dimensions(dims)
        res_obj = res_map.get(res_id) if res_id else None
        svc_name = res_obj.resource_name if res_obj else (al.get("namespace") or "CloudWatch")
        neighbors = adj.get(res_id or "", [])
        neighbor_metrics = [
            {
                "resource_id": nid,
                "metric": nm["metric_name"],
                "value": nm["value"],
                "unit": nm["unit"],
            }
            for nid in neighbors
            for nm in latest_metrics_by_res.get(nid, [])[:2]
        ]
        res_metrics = [
            {
                "metric": rm["metric_name"],
                "value": rm["value"],
                "unit": rm["unit"],
            }
            for rm in latest_metrics_by_res.get(res_id or "", [])[:3]
        ]

        title = f"CloudWatch Alarm: {al['alarm_name']}"
        key = (title, res_id or al["alarm_name"])
        if key in seen_keys:
            continue
        seen_keys.add(key)

        incidents.append(
            {
                "title": title[:256],
                "severity": "HIGH",
                "affected_service": svc_name[:128],
                "affected_resource_id": res_id,
                "root_cause_summary": (
                    f"Alarm '{al['alarm_name']}' is in ALARM state ({al.get('metric_name') or 'metric'}) "
                    f"affecting {res_id or svc_name}. Connected neighbors observed: {len(neighbors)}."
                ),
                "correlation_evidence": {
                    "alarm_name": al["alarm_name"],
                    "alarm_arn": al.get("alarm_arn"),
                    "state_reason": al.get("state_reason"),
                    "threshold": al.get("threshold"),
                    "resource_metrics": res_metrics,
                    "connected_resources": neighbors[:10],
                    "neighbor_metrics": neighbor_metrics[:10],
                },
            }
        )

    # 2. Correlate metric saturation/error anomalies if no active alarm already captured that resource
    for res_id, m_list in latest_metrics_by_res.items():
        res_obj = res_map.get(res_id)
        svc_name = res_obj.resource_name if res_obj else res_id
        for m in m_list:
            triggered = False
            sev = "MEDIUM"
            if m["metric_name"] == "CPUUtilization" and m["value"] >= 88.0:
                triggered = True
                sev = "HIGH"
            elif m["metric_name"] == "HTTPCode_Target_5XX_Count" and m["value"] >= 5.0:
                triggered = True
                sev = "HIGH"
            elif m["metric_name"] == "Errors" and m["value"] >= 3.0:
                triggered = True
                sev = "MEDIUM"
            if not triggered:
                continue

            title = f"Elevated {m['metric_name']} on {svc_name}"
            key = (title, res_id)
            if key in seen_keys:
                continue
            seen_keys.add(key)
            neighbors = adj.get(res_id, [])
            incidents.append(
                {
                    "title": title[:256],
                    "severity": sev,
                    "affected_service": svc_name[:128],
                    "affected_resource_id": res_id,
                    "root_cause_summary": (
                        f"Observed {m['metric_name']}={m['value']} {m['unit']} on {res_id} "
                        f"across namespace {m['namespace']}."
                    ),
                    "correlation_evidence": {
                        "namespace": m["namespace"],
                        "metric_name": m["metric_name"],
                        "observed_value": m["value"],
                        "unit": m["unit"],
                        "collected_at": str(m["collected_at"]),
                        "connected_resources": neighbors[:10],
                    },
                }
            )

    return incidents
