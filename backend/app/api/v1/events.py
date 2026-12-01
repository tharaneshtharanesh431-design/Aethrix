from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import TenantContext, require_tenant_role
from app.db.session import get_db
from app.models.organization import OrganizationRole
from app.schemas.operations import PlatformEventPublic
from app.services.events_service import list_unified_events

router = APIRouter(prefix="/api/v1/events", tags=["Platform Events & Audit Timeline"])


@router.get("", response_model=list[PlatformEventPublic])
def list_events(
    domain: str | None = Query(default=None),
    severity: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[PlatformEventPublic]:
    return list_unified_events(
        db,
        organization_id=tenant.organization.id,
        domain=domain,
        severity=severity,
        limit=limit,
    )
