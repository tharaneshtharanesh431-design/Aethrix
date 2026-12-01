from __future__ import annotations

import uuid
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.db.session import set_rls_organization_context
from app.models.inventory import AwsDiscoveryRun, AwsResource
from app.models.investigator import AiUsageLog
from app.models.operations import (
    Invoice,
    OrganizationSubscription,
    PaymentReference,
    SubscriptionPlan,
)
from app.schemas.operations import (
    BillingOverviewResponse,
    InvoicePublic,
    OrganizationSubscriptionPublic,
    SubscriptionPlanPublic,
    UsageRecordPublic,
)
from app.services.auth_service import AuthServiceError
from app.services.org_service import record_audit_log

_DEFAULT_PLANS = (
    {
        "id": uuid.UUID("11111111-1111-4111-8111-111111111101"),
        "code": "starter",
        "name": "Starter Workspace",
        "monthly_price_usd": 0.0,
        "included_resources_limit": 250,
        "included_ai_tokens": 100000,
        "features": {"aws_accounts": 1, "ai_investigator": True},
    },
    {
        "id": uuid.UUID("11111111-1111-4111-8111-111111111102"),
        "code": "enterprise",
        "name": "Enterprise Intelligence",
        "monthly_price_usd": 499.0,
        "included_resources_limit": 5000,
        "included_ai_tokens": 2000000,
        "features": {"aws_accounts": 15, "ai_investigator": True, "rls_audit": True},
    },
    {
        "id": uuid.UUID("11111111-1111-4111-8111-111111111103"),
        "code": "sovereign",
        "name": "Sovereign Dedicated",
        "monthly_price_usd": 1499.0,
        "included_resources_limit": 50000,
        "included_ai_tokens": 10000000,
        "features": {"aws_accounts": 100, "ai_investigator": True, "dedicated_kms": True},
    },
)


def ensure_default_plans(db: Session) -> dict[str, SubscriptionPlan]:
    existing = {p.code: p for p in db.scalars(select(SubscriptionPlan))}
    changed = False
    for spec in _DEFAULT_PLANS:
        if spec["code"] not in existing:
            plan = SubscriptionPlan(
                id=spec["id"],
                code=spec["code"],
                name=spec["name"],
                monthly_price_usd=spec["monthly_price_usd"],
                included_resources_limit=spec["included_resources_limit"],
                included_ai_tokens=spec["included_ai_tokens"],
                features=spec["features"],
                is_active=True,
            )
            db.add(plan)
            existing[spec["code"]] = plan
            changed = True
    if changed:
        db.flush()
    return existing


def _get_or_init_subscription(
    db: Session, *, organization_id: uuid.UUID
) -> tuple[OrganizationSubscription, SubscriptionPlan]:
    plans = ensure_default_plans(db)
    sub = db.scalar(
        select(OrganizationSubscription).where(
            OrganizationSubscription.organization_id == organization_id
        )
    )
    if sub is None:
        starter = plans["starter"]
        now = utc_now()
        sub = OrganizationSubscription(
            organization_id=organization_id,
            plan_id=starter.id,
            status="ACTIVE",
            payment_provider="unconfigured",
            current_period_start=now,
            current_period_end=now + timedelta(days=30),
        )
        db.add(sub)
        db.commit()
        db.refresh(sub)
    plan = db.get(SubscriptionPlan, sub.plan_id) or plans["starter"]
    return sub, plan


def list_plans(db: Session) -> list[SubscriptionPlanPublic]:
    ensure_default_plans(db)
    rows = list(
        db.scalars(
            select(SubscriptionPlan)
            .where(SubscriptionPlan.is_active.is_(True))
            .order_by(SubscriptionPlan.monthly_price_usd.asc())
        )
    )
    return [SubscriptionPlanPublic.model_validate(r) for r in rows]


