from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import utc_now
from app.db.session import set_rls_organization_context
from app.intelligence.ai.graph import (
    PROMPT_VERSION,
    AiProviderNotConfiguredError,
    run_investigation_graph,
)
from app.intelligence.ai.retriever import index_organization_evidence, search_tenant_evidence
from app.models.investigator import (
    AiUsageLog,
    EvidenceRecord,
    InvestigationMessage,
    InvestigationSession,
)
from app.schemas.investigator import (
    EvidenceRecordPublic,
    InvestigationMessagePublic,
    InvestigationSessionCreate,
    InvestigationSessionDetailResponse,
    InvestigationSessionPublic,
    InvestigatorStatusResponse,
)
from app.services.auth_service import AuthServiceError
from app.services.org_service import record_audit_log


def get_investigator_status(
    db: Session, *, organization_id: uuid.UUID, settings: Settings
) -> InvestigatorStatusResponse:
    set_rls_organization_context(db, organization_id)
    ev_count = int(
        db.scalar(
            select(func.count(EvidenceRecord.id)).where(
                EvidenceRecord.organization_id == organization_id
            )
        )
        or 0
    )
    pgvec = False
    try:
        pgvec = bool(
            db.scalar(text("SELECT 1 FROM pg_extension WHERE extname = 'vector'"))
        )
    except Exception:
        pgvec = False

    configured = bool(settings.gemini_api_key.strip())
    return InvestigatorStatusResponse(
        configured=configured,
        provider="google_gemini",
        model=settings.gemini_model,
        evidence_count=ev_count,
        pgvector_enabled=pgvec,
        message=(
            f"Google Gemini ({settings.gemini_model}) ready with {ev_count} indexed evidence record(s)."
            if configured
            else "GEMINI_API_KEY is not configured. AI Investigator will not fabricate synthetic answers; configure GEMINI_API_KEY in backend/.env to enable."
        ),
    )


def trigger_evidence_index(
    db: Session, *, organization_id: uuid.UUID, actor_user_id: uuid.UUID
) -> dict:
    set_rls_organization_context(db, organization_id)
    indexed = index_organization_evidence(db, organization_id=organization_id)
    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="ai.evidence_indexed",
        resource_type="evidence_records",
        details={"indexed_count": indexed},
    )
    db.commit()
    return {"indexed_count": indexed}


def list_tenant_evidence(
    db: Session,
    *,
    organization_id: uuid.UUID,
    query: str | None = None,
    domain: str | None = None,
    limit: int = 30,
) -> list[EvidenceRecordPublic]:
    set_rls_organization_context(db, organization_id)
    if query:
        pairs = search_tenant_evidence(
            db,
            organization_id=organization_id,
            query_text=query,
            domain_focus=domain,
            top_k=limit,
        )
        return [EvidenceRecordPublic.model_validate(r) for r, _ in pairs]

    filters = [EvidenceRecord.organization_id == organization_id]
    if domain and domain.lower() != "all":
        filters.append(EvidenceRecord.domain == domain.lower())
    rows = list(
        db.scalars(
            select(EvidenceRecord)
            .where(*filters)
            .order_by(EvidenceRecord.updated_at.desc())
            .limit(limit)
        )
    )
    return [EvidenceRecordPublic.model_validate(r) for r in rows]


def create_investigation_session(
    db: Session,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    payload: InvestigationSessionCreate,
) -> InvestigationSessionPublic:
    set_rls_organization_context(db, organization_id)
    sess = InvestigationSession(
        organization_id=organization_id,
        created_by_user_id=user_id,
        title=payload.title.strip(),
        domain_focus=payload.domain_focus.strip().lower() if payload.domain_focus else None,
        status="OPEN",
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)
    return InvestigationSessionPublic.model_validate(sess)


def list_investigation_sessions(
    db: Session, *, organization_id: uuid.UUID
) -> list[InvestigationSessionPublic]:
    set_rls_organization_context(db, organization_id)
    rows = list(
        db.scalars(
            select(InvestigationSession)
            .where(InvestigationSession.organization_id == organization_id)
            .order_by(InvestigationSession.updated_at.desc())
            .limit(30)
        )
    )
    return [InvestigationSessionPublic.model_validate(r) for r in rows]


