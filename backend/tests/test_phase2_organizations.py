from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from tests.test_phase1_users_sessions import _create_verified_user, _login


def test_organization_lifecycle_workspaces_and_switching(client: TestClient) -> None:
    u1 = _create_verified_user(
        client, username="org.owner", email="owner@argyron.ai", mobile="+14155550201"
    )
    client.cookies.clear()
    login1 = _login(client, u1["email"], u1["password"])
    csrf = login1["csrf_token"]

    # Default organization auto-provisioned on /organizations/current
    cur = client.get("/api/v1/organizations/current")
    assert cur.status_code == 200, cur.text
    cur_json = cur.json()
    default_org_id = cur_json["organization"]["id"]
    assert cur_json["role"] == "OWNER"
    assert "*" in cur_json["permissions"]
    assert len(cur_json["workspaces"]) == 1

    # Create a second enterprise organization
    created = client.post(
        "/api/v1/organizations",
        json={
            "name": "Argyron Enterprise Prod",
            "slug": "argyron-prod",
            "default_workspace_name": "Core AWS Account",
            "default_aws_region": "eu-west-1",
        },
        headers={"X-CSRF-Token": csrf},
    )
    assert created.status_code == 201, created.text
    second_org = created.json()["organization"]
    second_org_id = second_org["id"]
    assert created.json()["settings"]["default_aws_region"] == "eu-west-1"

    # Create additional workspace inside second organization
    ws = client.post(
        f"/api/v1/organizations/{second_org_id}/workspaces",
        json={"name": "DR Standby", "environment": "staging"},
        headers={"X-CSRF-Token": csrf},
    )
    assert ws.status_code == 201, ws.text
    assert ws.json()["environment"] == "staging"

    # List organizations & switch active back to default_org_id
    listed = client.get("/api/v1/organizations").json()
    assert len(listed["organizations"]) == 2
    assert listed["active_organization_id"] == second_org_id

    sw = client.post(
        "/api/v1/organizations/switch",
        json={"organization_id": default_org_id},
        headers={"X-CSRF-Token": csrf},
    )
    assert sw.status_code == 200
    assert sw.json()["active_organization_id"] == default_org_id

    # Settings update + Audit logs check
    upd_settings = client.patch(
        f"/api/v1/organizations/{second_org_id}/settings",
        json={"cost_budget_monthly_usd": 25000.0, "retention_days": 180},
        headers={"X-CSRF-Token": csrf},
    )
    assert upd_settings.status_code == 200
    assert upd_settings.json()["cost_budget_monthly_usd"] == 25000.0

    audits = client.get(f"/api/v1/organizations/{second_org_id}/audit-logs").json()
    actions = {item["action"] for item in audits["items"]}
    assert {"org.created", "workspace.created", "settings.updated"}.issubset(actions)


