from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta
from typing import Any

from botocore.exceptions import ClientError

from app.core.config import Settings
from app.integrations.aws.discovery import call_with_backoff
from app.integrations.aws.sts_client import AwsStsService


@dataclass
class CostPoint:
    period_date: date
    granularity: str
    service: str
    region: str
    unblended_cost: float
    amortized_cost: float
    usage_quantity: float
    usage_unit: str | None = None
    tag_key: str | None = None
    tag_value: str | None = None
    currency: str = "USD"


@dataclass
class BudgetPoint:
    budget_name: str
    budget_type: str
    limit_amount: float
    actual_spend: float
    forecasted_spend: float | None
    currency: str = "USD"


@dataclass
class FinOpsSyncOutput:
    cost_records: list[CostPoint] = field(default_factory=list)
    budgets: list[BudgetPoint] = field(default_factory=list)
    aws_anomalies: list[dict[str, Any]] = field(default_factory=list)
    aws_forecast_total: float | None = None
    cost_data_available: bool = False
    unavailable_reason: str | None = None


class AwsFinOpsAdapter:
    """Fetches cost, forecast, anomaly, and budget telemetry via AWS Cost Explorer & Budgets."""

    def __init__(self, settings: Settings, sts_service: AwsStsService | None = None) -> None:
        self._settings = settings
        self._sts = sts_service or AwsStsService(settings)

    def fetch_cost_data(
        self,
        *,
        aws_account_id: str,
        role_arn: str,
        external_id: str,
        default_region: str,
        lookback_days: int = 30,
    ) -> FinOpsSyncOutput:
        sts_result = self._sts.assume_and_verify_role(
            aws_account_id=aws_account_id,
            role_arn=role_arn,
            external_id=external_id,
            session_name=f"argyron-finops-{aws_account_id}",
            region=default_region,
        )
        creds = sts_result.credentials
        ce = self._sts._scoped_client("ce", creds=creds, region="us-east-1")
        budgets_client = self._sts._scoped_client("budgets", creds=creds, region="us-east-1")

        today = date.today()
        start = today - timedelta(days=lookback_days)
        end = today + timedelta(days=1)
        out = FinOpsSyncOutput()

        try:
            next_token: str | None = None
            while True:
                kwargs: dict[str, Any] = {
                    "TimePeriod": {"Start": start.isoformat(), "End": end.isoformat()},
                    "Granularity": "DAILY",
                    "Metrics": ["UnblendedCost", "AmortizedCost", "UsageQuantity"],
                    "GroupBy": [
                        {"Type": "DIMENSION", "Key": "SERVICE"},
                        {"Type": "DIMENSION", "Key": "REGION"},
                    ],
                }
                if next_token:
                    kwargs["NextPageToken"] = next_token
                resp = call_with_backoff(lambda: ce.get_cost_and_usage(**kwargs))
                for block in resp.get("ResultsByTime", []):
                    p_date = date.fromisoformat(block["TimePeriod"]["Start"])
                    for grp in block.get("Groups", []):
                        keys = grp.get("Keys", [])
                        service = keys[0] if len(keys) > 0 else "Unattributed"
                        region = keys[1] if len(keys) > 1 else default_region
                        metrics = grp.get("Metrics", {})
                        unblended = float(metrics.get("UnblendedCost", {}).get("Amount", 0.0) or 0.0)
                        amortized = float(metrics.get("AmortizedCost", {}).get("Amount", unblended) or unblended)
                        usage = float(metrics.get("UsageQuantity", {}).get("Amount", 0.0) or 0.0)
                        unit = metrics.get("UnblendedCost", {}).get("Unit") or "USD"
                        out.cost_records.append(
                            CostPoint(
                                period_date=p_date,
                                granularity="DAILY",
                                service=service,
                                region=region or "global",
                                unblended_cost=unblended,
                                amortized_cost=amortized,
                                usage_quantity=usage,
                                usage_unit=metrics.get("UsageQuantity", {}).get("Unit"),
                                currency=str(unit),
                            )
                        )
                next_token = resp.get("NextPageToken")
                if not next_token:
                    break
            out.cost_data_available = len(out.cost_records) > 0
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "CostExplorerError") if hasattr(exc, "response") else "CostExplorerError"
            out.unavailable_reason = f"AWS Cost Explorer unavailable ({code}). Ensure Cost Explorer API is enabled."
            return out
        except Exception as exc:
            out.unavailable_reason = f"AWS Cost Explorer query failed ({exc.__class__.__name__})."
            return out

        # Optional AWS Forecast
        try:
            f_start = today
            f_end = today + timedelta(days=30)
            fc = call_with_backoff(
                lambda: ce.get_cost_forecast(
                    TimePeriod={"Start": f_start.isoformat(), "End": f_end.isoformat()},
                    Metric="UNBLENDED_COST",
                    Granularity="MONTHLY",
                )
            )
            amt = (fc.get("Total") or {}).get("Amount")
            if amt is not None:
                out.aws_forecast_total = float(amt)
        except Exception:
            pass

        # Optional AWS Cost Anomaly Detection
        try:
            anom = call_with_backoff(
                lambda: ce.get_anomalies(
                    DateInterval={"StartDate": start.isoformat(), "EndDate": today.isoformat()}
                )
            )
            out.aws_anomalies = list(anom.get("Anomalies", []))
        except Exception:
            pass

        # Optional AWS Budgets
        try:
            b_resp = call_with_backoff(lambda: budgets_client.describe_budgets(AccountId=aws_account_id))
            for b in b_resp.get("Budgets", []):
                calc = b.get("CalculatedSpend") or {}
                limit_amt = float((b.get("BudgetLimit") or {}).get("Amount", 0.0) or 0.0)
                actual = float((calc.get("ActualSpend") or {}).get("Amount", 0.0) or 0.0)
                fc_amt = (calc.get("ForecastedSpend") or {}).get("Amount")
                out.budgets.append(
                    BudgetPoint(
                        budget_name=b.get("BudgetName", "AWS Budget"),
                        budget_type=b.get("BudgetType", "COST"),
                        limit_amount=limit_amt,
                        actual_spend=actual,
                        forecasted_spend=float(fc_amt) if fc_amt is not None else None,
                        currency=str((b.get("BudgetLimit") or {}).get("Unit", "USD")),
                    )
                )
        except Exception:
            pass

        return out
