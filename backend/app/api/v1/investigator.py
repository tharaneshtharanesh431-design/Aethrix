from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import TenantContext, require_tenant_role
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.organization import OrganizationRole
from app.schemas.investigator import (
    EvidenceRecordPublic,
    InvestigationMessageCreate,
    InvestigationMessagePublic,
    InvestigationSessionCreate,
    InvestigationSessionDetailResponse,
    InvestigationSessionPublic,
    InvestigatorStatusResponse,
)
from app.services.investigator_service import (
    create_investigation_session,
    get_investigation_session_detail,
    get_investigator_status,
    list_investigation_sessions,
    list_tenant_evidence,
    submit_investigation_message,
    trigger_evidence_index,
)

router = APIRouter(prefix="/api/v1/investigator", tags=["AI Operations Investigator"])


@router.get("/status", response_model=InvestigatorStatusResponse)
def investigator_status(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> InvestigatorStatusResponse:
    return get_investigator_status(
        db, organization_id=tenant.organization.id, settings=settings
    )


@router.post("/index")
def reindex_evidence(
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> dict:
    return trigger_evidence_index(
        db, organization_id=tenant.organization.id, actor_user_id=tenant.user.id
    )


@router.get("/evidence", response_model=list[EvidenceRecordPublic])
def search_evidence(
    q: str | None = Query(default=None),
    domain: str | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[EvidenceRecordPublic]:
    return list_tenant_evidence(
        db, organization_id=tenant.organization.id, query=q, domain=domain, limit=limit
    )


@router.get("/sessions", response_model=list[InvestigationSessionPublic])
def list_sessions(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[InvestigationSessionPublic]:
    return list_investigation_sessions(db, organization_id=tenant.organization.id)


@router.post(
    "/sessions",
    response_model=InvestigationSessionPublic,
    status_code=status.HTTP_201_CREATED,
)
def create_session(
    payload: InvestigationSessionCreate,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> InvestigationSessionPublic:
    return create_investigation_session(
        db,
        organization_id=tenant.organization.id,
        user_id=tenant.user.id,
        payload=payload,
    )


@router.get("/sessions/{session_id}", response_model=InvestigationSessionDetailResponse)
def get_session(
    session_id: uuid.UUID,
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> InvestigationSessionDetailResponse:
    return get_investigation_session_detail(
        db, organization_id=tenant.organization.id, session_id=session_id
    )


@router.post(
    "/sessions/{session_id}/messages",
    response_model=InvestigationMessagePublic,
)
def send_message_to_session(
    session_id: uuid.UUID,
    payload: InvestigationMessageCreate,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> InvestigationMessagePublic:
    return submit_investigation_message(
        db,
        organization_id=tenant.organization.id,
        user_id=tenant.user.id,
        session_id=session_id,
        prompt=payload.prompt,
        domain_focus=payload.domain_focus,
        settings=settings,
    )
