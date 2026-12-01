from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from app.core.config import Settings
from app.integrations.aws.discovery import call_with_backoff
from app.integrations.aws.sts_client import AwsStsService


@dataclass
class SecuritySyncOutput:
    hub_findings: list[dict[str, Any]] = field(default_factory=list)
    config_noncompliant: list[dict[str, Any]] = field(default_factory=list)
    cloudtrail_events: list[dict[str, Any]] = field(default_factory=list)
    partial_errors: list[dict[str, Any]] = field(default_factory=list)


class AwsSecurityAdapter:
    """Ingests findings from Security Hub, AWS Config, and CloudTrail metadata cleanly."""

    def __init__(self, settings: Settings, sts_service: AwsStsService | None = None) -> None:
        self._settings = settings
        self._sts = sts_service or AwsStsService(settings)

    def fetch_security_signals(
        self,
        *,
        aws_account_id: str,
        role_arn: str,
        external_id: str,
        regions: list[str],
        default_region: str,
    ) -> SecuritySyncOutput:
        sts_result = self._sts.assume_and_verify_role(
            aws_account_id=aws_account_id,
            role_arn=role_arn,
            external_id=external_id,
            session_name=f"argyron-sec-{aws_account_id}",
            region=default_region,
        )
        creds = sts_result.credentials
        out = SecuritySyncOutput()

        scan_regions = [r for r in regions if r and r != "*"] or [default_region]
        for region in scan_regions:
            # Security Hub
            try:
                sh = self._sts._scoped_client("securityhub", creds=creds, region=region)
                resp = call_with_backoff(
                    lambda: sh.get_findings(
                        Filters={"RecordState": [{"Value": "ACTIVE", "Comparison": "EQUALS"}]},
                        MaxResults=50,
                    )
                )
                for f in resp.get("Findings", []):
                    f["_region"] = region
                    out.hub_findings.append(f)
            except Exception as exc:
                out.partial_errors.append({"service": "securityhub", "region": region, "code": exc.__class__.__name__})

            # AWS Config
            try:
                cfg = self._sts._scoped_client("config", creds=creds, region=region)
                c_resp = call_with_backoff(
                    lambda: cfg.describe_compliance_by_config_rule(ComplianceTypes=["NON_COMPLIANT"])
                )
                for rule in c_resp.get("ComplianceByConfigRules", []):
                    rule["_region"] = region
                    out.config_noncompliant.append(rule)
            except Exception as exc:
                out.partial_errors.append({"service": "config", "region": region, "code": exc.__class__.__name__})

            # CloudTrail security-sensitive events metadata
            try:
                ct = self._sts._scoped_client("cloudtrail", creds=creds, region=region)
                ct_resp = call_with_backoff(lambda: ct.lookup_events(MaxResults=25))
                for ev in ct_resp.get("Events", []):
                    out.cloudtrail_events.append(
                        {
                            "event_id": ev.get("EventId"),
                            "event_name": ev.get("EventName"),
                            "event_source": ev.get("EventSource"),
                            "username": ev.get("Username"),
                            "event_time": str(ev.get("EventTime", "")),
                            "region": region,
                        }
                    )
            except Exception as exc:
                out.partial_errors.append({"service": "cloudtrail", "region": region, "code": exc.__class__.__name__})

        return out