def get_billing_overview(
    db: Session, *, organization_id: uuid.UUID
) -> BillingOverviewResponse:
    set_rls_organization_context(db, organization_id)
    sub, plan = _get_or_init_subscription(db, organization_id=organization_id)

    res_count = float(
        db.scalar(
            select(func.count(AwsResource.id)).where(
                AwsResource.organization_id == organization_id,
                AwsResource.status != "REMOVED",
            )
        )
        or 0
    )
    runs_count = float(
        db.scalar(
            select(func.count(AwsDiscoveryRun.id)).where(
                AwsDiscoveryRun.organization_id == organization_id
            )
        )
        or 0
    )
    tokens_in = int(
        db.scalar(
            select(func.coalesce(func.sum(AiUsageLog.input_tokens), 0)).where(
                AiUsageLog.organization_id == organization_id
            )
        )
        or 0
    )
    tokens_out = int(
        db.scalar(
            select(func.coalesce(func.sum(AiUsageLog.output_tokens), 0)).where(
                AiUsageLog.organization_id == organization_id
            )
        )
        or 0
    )

    usage = [
        UsageRecordPublic(
            metric_name="discovered_resources",
            quantity=res_count,
            unit="resources",
            included_limit=float(plan.included_resources_limit),
        ),
        UsageRecordPublic(
            metric_name="ai_tokens",
            quantity=float(tokens_in + tokens_out),
            unit="tokens",
            included_limit=float(plan.included_ai_tokens),
        ),
        UsageRecordPublic(
            metric_name="discovery_runs",
            quantity=runs_count,
            unit="runs",
            included_limit=None,
        ),
    ]

    invoices = list(
        db.scalars(
            select(Invoice)
            .where(Invoice.organization_id == organization_id)
            .order_by(Invoice.issued_at.desc())
            .limit(20)
        )
    )
    provider_configured = sub.payment_provider not in {"", "unconfigured"}

    return BillingOverviewResponse(
        organization_id=organization_id,
        payment_provider_configured=provider_configured,
        payment_provider=sub.payment_provider,
        plan=SubscriptionPlanPublic.model_validate(plan),
        subscription=OrganizationSubscriptionPublic.model_validate(sub),
        usage=usage,
        invoices=[InvoicePublic.model_validate(i) for i in invoices],
        message=(
            "Billing metering reflects live discovered AWS resources and AI token consumption. "
            "No live payment gateway (Stripe) is connected yet — plan records are tracked cleanly without simulated charges."
            if not provider_configured
            else f"Subscription active on {sub.payment_provider}."
        ),
    )


def update_subscription_plan(
    db: Session,
    *,
    organization_id: uuid.UUID,
    actor_user_id: uuid.UUID,
    plan_code: str,
) -> BillingOverviewResponse:
    set_rls_organization_context(db, organization_id)
    plans = ensure_default_plans(db)
    target = plans.get(plan_code)
    if target is None:
        raise AuthServiceError(404, "PLAN_NOT_FOUND", "Subscription plan not found.")

    sub, _ = _get_or_init_subscription(db, organization_id=organization_id)
    sub.plan_id = target.id
    sub.updated_at = utc_now()
    now = utc_now()

    inv = Invoice(
        organization_id=organization_id,
        subscription_id=sub.id,
        invoice_number=f"ARGYRON-{now.strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}",
        status="PROVIDER_NOT_CONFIGURED" if target.monthly_price_usd > 0 else "DRAFT_ESTIMATE",
        currency="USD",
        amount_usd=target.monthly_price_usd,
        period_start=sub.current_period_start,
        period_end=sub.current_period_end,
        line_items=[
            {
                "description": f"ARGYRON {target.name} monthly allocation",
                "amount_usd": target.monthly_price_usd,
                "gateway_status": "external_payment_gateway_not_configured",
            }
        ],
    )
    db.add(inv)
    record_audit_log(
        db,
        organization_id=organization_id,
        actor_user_id=actor_user_id,
        action="billing.plan_selected",
        resource_type="organization_subscription",
        resource_id=str(sub.id),
        details={"plan_code": target.code, "monthly_price_usd": target.monthly_price_usd},
    )
    db.commit()
    return get_billing_overview(db, organization_id=organization_id)


def initiate_invoice_payment(
    db: Session, *, organization_id: uuid.UUID, invoice_id: uuid.UUID
) -> dict:
    set_rls_organization_context(db, organization_id)
    inv = db.scalar(
        select(Invoice).where(
            Invoice.id == invoice_id, Invoice.organization_id == organization_id
        )
    )
    if inv is None:
        raise AuthServiceError(404, "INVOICE_NOT_FOUND", "Invoice not found.")
    db.add(
        PaymentReference(
            organization_id=organization_id,
            invoice_id=inv.id,
            provider="unconfigured",
            external_reference=None,
            status="PAYMENT_PROVIDER_NOT_CONFIGURED",
            amount_usd=inv.amount_usd,
            metadata_json={"reason": "No live Stripe/payment gateway key configured."},
        )
    )
    db.commit()
    raise AuthServiceError(
        501,
        "PAYMENT_PROVIDER_NOT_CONFIGURED",
        "External payment gateway is not configured in this environment. No payment was processed.",
    )
