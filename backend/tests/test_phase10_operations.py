from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient

from app.integrations.aws.sts_client import AwsStsService
from app.observability.logging import redact_sensitive_text
from tests.test_phase1_users_sessions import _create_verified_user, _login
from tests.test_phase3_aws_sts import _MockStsClient
from tests.test_phase4_inventory import _MockAwsServiceClient


def test_events_jobs_idempotency_billing_observability_and_isolation(
    client: TestClient,
    monkeypatch,
) -> None:
    u1 = _create_verified_user(
        client, username="ops.eng", email="ops.eng@argyron.ai", mobile="+14155551001"
    )
    client.cookies.clear()
    u2 = _create_verified_user(
        client, username="ops.other", email="ops.other@argyron.ai", mobile="+14155551002"
    )

    client.cookies.clear()
    l1 = _login(client, u1["email"], u1["password"])
    csrf1 = l1["csrf_token"]

    # 1. Observability checks
    health = client.get("/api/v1/health", headers={"X-Request-Id": "req-phase10-check"})
    assert health.status_code == 200
    assert health.headers["X-Request-Id"] == "req-phase10-check"
    assert health.json()["database"] == "connected"

    prom = client.get("/api/v1/metrics")
    assert prom.status_code == 200
    assert "argyron_http_requests_total" in prom.text

    redacted = redact_sensitive_text("gemini_api_key=secret-value password=hunter2")
    assert "secret-value" not in redacted
    assert "hunter2" not in redacted

    # 2. Mock AWS + dispatch background job via /api/v1/jobs/dispatch (idempotent)
    mock_sts = _MockStsClient(account_id="123456789012")
    monkeypatch.setattr(AwsStsService, "_base_sts_client", lambda self, region: mock_sts)

    def _mock_scoped(self, service_name: str, creds: Any, region: str) -> Any:
        if service_name == "sts":
            return mock_sts
        return _MockAwsServiceClient(service_name, {})

    monkeypatch.setattr(AwsStsService, "_scoped_client", _mock_scoped)

    chal = client.post(
        "/api/v1/integrations/aws/challenges",
        json={"target_account_id": "123456789012"},
        headers={"X-CSRF-Token": csrf1},
    ).json()
    conn = client.post(
        "/api/v1/integrations/aws/connections",
        json={
            "display_name": "Ops Prod",
            "aws_account_id": "123456789012",
            "role_arn": "arn:aws:iam::123456789012:role/ArgyronReadOnlyIntelligenceRole",
            "external_id": chal["external_id"],
        },
        headers={"X-CSRF-Token": csrf1},
    ).json()

    job1 = client.post(
        "/api/v1/jobs/dispatch",
        json={
            "job_type": "aws_discovery",
            "aws_connection_id": conn["id"],
            "idempotency_key": "sync-once-001",
        },
        headers={"X-CSRF-Token": csrf1},
    )
    assert job1.status_code == 202
    job_id = job1.json()["id"]

    # Repeated idempotency key returns same job ID cleanly
    job2 = client.post(
        "/api/v1/jobs/dispatch",
        json={
            "job_type": "aws_discovery",
            "aws_connection_id": conn["id"],
            "idempotency_key": "sync-once-001",
        },
        headers={"X-CSRF-Token": csrf1},
    )
    assert job2.json()["id"] == job_id

    job_detail = client.get(f"/api/v1/jobs/{job_id}").json()
    assert job_detail["status"] == "SUCCEEDED"

    # 3. Unified events stream
    events = client.get("/api/v1/events").json()
    assert len(events) >= 2
    assert any(ev["event_type"] == "job.aws_discovery.succeeded" for ev in events)

    # 4. Honest Billing & Metering
    plans = client.get("/api/v1/billing/plans").json()
    assert {p["code"] for p in plans} >= {"starter", "enterprise", "sovereign"}

    bill = client.get("/api/v1/billing/overview").json()
    assert bill["payment_provider_configured"] is False
    assert bill["plan"]["code"] == "starter"
    usage_map = {u["metric_name"]: u["quantity"] for u in bill["usage"]}
    assert usage_map["discovered_resources"] >= 4
    assert usage_map["discovery_runs"] >= 1

    up = client.post(
        "/api/v1/billing/subscription",
        json={"plan_code": "enterprise"},
        headers={"X-CSRF-Token": csrf1},
    )
    assert up.status_code == 200
    assert up.json()["plan"]["code"] == "enterprise"
    inv = up.json()["invoices"][0]
    assert inv["status"] == "PROVIDER_NOT_CONFIGURED"

    pay = client.post(
        f"/api/v1/billing/invoices/{inv['id']}/pay",
        headers={"X-CSRF-Token": csrf1},
    )
    assert pay.status_code == 501
    assert pay.json()["code"] == "PAYMENT_PROVIDER_NOT_CONFIGURED"

    # 5. Cross-tenant isolation
    client.cookies.clear()
    _login(client, u2["email"], u2["password"])
    assert client.get(f"/api/v1/jobs/{job_id}").status_code == 404
    assert client.get("/api/v1/billing/overview").json()["invoices"] == []
