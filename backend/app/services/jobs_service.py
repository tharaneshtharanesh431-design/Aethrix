from __future__ import annotations

import uuid

from fastapi import BackgroundTasks
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.session import set_rls_organization_context
from app.models.operations import BackgroundJob
from app.schemas.operations import BackgroundJobCreate, BackgroundJobPublic
from app.services.auth_service import AuthServiceError
from app.workers.celery_app import is_redis_broker_reachable
from app.workers.tasks import celery_execute_job, execute_background_job


def dispatch_background_job(
    db: Session,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    payload: BackgroundJobCreate,
    background_tasks: BackgroundTasks | None = None,
) -> BackgroundJobPublic:
    set_rls_organization_context(db, organization_id)

    if payload.idempotency_key:
        existing = db.scalar(
            select(BackgroundJob).where(
                BackgroundJob.organization_id == organization_id,
                BackgroundJob.idempotency_key == payload.idempotency_key,
                BackgroundJob.status.in_(["QUEUED", "RUNNING", "SUCCEEDED"]),
            )
        )
        if existing is not None:
            return BackgroundJobPublic.model_validate(existing)

    job = BackgroundJob(
        organization_id=organization_id,
        created_by_user_id=user_id,
        job_type=payload.job_type,
        status="QUEUED",
        idempotency_key=payload.idempotency_key,
        payload={
            "aws_connection_id": str(payload.aws_connection_id)
            if payload.aws_connection_id
            else None
        },
    )
    db.add(job)
    db.flush()

    if is_redis_broker_reachable():
        async_res = celery_execute_job.delay(str(job.id))
        job.celery_task_id = str(async_res.id)
        db.commit()
    else:
        db.commit()
        if background_tasks is not None:
            background_tasks.add_task(execute_background_job, str(job.id))
        else:
            execute_background_job(str(job.id))

    db.refresh(job)
    return BackgroundJobPublic.model_validate(job)


def list_background_jobs(
    db: Session, *, organization_id: uuid.UUID, limit: int = 40
) -> list[BackgroundJobPublic]:
    set_rls_organization_context(db, organization_id)
    rows = list(
        db.scalars(
            select(BackgroundJob)
            .where(BackgroundJob.organization_id == organization_id)
            .order_by(BackgroundJob.queued_at.desc())
            .limit(limit)
        )
    )
    return [BackgroundJobPublic.model_validate(r) for r in rows]


def get_background_job(
    db: Session, *, organization_id: uuid.UUID, job_id: uuid.UUID
) -> BackgroundJobPublic:
    set_rls_organization_context(db, organization_id)
    row = db.scalar(
        select(BackgroundJob).where(
            BackgroundJob.id == job_id, BackgroundJob.organization_id == organization_id
        )
    )
    if row is None:
        raise AuthServiceError(404, "JOB_NOT_FOUND", "Background job not found.")
    return BackgroundJobPublic.model_validate(row)
