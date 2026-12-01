from __future__ import annotations

import json
import time
import uuid
from typing import Any, TypedDict

from google import genai
from google.genai import types
from langgraph.graph import END, START, StateGraph
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.intelligence.ai.retriever import index_organization_evidence, search_tenant_evidence
from app.models.investigator import EvidenceRecord

PROMPT_VERSION = "argyron-investigator-v1.0.0"


class AiProviderNotConfiguredError(Exception):
    """Raised explicitly when GEMINI_API_KEY is absent so no fake intelligence is synthesized."""


class InvestigatorState(TypedDict, total=False):
    organization_id: str
    question: str
    domain_focus: str | None
    evidence_items: list[dict[str, Any]]
    allowed_evidence_ids: list[str]
    correlation_context: str
    raw_model_text: str
    parsed_output: dict[str, Any]
    input_tokens: int
    output_tokens: int
    latency_ms: int
    model_name: str


def _format_evidence_for_prompt(records: list[tuple[EvidenceRecord, float]]) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for rec, score in records:
        items.append(
            {
                "evidence_id": str(rec.id),
                "domain": rec.domain,
                "source_table": rec.source_table,
                "title": rec.title,
                "summary": rec.summary_text,
                "facts": rec.structured_facts,
                "relevance_score": score,
            }
        )
    return items


def _call_gemini_structured(
    *,
    settings: Settings,
    system_instruction: str,
    user_prompt: str,
) -> tuple[str, int, int]:
    client = genai.Client(api_key=settings.gemini_api_key)
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=user_prompt,
        config=types.GenerateContentConfig(
            system_instruction=system_instruction,
            response_mime_type="application/json",
            temperature=0.1,
        ),
    )
    text = getattr(response, "text", None) or "{}"
    usage = getattr(response, "usage_metadata", None)
    in_tok = int(getattr(usage, "prompt_token_count", 0) or 0)
    out_tok = int(getattr(usage, "candidates_token_count", 0) or 0)
    return text, in_tok, out_tok


def _enforce_evidence_grounding(
    raw_text: str, allowed_ids: set[str]
) -> dict[str, Any]:
    try:
        data = json.loads(raw_text)
    except Exception:
        data = {}

    summary = str(
        data.get("summary")
        or (
            "Analysis completed against tenant telemetry."
            if allowed_ids
            else "No tenant AWS telemetry or evidence records exist yet."
        )
    )
    verified_facts: list[dict[str, Any]] = []
    explanations: list[dict[str, Any]] = []
    recommendations: list[dict[str, Any]] = []
    unverified_hypotheses: list[dict[str, Any]] = []
    cited: set[str] = set()

    for fact in data.get("verified_facts", []) if isinstance(data.get("verified_facts"), list) else []:
        if not isinstance(fact, dict):
            continue
        ev_ids = [str(eid) for eid in (fact.get("evidence_ids") or []) if str(eid) in allowed_ids]
        stmt = str(fact.get("statement", "")).strip()
        if not stmt:
            continue
        if ev_ids:
            verified_facts.append({"statement": stmt, "evidence_ids": ev_ids})
            cited.update(ev_ids)
        else:
            # Strict honesty rule: unverified or uncited factual claims cannot appear as verified facts
            unverified_hypotheses.append(
                {
                    "statement": stmt,
                    "verification_step": "Downgraded: missing or unverified tenant evidence_id citation.",
                }
            )

    for exp in data.get("explanations", []) if isinstance(data.get("explanations"), list) else []:
        if isinstance(exp, dict) and exp.get("statement"):
            ev_ids = [str(eid) for eid in (exp.get("evidence_ids") or []) if str(eid) in allowed_ids]
            explanations.append({"statement": str(exp["statement"]), "evidence_ids": ev_ids})
            cited.update(ev_ids)

    for rec in data.get("recommendations", []) if isinstance(data.get("recommendations"), list) else []:
        if isinstance(rec, dict) and rec.get("action"):
            ev_ids = [str(eid) for eid in (rec.get("evidence_ids") or []) if str(eid) in allowed_ids]
            recommendations.append(
                {
                    "action": str(rec["action"]),
                    "risk_level": str(rec.get("risk_level", "MANUAL_REVIEW_REQUIRED")),
                    "evidence_ids": ev_ids,
                }
            )
            cited.update(ev_ids)

    for hyp in data.get("unverified_hypotheses", []) if isinstance(data.get("unverified_hypotheses"), list) else []:
        if isinstance(hyp, dict) and hyp.get("statement"):
            unverified_hypotheses.append(
                {
                    "statement": str(hyp["statement"]),
                    "verification_step": str(
                        hyp.get("verification_step") or "Collect additional telemetry to confirm."
                    ),
                }
            )

    return {
        "summary": summary,
        "verified_facts": verified_facts,
        "explanations": explanations,
        "recommendations": recommendations,
        "unverified_hypotheses": unverified_hypotheses,
        "cited_evidence_ids": sorted(cited),
    }


