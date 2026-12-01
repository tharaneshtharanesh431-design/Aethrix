from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import TenantContext, require_tenant_role
from app.db.session import get_db
from app.models.organization import OrganizationRole
from app.schemas.operations import (
    BillingOverviewResponse,
    PlanChangeRequest,
    SubscriptionPlanPublic,
)
from app.services.billing_service import (
    get_billing_overview,
    initiate_invoice_payment,
    list_plans,
    update_subscription_plan,
)

router = APIRouter(prefix="/api/v1/billing", tags=["Usage & Billing"])


@router.get("/plans", response_model=list[SubscriptionPlanPublic])
def get_plans(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> list[SubscriptionPlanPublic]:
    return list_plans(db)


@router.get("/overview", response_model=BillingOverviewResponse)
def billing_overview(
    tenant: TenantContext = Depends(require_tenant_role(OrganizationRole.VIEWER)),
    db: Session = Depends(get_db),
) -> BillingOverviewResponse:
    return get_billing_overview(db, organization_id=tenant.organization.id)


@router.post("/subscription", response_model=BillingOverviewResponse)
def select_plan(
    payload: PlanChangeRequest,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ADMIN, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> BillingOverviewResponse:
    return update_subscription_plan(
        db,
        organization_id=tenant.organization.id,
        actor_user_id=tenant.user.id,
        plan_code=payload.plan_code,
    )


@router.post("/invoices/{invoice_id}/pay")
def pay_invoice(
    invoice_id: uuid.UUID,
    tenant: TenantContext = Depends(
        require_tenant_role(OrganizationRole.ADMIN, require_csrf=True)
    ),
    db: Session = Depends(get_db),
) -> dict:
    return initiate_invoice_payment(
        db, organization_id=tenant.organization.id, invoice_id=invoice_id
    )
