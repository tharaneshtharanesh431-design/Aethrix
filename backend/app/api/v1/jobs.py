from __future__ import annotations

import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import TenantContext, require_tenant_role
from app.db.session import get_db
from app.models.organization import OrganizationRole
from app.schemas.operations import BackgroundJobCreate, BackgroundJobPublic
from app.services.jobs_service import (
    dispatch_background_job,
    get_background_job,
    list_background_jobs,
)

router = APIRouter(prefix="/api/v1/jobs", tags=["Background Job Queue"])


@router.get("", response_model=list[BackgroundJobPublic])
def list_jobs(
    limit: int = Query(default=40, ge=1, le=100),
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[BackgroundJobPublic]:
    return list_background_jobs(db, organization_id=tenant.organization.id, limit=limit)


@router.get("/{job_id}", response_model=BackgroundJobPublic)
def get_job(
    job_id: uuid.UUID,
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> BackgroundJobPublic:
    return get_background_job(
        db, organization_id=tenant.organization.id, job_id=job_id
    )


@router.post(
    "/dispatch",
    response_model=BackgroundJobPublic,
    status_code=status.HTTP_202_ACCEPTED,
)
def dispatch_job(
    payload: BackgroundJobCreate,
    background_tasks: BackgroundTasks,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ENGINEER, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> BackgroundJobPublic:
    return dispatch_background_job(
        db,
        organization_id=tenant.organization.id,
        user_id=tenant.user.id,
        payload=payload,
        background_tasks=background_tasks,
    )