def test_invitations_rbac_ownership_transfer_and_cross_tenant_isolation(
    client: TestClient,
    db_session: Session,
) -> None:
    # Verify PostgreSQL RLS policies exist on tenant tables
    rls_rows = db_session.execute(
        text(
            "SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public'"
        )
    ).fetchall()
    policy_tables = {row[0] for row in rls_rows}
    assert {
        "workspaces",
        "organization_invitations",
        "organization_settings",
        "audit_logs",
    }.issubset(policy_tables)

    owner = _create_verified_user(
        client, username="alice.owner", email="alice@argyron.ai", mobile="+14155550211"
    )
    client.cookies.clear()
    member = _create_verified_user(
        client, username="bob.viewer", email="bob@argyron.ai", mobile="+14155550212"
    )
    client.cookies.clear()
    outsider = _create_verified_user(
        client, username="eve.outsider", email="eve@argyron.ai", mobile="+14155550213"
    )

    # Alice initializes her org
    client.cookies.clear()
    alice_login = _login(client, owner["email"], owner["password"])
    alice_csrf = alice_login["csrf_token"]
    alice_org_id = client.get("/api/v1/organizations/current").json()["organization"]["id"]

    # Invite Bob as VIEWER
    inv = client.post(
        f"/api/v1/organizations/{alice_org_id}/members/invite",
        json={"email": member["email"], "role": "VIEWER"},
        headers={"X-CSRF-Token": alice_csrf},
    )
    assert inv.status_code == 201, inv.text
    inv_token = inv.json()["development_preview_token"]
    assert inv_token

    # Eve (wrong email) CANNOT accept Bob's invitation, and CANNOT access Alice's org via header or path!
    client.cookies.clear()
    eve_login = _login(client, outsider["email"], outsider["password"])
    eve_csrf = eve_login["csrf_token"]

    assert (
        client.post(
            "/api/v1/organizations/invitations/accept",
            json={"token": inv_token},
            headers={"X-CSRF-Token": eve_csrf},
        ).status_code
        == 403
    )
    # Cross-tenant header spoofing blocked
    assert (
        client.get(
            "/api/v1/organizations/current",
            headers={"X-Organization-Id": alice_org_id},
        ).status_code
        == 403
    )
    assert client.get(f"/api/v1/organizations/{alice_org_id}").status_code == 403
    assert client.get(f"/api/v1/organizations/{alice_org_id}/members").status_code == 403
    assert client.get(f"/api/v1/organizations/{alice_org_id}/audit-logs").status_code == 403
    assert (
        client.post(
            "/api/v1/organizations/switch",
            json={"organization_id": alice_org_id},
            headers={"X-CSRF-Token": eve_csrf},
        ).status_code
        == 403
    )

    # Bob accepts invitation -> becomes VIEWER
    client.cookies.clear()
    bob_login = _login(client, member["email"], member["password"])
    bob_csrf = bob_login["csrf_token"]
    bob_user_id = bob_login["user"]["id"]

    acc = client.post(
        "/api/v1/organizations/invitations/accept",
        json={"token": inv_token},
        headers={"X-CSRF-Token": bob_csrf},
    )
    assert acc.status_code == 200, acc.text
    assert acc.json()["role"] == "VIEWER"

    # Bob (VIEWER) can read org/members, CANNOT mutate settings, invite, or create workspaces
    assert client.get(f"/api/v1/organizations/{alice_org_id}/members").status_code == 200
    assert (
        client.post(
            f"/api/v1/organizations/{alice_org_id}/workspaces",
            json={"name": "Unauthorized WS", "environment": "sandbox"},
            headers={"X-CSRF-Token": bob_csrf},
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/api/v1/organizations/{alice_org_id}/settings",
            json={"retention_days": 30},
            headers={"X-CSRF-Token": bob_csrf},
        ).status_code
        == 403
    )

    # Alice promotes Bob to ENGINEER, then ADMIN, then transfers ownership
    client.cookies.clear()
    alice_login = _login(client, owner["email"], owner["password"])
    alice_csrf = alice_login["csrf_token"]
    alice_user_id = alice_login["user"]["id"]

    # Last OWNER cannot demote self
    assert (
        client.patch(
            f"/api/v1/organizations/{alice_org_id}/members/{alice_user_id}",
            json={"role": "ADMIN"},
            headers={"X-CSRF-Token": alice_csrf},
        ).status_code
        == 400
    )

    upd_eng = client.patch(
        f"/api/v1/organizations/{alice_org_id}/members/{bob_user_id}",
        json={"role": "ENGINEER"},
        headers={"X-CSRF-Token": alice_csrf},
    )
    assert upd_eng.status_code == 200
    assert upd_eng.json()["role"] == "ENGINEER"

    # Bob as ENGINEER can create a workspace, still cannot change org name (ADMIN)
    client.cookies.clear()
    bob_login = _login(client, member["email"], member["password"])
    bob_csrf = bob_login["csrf_token"]
    assert (
        client.post(
            f"/api/v1/organizations/{alice_org_id}/workspaces",
            json={"name": "Telemetry Sandbox", "environment": "sandbox"},
            headers={"X-CSRF-Token": bob_csrf},
        ).status_code
        == 201
    )
    assert (
        client.patch(
            f"/api/v1/organizations/{alice_org_id}",
            json={"name": "Hijacked Name"},
            headers={"X-CSRF-Token": bob_csrf},
        ).status_code
        == 403
    )

    # Alice transfers ownership to Bob
    client.cookies.clear()
    alice_login = _login(client, owner["email"], owner["password"])
    alice_csrf = alice_login["csrf_token"]
    tx = client.post(
        f"/api/v1/organizations/{alice_org_id}/transfer-ownership",
        json={"target_user_id": bob_user_id},
        headers={"X-CSRF-Token": alice_csrf},
    )
    assert tx.status_code == 200
    assert tx.json()["organization"]["owner_user_id"] == bob_user_id
    assert tx.json()["role"] == "ADMIN"
