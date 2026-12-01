from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.db.session import set_rls_organization_context
from app.models.operations import PlatformEvent
from app.models.organization import AuditLog
from app.schemas.operations import PlatformEventPublic


def emit_platform_event(
    db: Session,
    *,
    organization_id: uuid.UUID,
    domain: str,
    event_type: str,
    title: str,
    severity: str = "INFO",
    actor_user_id: uuid.UUID | None = None,
    resource_type: str | None = None,
    resource_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> PlatformEvent:
    ev = PlatformEvent(
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        domain=domain[:32],
        event_type=event_type[:64],
        severity=severity.upper()[:24],
        resource_type=resource_type[:64] if resource_type else None,
        resource_id=resource_id[:256] if resource_id else None,
        title=title[:256],
        details=details or {},
        occurred_at=utc_now(),
    )
    db.add(ev)
    return ev


def list_unified_events(
    db: Session,
    *,
    organization_id: uuid.UUID,
    domain: str | None = None,
    severity: str | None = None,
    limit: int = 50,
) -> list[PlatformEventPublic]:
    set_rls_organization_context(db, organization_id)

    items: list[PlatformEventPublic] = []

    pe_filters = [PlatformEvent.organization_id == organization_id]
    if domain and domain.lower() != "all":
        pe_filters.append(PlatformEvent.domain == domain.lower())
    if severity and severity.lower() != "all":
        pe_filters.append(PlatformEvent.severity == severity.upper())

    for pe in db.scalars(
        select(PlatformEvent)
        .where(*pe_filters)
        .order_by(PlatformEvent.occurred_at.desc())
        .limit(limit)
    ):
        items.append(
            PlatformEventPublic(
                id=pe.id,
                domain=pe.domain,
                event_type=pe.event_type,
                severity=pe.severity,
                resource_type=pe.resource_type,
                resource_id=pe.resource_id,
                title=pe.title,
                details=pe.details,
                source="platform_event",
                occurred_at=pe.occurred_at,
            )
        )

    for al in db.scalars(
        select(AuditLog)
        .where(AuditLog.organization_id == organization_id)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
    ):
        al_domain = al.action.split(".")[0] if "." in al.action else "system"
        if domain and domain.lower() != "all" and al_domain.lower() != domain.lower():
            continue
        if severity and severity.lower() not in {"all", "info"}:
            continue
        items.append(
            PlatformEventPublic(
                id=al.id,
                domain=al_domain,
                event_type=al.action,
                severity="INFO",
                resource_type=al.resource_type,
                resource_id=al.resource_id,
                title=al.action.replace(".", " / ").replace("_", " ").title(),
                details=al.details,
                source="audit_log",
                occurred_at=al.created_at,
            )
        )

    items.sort(key=lambda x: x.occurred_at, reverse=True)
    return items[:limit]
