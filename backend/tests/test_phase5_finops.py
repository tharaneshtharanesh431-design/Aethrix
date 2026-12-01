from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from botocore.exceptions import ClientError
from fastapi.testclient import TestClient

from app.integrations.aws.sts_client import AwsStsService
from tests.test_phase1_users_sessions import _create_verified_user, _login
from tests.test_phase3_aws_sts import _MockStsClient
from tests.test_phase4_inventory import _MockAwsServiceClient


class _MockCeClient:
    def __init__(self, *, unavailable: bool = False) -> None:
        self.unavailable = unavailable

    def get_cost_and_usage(self, **kwargs: Any) -> dict[str, Any]:
        if self.unavailable:
            raise ClientError({"Error": {"Code": "DataUnavailableException", "Message": "CE disabled"}}, "GetCostAndUsage")
        today = date.today()
        results = []
        # 5 baseline days at ~$40 + day 6 spike at $280 on AmazonEC2
        for offset in range(6, 0, -1):
            d = today - timedelta(days=offset)
            ec2_cost = "280.0" if offset == 1 else "40.0"
            results.append(
                {
                    "TimePeriod": {"Start": d.isoformat()},
                    "Groups": [
                        {
                            "Keys": ["AmazonEC2", "us-east-1"],
                            "Metrics": {
                                "UnblendedCost": {"Amount": ec2_cost, "Unit": "USD"},
                                "AmortizedCost": {"Amount": ec2_cost, "Unit": "USD"},
                                "UsageQuantity": {"Amount": "24.0", "Unit": "Hrs"},
                            },
                        },
                        {
                            "Keys": ["AmazonRDS", "us-east-1"],
                            "Metrics": {
                                "UnblendedCost": {"Amount": "25.0", "Unit": "USD"},
                                "AmortizedCost": {"Amount": "25.0", "Unit": "USD"},
                                "UsageQuantity": {"Amount": "24.0", "Unit": "Hrs"},
                            },
                        },
                    ],
                }
            )
        return {"ResultsByTime": results}

    def get_cost_forecast(self, **kwargs: Any) -> dict[str, Any]:
        return {"Total": {"Amount": "2450.0"}}

    def get_anomalies(self, **kwargs: Any) -> dict[str, Any]:
        return {"Anomalies": []}


class _MockBudgetsClient:
    def describe_budgets(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "Budgets": [
                {
                    "BudgetName": "Monthly-Prod-Guardrail",
                    "BudgetType": "COST",
                    "BudgetLimit": {"Amount": "1000.0", "Unit": "USD"},
                    "CalculatedSpend": {
                        "ActualSpend": {"Amount": "630.0"},
                        "ForecastedSpend": {"Amount": "920.0"},
                    },
                }
            ]
        }


class _UnattachedEbsInventoryMock(_MockAwsServiceClient):
    def describe_volumes(self, **kwargs: Any) -> dict[str, Any]:
        return {
            "Volumes": [
                {
                    "VolumeId": "vol-unattached-1",
                    "Size": 500,
                    "VolumeType": "gp3",
                    "Encrypted": True,
                    "State": "available",
                    "Attachments": [],
                }
            ]
        }


def test_finops_cost_anomalies_forecast_recommendations_and_isolation(
    client: TestClient,
    monkeypatch,
) -> None:
    u1 = _create_verified_user(
        client, username="fin.eng", email="fin.eng@argyron.ai", mobile="+14155550501"
    )
    client.cookies.clear()
    u2 = _create_verified_user(
        client, username="fin.other", email="fin.other@argyron.ai", mobile="+14155550502"
    )

    client.cookies.clear()
    l1 = _login(client, u1["email"], u1["password"])
    csrf1 = l1["csrf_token"]

    # Honest unavailable state before AWS connection
    empty = client.get("/api/v1/finops/overview").json()
    assert empty["data_available"] is False
    assert empty["aws_connected"] is False
    assert empty["total_spend_usd"] is None

    # Connect mock AWS + run discovery (with unattached EBS)
    mock_sts = _MockStsClient(account_id="123456789012")
    ce_state = {"unavailable": False}
    monkeypatch.setattr(AwsStsService, "_base_sts_client", lambda self, region: mock_sts)

    def _mock_scoped(self, service_name: str, creds: Any, region: str) -> Any:
        if service_name == "sts":
            return mock_sts
        if service_name == "ce":
            return _MockCeClient(unavailable=ce_state["unavailable"])
        if service_name == "budgets":
            return _MockBudgetsClient()
        return _UnattachedEbsInventoryMock(service_name, {})

    monkeypatch.setattr(AwsStsService, "_scoped_client", _mock_scoped)

    chal = client.post(
        "/api/v1/integrations/aws/challenges",
        json={"target_account_id": "123456789012"},
        headers={"X-CSRF-Token": csrf1},
    ).json()
    conn = client.post(
        "/api/v1/integrations/aws/connections",
        json={
            "display_name": "FinOps Prod",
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
            "/api/v1/finops/sync",
            json={"aws_connection_id": conn["id"], "lookback_days": 30},
            headers={"X-CSRF-Token": csrf1},
        ).status_code
        == 202
    )

    ov = client.get("/api/v1/finops/overview").json()
    assert ov["data_available"] is True
    assert ov["total_spend_usd"] == 630.0  # 5*40 + 280 + 6*25 = 480 + 150 = 630
    assert ov["budget_utilization_percent"] == 63.0
    assert ov["anomaly_count"] >= 1
    assert ov["open_recommendations_count"] >= 1
    assert len(ov["service_breakdown"]) == 2

    anomalies = client.get("/api/v1/finops/anomalies").json()
    assert anomalies[0]["service"] == "AmazonEC2"
    assert anomalies[0]["evidence"]["z_score"] >= 2.0

    forecast = client.get("/api/v1/finops/forecast").json()
    assert forecast["available"] is True
    assert len(forecast["points"]) == 30

    recs = client.get("/api/v1/finops/recommendations").json()
    assert recs[0]["category"] == "UNATTACHED_EBS_VOLUME"
    assert "Estimated savings only" in recs[0]["savings_disclaimer"]

    upd_rec = client.patch(
        f"/api/v1/finops/recommendations/{recs[0]['id']}",
        json={"status": "REVIEWED"},
        headers={"X-CSRF-Token": csrf1},
    )
    assert upd_rec.status_code == 200
    assert upd_rec.json()["status"] == "REVIEWED"

    # Cross-tenant isolation
    client.cookies.clear()
    _login(client, u2["email"], u2["password"])
    assert client.get("/api/v1/finops/overview").json()["data_available"] is False
    assert client.get("/api/v1/finops/anomalies").json() == []
    assert client.get("/api/v1/finops/recommendations").json() == []