def get_investigation_session_detail(
    db: Session, *, organization_id: uuid.UUID, session_id: uuid.UUID
) -> InvestigationSessionDetailResponse:
    set_rls_organization_context(db, organization_id)
    sess = db.scalar(
        select(InvestigationSession).where(
            InvestigationSession.id == session_id,
            InvestigationSession.organization_id == organization_id,
        )
    )
    if sess is None:
        raise AuthServiceError(404, "INVESTIGATION_SESSION_NOT_FOUND", "Investigation session not found.")
    msgs = list(
        db.scalars(
            select(InvestigationMessage)
            .where(
                InvestigationMessage.session_id == sess.id,
                InvestigationMessage.organization_id == organization_id,
            )
            .order_by(InvestigationMessage.created_at.asc())
        )
    )
    return InvestigationSessionDetailResponse(
        session=InvestigationSessionPublic.model_validate(sess),
        messages=[InvestigationMessagePublic.model_validate(m) for m in msgs],
    )


def submit_investigation_message(
    db: Session,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    session_id: uuid.UUID,
    prompt: str,
    domain_focus: str | None,
    settings: Settings,
    llm_caller: Any = None,
) -> InvestigationMessagePublic:
    set_rls_organization_context(db, organization_id)
    sess = db.scalar(
        select(InvestigationSession).where(
            InvestigationSession.id == session_id,
            InvestigationSession.organization_id == organization_id,
        )
    )
    if sess is None:
        raise AuthServiceError(404, "INVESTIGATION_SESSION_NOT_FOUND", "Investigation session not found.")

    user_msg = InvestigationMessage(
        organization_id=organization_id,
        session_id=sess.id,
        role="user",
        content=prompt.strip(),
    )
    db.add(user_msg)
    db.flush()

    focus = (domain_focus or sess.domain_focus or "all").strip().lower()
    try:
        state = run_investigation_graph(
            db,
            organization_id=organization_id,
            question=prompt.strip(),
            domain_focus=focus,
            settings=settings,
            llm_caller=llm_caller,
        )
    except AiProviderNotConfiguredError as exc:
        db.add(
            AiUsageLog(
                organization_id=organization_id,
                session_id=sess.id,
                user_id=user_id,
                provider="google_gemini",
                model_name=settings.gemini_model,
                prompt_version=PROMPT_VERSION,
                input_tokens=0,
                output_tokens=0,
                latency_ms=0,
                status="UNCONFIGURED",
                error_code="AI_PROVIDER_NOT_CONFIGURED",
            )
        )
        db.commit()
        raise AuthServiceError(503, "AI_PROVIDER_NOT_CONFIGURED", str(exc)) from exc
    except Exception as exc:
        db.add(
            AiUsageLog(
                organization_id=organization_id,
                session_id=sess.id,
                user_id=user_id,
                provider="google_gemini",
                model_name=settings.gemini_model,
                prompt_version=PROMPT_VERSION,
                input_tokens=0,
                output_tokens=0,
                latency_ms=0,
                status="FAILED",
                error_code=exc.__class__.__name__,
            )
        )
        db.commit()
        raise AuthServiceError(
            502,
            "AI_INVESTIGATOR_UPSTREAM_ERROR",
            f"Google Gemini invocation failed cleanly ({exc.__class__.__name__}).",
        ) from exc

    parsed = state["parsed_output"]
    in_tok = int(state.get("input_tokens", 0))
    out_tok = int(state.get("output_tokens", 0))
    est_cost = round((in_tok * 0.00000015) + (out_tok * 0.0000006), 6)

    asst_msg = InvestigationMessage(
        organization_id=organization_id,
        session_id=sess.id,
        role="assistant",
        content=parsed["summary"],
        verified_facts=parsed["verified_facts"],
        explanations=parsed["explanations"],
        recommendations=parsed["recommendations"],
        unverified_hypotheses=parsed["unverified_hypotheses"],
        cited_evidence_ids=parsed["cited_evidence_ids"],
        model_name=state.get("model_name", settings.gemini_model),
        prompt_version=PROMPT_VERSION,
        token_usage={"input_tokens": in_tok, "output_tokens": out_tok},
    )
    db.add(asst_msg)
    sess.updated_at = utc_now()

    db.add(
        AiUsageLog(
            organization_id=organization_id,
            session_id=sess.id,
            user_id=user_id,
            provider="google_gemini",
            model_name=state.get("model_name", settings.gemini_model),
            prompt_version=PROMPT_VERSION,
            input_tokens=in_tok,
            output_tokens=out_tok,
            estimated_cost_usd=est_cost,
            latency_ms=int(state.get("latency_ms", 0)),
            status="SUCCEEDED",
        )
    )
    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=user_id,
        action="ai.investigation_completed",
        resource_type="investigation_session",
        resource_id=str(sess.id),
        details={"cited_evidence_count": len(parsed["cited_evidence_ids"])},
    )
    db.commit()
    db.refresh(asst_msg)
    return InvestigationMessagePublic.model_validate(asst_msg)