def run_investigation_graph(
    db: Session,
    *,
    organization_id: uuid.UUID,
    question: str,
    domain_focus: str | None,
    settings: Settings,
    llm_caller: Any = None,
) -> InvestigatorState:
    if not settings.gemini_api_key.strip() and llm_caller is None:
        raise AiProviderNotConfiguredError(
            "Google Gemini API key (GEMINI_API_KEY) is not configured. Configure GEMINI_API_KEY to invoke AI Operations Investigator."
        )

    caller = llm_caller or _call_gemini_structured

    def node_retrieve(state: InvestigatorState) -> InvestigatorState:
        top = search_tenant_evidence(
            db,
            organization_id=organization_id,
            query_text=state["question"],
            domain_focus=state.get("domain_focus"),
            top_k=10,
        )
        if not top:
            index_organization_evidence(db, organization_id=organization_id)
            top = search_tenant_evidence(
                db,
                organization_id=organization_id,
                query_text=state["question"],
                domain_focus=state.get("domain_focus"),
                top_k=10,
            )
        items = _format_evidence_for_prompt(top)
        return {
            "evidence_items": items,
            "allowed_evidence_ids": [i["evidence_id"] for i in items],
        }

    def node_correlate(state: InvestigatorState) -> InvestigatorState:
        items = state.get("evidence_items", [])
        domains_seen = sorted({i["domain"] for i in items})
        ctx = (
            f"Retrieved {len(items)} tenant evidence record(s) across domain(s): {', '.join(domains_seen) or 'none'}."
        )
        return {"correlation_context": ctx}

    def node_synthesize(state: InvestigatorState) -> InvestigatorState:
        sys_inst = (
            "You are ARGYRON AI Operations Investigator, an enterprise cloud root-cause analyst. "
            "ONLY cite exact evidence_id values supplied in TENANT_EVIDENCE. Never invent resource IDs, metrics, "
            "billing amounts, or timestamps. Return strict JSON with keys: "
            "summary (string), verified_facts ([{statement, evidence_ids}]), "
            "explanations ([{statement, evidence_ids}]), "
            "recommendations ([{action, risk_level, evidence_ids}]), "
            "unverified_hypotheses ([{statement, verification_step}])."
        )
        user_payload = json.dumps(
            {
                "question": state["question"],
                "correlation_summary": state.get("correlation_context", ""),
                "TENANT_EVIDENCE": state.get("evidence_items", []),
            },
            default=str,
        )
        t0 = time.perf_counter()
        raw_text, in_tok, out_tok = caller(
            settings=settings,
            system_instruction=sys_inst,
            user_prompt=user_payload,
        )
        latency = int((time.perf_counter() - t0) * 1000)
        return {
            "raw_model_text": raw_text,
            "input_tokens": in_tok,
            "output_tokens": out_tok,
            "latency_ms": latency,
            "model_name": settings.gemini_model,
        }

    def node_validate(state: InvestigatorState) -> InvestigatorState:
        allowed = set(state.get("allowed_evidence_ids", []))
        parsed = _enforce_evidence_grounding(state.get("raw_model_text", "{}"), allowed)
        return {"parsed_output": parsed}

    builder = StateGraph(InvestigatorState)
    builder.add_node("retrieve", node_retrieve)
    builder.add_node("correlate", node_correlate)
    builder.add_node("synthesize", node_synthesize)
    builder.add_node("validate", node_validate)
    builder.add_edge(START, "retrieve")
    builder.add_edge("retrieve", "correlate")
    builder.add_edge("correlate", "synthesize")
    builder.add_edge("synthesize", "validate")
    builder.add_edge("validate", END)

    graph = builder.compile()
    result: InvestigatorState = graph.invoke(
        {
            "organization_id": str(organization_id),
            "question": question,
            "domain_focus": domain_focus,
        }
    )
    return result
