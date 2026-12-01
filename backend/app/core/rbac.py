from __future__ import annotations

from app.models.organization import OrganizationRole

ROLE_HIERARCHY: dict[str, int] = {
    OrganizationRole.VIEWER.value: 10,
    OrganizationRole.ENGINEER.value: 20,
    OrganizationRole.ADMIN.value: 30,
    OrganizationRole.OWNER.value: 40,
}

ROLE_PERMISSIONS: dict[str, list[str]] = {
    OrganizationRole.VIEWER.value: [
        "org:read",
        "members:read",
        "inventory:read",
        "finops:read",
        "security:read",
        "sre:read",
        "twin:read",
        "investigator:read",
        "events:read",
        "billing:read",
    ],
    OrganizationRole.ENGINEER.value: [
        "org:read",
        "members:read",
        "workspaces:write",
        "integrations:write",
        "discovery:run",
        "inventory:read",
        "finops:read",
        "finops:sync",
        "security:read",
        "security:sync",
        "sre:read",
        "sre:sync",
        "twin:read",
        "twin:sync",
        "investigator:read",
        "investigator:run",
        "events:read",
        "jobs:read",
        "billing:read",
    ],
    OrganizationRole.ADMIN.value: [
        "org:read",
        "org:write",
        "settings:write",
        "members:read",
        "members:invite",
        "members:manage",
        "audit:read",
        "workspaces:write",
        "integrations:write",
        "discovery:run",
        "inventory:read",
        "finops:read",
        "finops:sync",
        "security:read",
        "security:sync",
        "sre:read",
        "sre:sync",
        "twin:read",
        "twin:sync",
        "investigator:read",
        "investigator:run",
        "events:read",
        "jobs:read",
        "billing:read",
    ],
    OrganizationRole.OWNER.value: [
        "*",
        "org:read",
        "org:write",
        "org:transfer_ownership",
        "settings:write",
        "members:read",
        "members:invite",
        "members:manage",
        "audit:read",
        "workspaces:write",
        "integrations:write",
        "discovery:run",
        "inventory:read",
        "finops:read",
        "finops:sync",
        "security:read",
        "security:sync",
        "sre:read",
        "sre:sync",
        "twin:read",
        "twin:sync",
        "investigator:read",
        "investigator:run",
        "events:read",
        "jobs:read",
        "billing:read",
        "billing:write",
    ],
}


def has_minimum_role(actual_role: str, required_role: OrganizationRole) -> bool:
    return ROLE_HIERARCHY.get(actual_role, 0) >= ROLE_HIERARCHY.get(required_role.value, 999)


def get_role_permissions(role: str) -> list[str]:
    return list(ROLE_PERMISSIONS.get(role, []))
