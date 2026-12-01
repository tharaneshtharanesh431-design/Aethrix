from __future__ import annotations

import json
from typing import Any

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.integrations.aws.sts_client import AwsStsService
from tests.test_phase1_users_sessions import _create_verified_user, _login
from tests.test_phase3_aws_sts import _MockStsClient
from tests.test_phase6_security import (
    _MockCloudTrailClient,
    _MockConfigClient,
    _MockSecurityHubClient,
    _RiskySecurityInventoryMock,
)
from tests.test_phase7_reliability import _MockCloudWatchClient, _MockLogsClient


def test_ai_investigator_honest_unconfigured_grounding_downgrade_and_isolation(
    client: TestClient,
    monkeypatch,
) -> None:
    u1 = _create_verified_user(
        client, username="ai.eng", email="ai.eng@argyron.ai", mobile="+14155550901"
    )
    client.cookies.clear()
    u2 = _create_verified_user(
        client, username="ai.other", email="ai.other@argyron.ai", mobile="+14155550902"
    )

    client.cookies.clear()
    l1 = _login(client, u1["email"], u1["password"])
    csrf1 = l1["csrf_token"]

    # Ensure GEMINI_API_KEY is unset first -> explicit 503
    monkeypatch.setenv("GEMINI_API_KEY", "")
    get_settings.cache_clear()

    st = client.get("/api/v1/investigator/status").json()
    assert st["configured"] is False
    assert st["evidence_count"] == 0

    sess = client.post(
        "/api/v1/investigator/sessions",
        json={"title": "SSH Blast Radius RCA", "domain_focus": "security"},
        headers={"X-CSRF-Token": csrf1},
    ).json()
    sess_id = sess["id"]

    unconf = client.post(
        f"/api/v1/investigator/sessions/{sess_id}/messages",
        json={"prompt": "What resources are exposed to public SSH?"},
        headers={"X-CSRF-Token": csrf1},
    )
    assert unconf.status_code == 503
    assert unconf.json()["code"] == "AI_PROVIDER_NOT_CONFIGURED"

    # Populate real AWS inventory + security findings + SRE signals -> index evidence
    mock_sts = _MockStsClient(account_id="123456789012")
    monkeypatch.setattr(AwsStsService, "_base_sts_client", lambda self, region: mock_sts)

    def _mock_scoped(self, service_name: str, creds: Any, region: str) -> Any:
        if service_name == "sts":
            return mock_sts
        if service_name == "securityhub":
            return _MockSecurityHubClient()
        if service_name == "config":
            return _MockConfigClient()
        if service_name == "cloudtrail":
            return _MockCloudTrailClient()
        if service_name == "cloudwatch":
            return _MockCloudWatchClient()
        if service_name == "logs":
            return _MockLogsClient()
        return _RiskySecurityInventoryMock(service_name, {})

    monkeypatch.setattr(AwsStsService, "_scoped_client", _mock_scoped)

    chal = client.post(
        "/api/v1/integrations/aws/challenges",
        json={"target_account_id": "123456789012"},
        headers={"X-CSRF-Token": csrf1},
    ).json()
    conn = client.post(
        "/api/v1/integrations/aws/connections",
        json={
            "display_name": "AI Prod",
            "aws_account_id": "123456789012",
            "role_arn": "arn:aws:iam::123456789012:role/ArgyronReadOnlyIntelligenceRole",
            "external_id": chal["external_id"],
        },
        headers={"X-CSRF-Token": csrf1},
    ).json()

    assert client.post("/api/v1/inventory/sync", json={"aws_connection_id": conn["id"]}, headers={"X-CSRF-Token": csrf1}).status_code == 202
    assert client.post("/api/v1/security/sync", json={"aws_connection_id": conn["id"]}, headers={"X-CSRF-Token": csrf1}).status_code == 202
    assert client.post("/api/v1/sre/sync", json={"aws_connection_id": conn["id"]}, headers={"X-CSRF-Token": csrf1}).status_code == 202

    idx = client.post("/api/v1/investigator/index", headers={"X-CSRF-Token": csrf1}).json()
    assert idx["indexed_count"] >= 7

    evidence = client.get("/api/v1/investigator/evidence?q=unrestricted").json()
    assert len(evidence) >= 1
    real_ev_id = evidence[0]["id"]

    # Configure mock Gemini caller + verify citation enforcement & downgrade of fabricated IDs
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")
    get_settings.cache_clear()

    def _fake_gemini(*, settings, system_instruction: str, user_prompt: str) -> tuple[str, int, int]:
        assert "TENANT_EVIDENCE" in user_prompt
        payload = {
            "summary": "Verified public SSH ingress finding against sg-risk-1.",
            "verified_facts": [
                {
                    "statement": "Security Group sg-risk-1 permits 0.0.0.0/0 on TCP port 22.",
                    "evidence_ids": [real_ev_id],
                },
                {
                    "statement": "Phantom fabricated claim with invalid ID.",
                    "evidence_ids": ["00000000-0000-0000-0000-000000009999"],
                },
            ],
            "explanations": [
                {
                    "statement": "Exposed ingress increases lateral movement surface across linked compute and RDS instances.",
                    "evidence_ids": [real_ev_id],
                }
            ],
            "recommendations": [
                {
                    "action": "Restrict port 22 to corporate VPN CIDR under change ticket.",
                    "risk_level": "MANUAL_REVIEW_REQUIRED",
                    "evidence_ids": [real_ev_id],
                }
            ],
            "unverified_hypotheses": [],
        }
        return json.dumps(payload), 410, 120

    monkeypatch.setattr("app.intelligence.ai.graph._call_gemini_structured", _fake_gemini)

    reply = client.post(
        f"/api/v1/investigator/sessions/{sess_id}/messages",
        json={"prompt": "Analyze SSH exposure and blast radius."},
        headers={"X-CSRF-Token": csrf1},
    )
    assert reply.status_code == 200
    msg = reply.json()
    assert len(msg["verified_facts"]) == 1
    assert msg["verified_facts"][0]["evidence_ids"] == [real_ev_id]
    # Fabricated citation was downgraded cleanly into unverified_hypotheses!
    assert len(msg["unverified_hypotheses"]) == 1
    assert "Phantom fabricated claim" in msg["unverified_hypotheses"][0]["statement"]
    assert msg["cited_evidence_ids"] == [real_ev_id]
    assert msg["token_usage"]["input_tokens"] == 410

    detail = client.get(f"/api/v1/investigator/sessions/{sess_id}").json()
    assert len(detail["messages"]) >= 2

    # Cross-tenant isolation
    client.cookies.clear()
    l2 = _login(client, u2["email"], u2["password"])
    assert client.get("/api/v1/investigator/evidence").json() == []
    assert client.get(f"/api/v1/investigator/sessions/{sess_id}").status_code == 404
    assert (
        client.post(
            f"/api/v1/investigator/sessions/{sess_id}/messages",
            json={"prompt": "Cross tenant probe"},
            headers={"X-CSRF-Token": l2["csrf_token"]},
        ).status_code
        == 404
    )
