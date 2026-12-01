from __future__ import annotations

import logging
import uuid
from typing import Any

from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import utc_now
from app.db.session import SessionLocal, set_rls_organization_context
from app.intelligence.ai.retriever import index_organization_evidence
from app.models.aws import AwsConnection, AwsConnectionStatus
from app.models.operations import BackgroundJob
from app.services.events_service import emit_platform_event
from app.services.finops_service import sync_finops_for_organization
from app.services.inventory_service import create_discovery_run_record, execute_discovery_run
from app.services.reliability_service import sync_reliability_for_organization
from app.services.security_service import sync_security_for_organization
from app.services.topology_service import sync_topology_for_organization
from app.workers.celery_app import celery_app

_logger = logging.getLogger("argyron.workers")


def execute_background_job(job_id: str) -> dict[str, Any]:
    """Executes a tracked tenant background job with retry & dead-letter accounting."""
    settings = get_settings()
    uid = uuid.UUID(job_id)

    with SessionLocal() as db:
        job = db.get(BackgroundJob, uid)
        if job is None:
            return {"status": "NOT_FOUND"}
        set_rls_organization_context(db, job.organization_id)
        if job.status == "SUCCEEDED":
            return job.result or {"status": "ALREADY_SUCCEEDED"}

        job.status = "RUNNING"
        job.attempts += 1
        job.started_at = utc_now()
        db.commit()

        try:
            payload = job.payload or {}
            conn_raw = payload.get("aws_connection_id")
            conn_uuid = uuid.UUID(conn_raw) if conn_raw else None
            out: dict[str, Any] = {}

            if job.job_type == "aws_discovery":
                target_conn_id = conn_uuid
                if target_conn_id is None:
                    target_conn_id = db.scalar(
                        select(AwsConnection.id).where(
                            AwsConnection.organization_id == job.organization_id,
                            AwsConnection.status == AwsConnectionStatus.CONNECTED.value,
                        )
                    )
                if target_conn_id is None:
                    raise ValueError("No connected AWS account found for discovery job.")
                run = create_discovery_run_record(
                    db,
                    organization_id=job.organization_id,
                    aws_connection_id=target_conn_id,
                    actor_user_id=job.created_by_user_id,
                )
                execute_discovery_run(db, run_id=run.id, settings=settings)
                out = {"discovery_run_id": str(run.id)}
            elif job.job_type == "finops_sync":
                out = sync_finops_for_organization(
                    db,
                    organization_id=job.organization_id,
                    actor_user_id=job.created_by_user_id,
                    settings=settings,
                    aws_connection_id=conn_uuid,
                )
            elif job.job_type == "security_sync":
                out = sync_security_for_organization(
                    db,
                    organization_id=job.organization_id,
                    actor_user_id=job.created_by_user_id,
                    settings=settings,
                    aws_connection_id=conn_uuid,
                )
            elif job.job_type == "sre_sync":
                out = sync_reliability_for_organization(
                    db,
                    organization_id=job.organization_id,
                    actor_user_id=job.created_by_user_id,
                    settings=settings,
                    aws_connection_id=conn_uuid,
                )
            elif job.job_type == "twin_sync":
                snap = sync_topology_for_organization(
                    db,
                    organization_id=job.organization_id,
                    actor_user_id=job.created_by_user_id,
                    aws_connection_id=conn_uuid,
                )
                out = {"snapshot_id": str(snap.id), "version": snap.version}
            elif job.job_type == "ai_index":
                cnt = index_organization_evidence(db, organization_id=job.organization_id)
                out = {"indexed_count": cnt}
            else:
                raise ValueError(f"Unsupported background job_type: {job.job_type}")

            job.status = "SUCCEEDED"
            job.result = out
            job.error_message = None
            job.completed_at = utc_now()
            emit_platform_event(
                db,
                organization_id=job.organization_id,
                domain="system",
                event_type=f"job.{job.job_type}.succeeded",
                title=f"Background job {job.job_type} completed",
                severity="INFO",
                actor_user_id=job.created_by_user_id,
                resource_type="background_job",
                resource_id=str(job.id),
                details=out,
            )
            db.commit()
            return out
        except Exception as exc:
            _logger.exception("Background job %s failed (attempt %s)", job_id, job.attempts)
            job.error_message = str(exc)[:1000]
            job.status = "DEAD_LETTER" if job.attempts >= job.max_attempts else "FAILED"
            job.completed_at = utc_now()
            emit_platform_event(
                db,
                organization_id=job.organization_id,
                domain="system",
                event_type=f"job.{job.job_type}.failed",
                title=f"Background job {job.job_type} failed",
                severity="ERROR",
                actor_user_id=job.created_by_user_id,
                resource_type="background_job",
                resource_id=str(job.id),
                details={"error": str(exc)[:300], "attempts": job.attempts},
            )
            db.commit()
            raise


@celery_app.task(
    bind=True,
    name="argyron.execute_job",
    max_retries=3,
    default_retry_delay=15,
)
def celery_execute_job(self: Any, job_id: str) -> dict[str, Any]:
    try:
        return execute_background_job(job_id)
    except Exception as exc:
        if self.request.retries < self.max_retries:
            countdown = 5 * (2**self.request.retries)
            raise self.retry(exc=exc, countdown=countdown)
        return {"status": "DEAD_LETTER", "error": str(exc)[:300]}
