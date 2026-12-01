from __future__ import annotations

from dataclasses import dataclass, field
from datetime import timedelta
from typing import Any

from botocore.exceptions import ClientError

from app.core.config import Settings
from app.core.security import utc_now
from app.integrations.aws.discovery import _paginate, call_with_backoff
from app.integrations.aws.sts_client import AwsStsService
from app.models.inventory import AwsResource


@dataclass
class ReliabilitySyncOutput:
    alarms: list[dict[str, Any]] = field(default_factory=list)
    metrics: list[dict[str, Any]] = field(default_factory=list)
    log_groups: list[dict[str, Any]] = field(default_factory=list)
    partial_errors: list[dict[str, Any]] = field(default_factory=list)


_METRIC_SPECS: dict[str, list[tuple[str, str, str, str]]] = {
    # resource_type -> [(namespace, metric_name, dimension_name, statistic)]
    "ec2:instance": [("AWS/EC2", "CPUUtilization", "InstanceId", "Average")],
    "rds:db_instance": [
        ("AWS/RDS", "CPUUtilization", "DBInstanceIdentifier", "Average"),
        ("AWS/RDS", "DatabaseConnections", "DBInstanceIdentifier", "Average"),
    ],
    "lambda:function": [
        ("AWS/Lambda", "Errors", "FunctionName", "Sum"),
        ("AWS/Lambda", "Duration", "FunctionName", "Average"),
    ],
    "elbv2:loadbalancer": [
        ("AWS/ApplicationELB", "HTTPCode_Target_5XX_Count", "LoadBalancer", "Sum"),
    ],
}


class AwsReliabilityAdapter:
    """Collects CloudWatch Alarms, real Metric datapoints, and Log Group metadata."""

    def __init__(self, settings: Settings, sts_service: AwsStsService | None = None) -> None:
        self._settings = settings
        self._sts = sts_service or AwsStsService(settings)

    def fetch_reliability_signals(
        self,
        *,
        aws_account_id: str,
        role_arn: str,
        external_id: str,
        regions: list[str],
        default_region: str,
        resources: list[AwsResource],
    ) -> ReliabilitySyncOutput:
        sts_result = self._sts.assume_and_verify_role(
            aws_account_id=aws_account_id,
            role_arn=role_arn,
            external_id=external_id,
            session_name=f"argyron-sre-{aws_account_id}",
            region=default_region,
        )
        creds = sts_result.credentials
        out = ReliabilitySyncOutput()
        now = utc_now()
        window_start = now - timedelta(hours=3)

        scan_regions = [r for r in regions if r and r != "*" and r != "global"] or [default_region]
        res_by_region_and_type: dict[str, list[AwsResource]] = {}
        for res in resources:
            if res.status == "REMOVED":
                continue
            res_by_region_and_type.setdefault(res.region, []).append(res)

        for region in scan_regions:
            cw = self._sts._scoped_client("cloudwatch", creds=creds, region=region)
            # 1. Alarms
            try:
                for alarm in _paginate(cw, "describe_alarms", "MetricAlarms"):
                    dims = {
                        str(d.get("Name", "")): str(d.get("Value", ""))
                        for d in alarm.get("Dimensions", [])
                        if d.get("Name")
                    }
                    out.alarms.append(
                        {
                            "region": region,
                            "alarm_name": alarm.get("AlarmName", "unnamed-alarm"),
                            "alarm_arn": alarm.get("AlarmArn"),
                            "namespace": alarm.get("Namespace"),
                            "metric_name": alarm.get("MetricName"),
                            "state_value": alarm.get("StateValue", "INSUFFICIENT_DATA"),
                            "state_reason": alarm.get("StateReason"),
                            "threshold": alarm.get("Threshold"),
                            "comparison_operator": alarm.get("ComparisonOperator"),
                            "dimensions": dims,
                            "state_updated_at": alarm.get("StateUpdatedTimestamp"),
                        }
                    )
            except Exception as exc:
                code = (
                    exc.response.get("Error", {}).get("Code", exc.__class__.__name__)
                    if isinstance(exc, ClientError)
                    else exc.__class__.__name__
                )
                out.partial_errors.append({"service": "cloudwatch:alarms", "region": region, "code": str(code)})

            # 2. Metric statistics for active resources in this region
            for res in res_by_region_and_type.get(region, [])[:30]:
                specs = _METRIC_SPECS.get(res.resource_type)
                if not specs:
                    continue
                for namespace, metric_name, dim_name, stat in specs:
                    try:
                        resp = call_with_backoff(
                            lambda ns=namespace, mn=metric_name, dn=dim_name, st=stat, r_id=res.resource_id: cw.get_metric_statistics(
                                Namespace=ns,
                                MetricName=mn,
                                Dimensions=[{"Name": dn, "Value": r_id}],
                                StartTime=window_start,
                                EndTime=now,
                                Period=300,
                                Statistics=[st],
                            )
                        )
                        for dp in resp.get("Datapoints", []):
                            val = dp.get(stat)
                            ts = dp.get("Timestamp")
                            if val is None or ts is None:
                                continue
                            out.metrics.append(
                                {
                                    "aws_resource_id": res.id,
                                    "resource_id": res.resource_id,
                                    "region": region,
                                    "namespace": namespace,
                                    "metric_name": metric_name,
                                    "dimensions": {dim_name: res.resource_id},
                                    "statistic": stat,
                                    "value": float(val),
                                    "unit": str(dp.get("Unit") or "None"),
                                    "collected_at": ts,
                                }
                            )
                    except Exception as exc:
                        code = (
                            exc.response.get("Error", {}).get("Code", exc.__class__.__name__)
                            if isinstance(exc, ClientError)
                            else exc.__class__.__name__
                        )
                        out.partial_errors.append(
                            {
                                "service": f"cloudwatch:metrics:{metric_name}",
                                "region": region,
                                "code": str(code),
                            }
                        )

            # 3. CloudWatch Logs metadata (describe_log_groups)
            try:
                logs = self._sts._scoped_client("logs", creds=creds, region=region)
                for lg in _paginate(logs, "describe_log_groups", "logGroups"):
                    out.log_groups.append(
                        {
                            "region": region,
                            "log_group_name": lg.get("logGroupName"),
                            "arn": lg.get("arn"),
                            "stored_bytes": lg.get("storedBytes", 0),
                            "retention_in_days": lg.get("retentionInDays"),
                        }
                    )
            except Exception as exc:
                code = (
                    exc.response.get("Error", {}).get("Code", exc.__class__.__name__)
                    if isinstance(exc, ClientError)
                    else exc.__class__.__name__
                )
                out.partial_errors.append({"service": "logs:describe_log_groups", "region": region, "code": str(code)})

        return out
