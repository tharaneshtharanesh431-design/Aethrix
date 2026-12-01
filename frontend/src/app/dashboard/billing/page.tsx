"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, CalendarClock, CreditCard, History, Layers } from "lucide-react";
import {
  AwsDisconnectedBanner,
  DashboardPanel,
  ModulePageHeader,
} from "@/components/dashboard/dashboard-primitives";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { platformApi, PlatformApiError } from "@/lib/api/platform-api";
import { useBillingOverview, useBillingPlans } from "@/lib/api/use-platform-data";

export default function BillingPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useToast();
  const billingQuery = useBillingOverview();
  const plansQuery = useBillingPlans();

  const [busyPlan, setBusyPlan] = React.useState<string | null>(null);
  const [confirmPlanCode, setConfirmPlanCode] = React.useState<
    "starter" | "enterprise" | "sovereign" | null
  >(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const data = billingQuery.data;
  const plans = plansQuery.data ?? [];

  const handleSelectPlan = async (
    code: "starter" | "enterprise" | "sovereign"
  ) => {
    setBusyPlan(code);
    setFeedback(null);
    try {
      await platformApi.selectBillingPlan(code);
      await qc.invalidateQueries({ queryKey: ["argyron", "billing"] });
      setConfirmPlanCode(null);
      const msg = `Updated workspace subscription tier to ${code.toUpperCase()} (payment gateway unconfigured — no charge processed).`;
      setFeedback(msg);
      toast({ tone: "info", title: "Subscription tier updated", description: msg });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError
          ? err.message
          : "Plan selection update failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Plan update failed", description: msg });
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <ModulePageHeader
          eyebrow="Administration · Billing"
          title="Billing & Subscription"
          description="Workspace metered usage, subscription plan allocations, billing cycles, and transparent invoice records."
        />
        <div className="flex flex-wrap gap-2">
          <Link href="/pricing">
            <Button type="button" size="sm" variant="secondary" className="rounded-xl text-xs">
              <Layers className="h-3.5 w-3.5" />
              <span>Compare Pricing &amp; Plans</span>
            </Button>
          </Link>
          <Link href="/dashboard/billing/transactions">
            <Button type="button" size="sm" variant="secondary" className="rounded-xl text-xs">
              <History className="h-3.5 w-3.5" />
              <span>Transaction History</span>
            </Button>
          </Link>
        </div>
      </div>

      <AwsDisconnectedBanner
        compact
        note="Live discovered asset counts and AI token consumption are tracked in real time; external payment processing requires gateway configuration."
      />

      {feedback ? (
        <div className="rounded-xl border border-[#00D9FF]/30 bg-[#051a2e]/85 px-4 py-3 text-xs text-[#9ec5ff]">
          {feedback}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <DashboardPanel>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
            <CreditCard className="h-3.5 w-3.5 text-[#8ec0ff]" />
            <span>Workspace Plan</span>
          </div>
          <div className="mt-2 font-display text-xl font-semibold text-white">
            {data?.plan.name || "Starter Workspace"}
          </div>
          <p className="mt-1 text-xs text-[#95a6c4]">
            ${data?.plan.monthly_price_usd ?? 0}/mo · Status:{" "}
            {data?.subscription.status ?? "ACTIVE"}
          </p>
          {data?.subscription.current_period_end ? (
            <div className="mt-2 flex items-center gap-1.5 font-mono text-[10.5px] text-[#7e98c4]">
              <CalendarClock className="h-3.5 w-3.5 text-[#00D9FF]" />
              <span>
                Next billing date:{" "}
                {new Date(data.subscription.current_period_end).toLocaleDateString()}
              </span>
            </div>
          ) : null}
        </DashboardPanel>

        <DashboardPanel>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
            <CreditCard className="h-3.5 w-3.5 text-[#8ec0ff]" />
            <span>Metered Usage (Real)</span>
          </div>
          <div className="mt-2 space-y-1 text-xs text-[#c5dbff]">
            {(data?.usage ?? []).map((u) => (
              <div key={u.metric_name} className="flex justify-between">
                <span>{u.metric_name.replace(/_/g, " ")}</span>
                <span className="font-mono text-white">
                  {u.quantity}
                  {u.included_limit ? ` / ${u.included_limit}` : ""}
                </span>
              </div>
            ))}
            {(data?.usage ?? []).length === 0 ? (
              <div className="font-display text-xl font-semibold text-white">—</div>
            ) : null}
          </div>
        </DashboardPanel>

        <DashboardPanel>
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
            <AlertCircle className="h-3.5 w-3.5 text-[#fbbf24]" />
            <span>Payment Gateway</span>
          </div>
          <div className="mt-2 font-display text-xl font-semibold text-white">
            {data?.payment_provider_configured
              ? data.payment_provider.toUpperCase()
              : "Not Configured"}
          </div>
          <p className="mt-1 text-xs text-[#95a6c4]">
            {data?.invoices.length ?? 0} invoice record(s) tracked without simulated charges.
          </p>
        </DashboardPanel>
      </div>

      {/* Plan Switcher */}
      <DashboardPanel>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-white">
            Subscription Tiers (Backend Catalog)
          </h2>
          <Link href="/pricing" className="text-xs font-medium text-[#9ec5ff] hover:text-white">
            Full Plan Comparison Matrix →
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {(plans.length > 0
            ? plans
            : [
                {
                  id: "starter",
                  code: "starter",
                  name: "Starter Workspace",
                  monthly_price_usd: 0,
                  included_resources_limit: 250,
                  included_ai_tokens: 100000,
                  features: {},
                },
                {
                  id: "enterprise",
                  code: "enterprise",
                  name: "Enterprise Intelligence",
                  monthly_price_usd: 499,
                  included_resources_limit: 5000,
                  included_ai_tokens: 2000000,
                  features: {},
                },
                {
                  id: "sovereign",
                  code: "sovereign",
                  name: "Sovereign Dedicated",
                  monthly_price_usd: 1499,
                  included_resources_limit: 50000,
                  included_ai_tokens: 10000000,
                  features: {},
                },
              ]
          ).map((tier) => {
            const active = (data?.plan.code ?? "starter") === tier.code;
            const typedCode = tier.code as "starter" | "enterprise" | "sovereign";
            return (
              <div
                key={tier.code}
                className={`flex flex-col justify-between rounded-xl border p-4 ${
                  active
                    ? "border-[#00D9FF]/50 bg-[#081a3a]/90"
                    : "border-[#84b3ff]/16 bg-[#050b1d]/85"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-display font-semibold text-white">
                      {tier.name}
                    </span>
                    <span className="font-mono text-xs text-[#00D9FF]">
                      ${tier.monthly_price_usd}/mo
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#95a6c4]">
                    Up to {tier.included_resources_limit.toLocaleString()} AWS resources ·{" "}
                    {tier.included_ai_tokens.toLocaleString()} AI tokens
                  </p>
                </div>

                <div className="mt-4 flex flex-col gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={active ? "secondary" : "default"}
                    disabled={active || busyPlan === tier.code}
                    onClick={() => setConfirmPlanCode(typedCode)}
                    className="w-full rounded-xl text-xs"
                  >
                    {active ? "Current Plan" : `Switch to ${tier.name}`}
                  </Button>
                  {!active ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => router.push(`/checkout?plan=${tier.code}`)}
                      className="w-full rounded-xl text-xs"
                    >
                      <span>Open Checkout</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {(data?.invoices ?? []).length > 0 ? (
          <div className="mt-5 space-y-2 border-t border-[#84b3ff]/12 pt-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                Recent Tracked Invoice Ledger
              </span>
              <Link
                href="/dashboard/billing/transactions"
                className="text-[11px] font-medium text-[#9ec5ff] hover:text-white"
              >
                View All Transactions →
              </Link>
            </div>
            {(data?.invoices ?? []).slice(0, 5).map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#84b3ff]/14 bg-[#050b1d]/85 px-4 py-2.5 text-xs"
              >
                <div>
                  <span className="font-mono text-white">{inv.invoice_number}</span>
                  <span className="ml-2 text-[11px] text-[#7e98c4]">
                    {new Date(inv.issued_at).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[#a9cbff]">
                    ${inv.amount_usd.toFixed(2)} {inv.currency}
                  </span>
                  <span className="rounded-full border border-[#fbbf24]/25 bg-[#1b1407] px-2 py-0.5 font-mono text-[10px] text-[#fde68a]">
                    {inv.status}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      router.push(
                        `/checkout/payment-method?invoice_id=${encodeURIComponent(
                          inv.id
                        )}&plan=${encodeURIComponent(data?.plan.code ?? "starter")}`
                      )
                    }
                    className="h-7 rounded-lg px-2 text-[10px]"
                  >
                    Checkout
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </DashboardPanel>

      <ConfirmDialog
        open={Boolean(confirmPlanCode)}
        onClose={() => setConfirmPlanCode(null)}
        onConfirm={() => {
          if (confirmPlanCode) return handleSelectPlan(confirmPlanCode);
        }}
        title="Confirm Subscription Tier Update?"
        description={
          confirmPlanCode
            ? `Switch workspace plan to ${confirmPlanCode.toUpperCase()}? ${
                data?.payment_provider_configured
                  ? "This updates the tenant subscription plan."
                  : "Because no live payment gateway is configured, ARGYRON records the selection without processing any payment."
              }`
            : ""
        }
        confirmLabel="Confirm Plan Selection"
        busy={Boolean(busyPlan)}
      />
    </div>
  );
}
