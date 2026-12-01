"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, ArrowRight, Check, CreditCard, Lock, ShieldCheck } from "lucide-react";
import { ArgyronLogoIcon } from "@/components/argyron/brand-mark";
import { DashboardAuthGuard } from "@/components/auth/dashboard-auth-guard";
import { DashboardShell } from "@/components/navigation/dashboard-shell";
import { Button } from "@/components/ui/button";
import { authApi } from "@/lib/auth-api";
import { useBillingOverview, useBillingPlans } from "@/lib/api/use-platform-data";

function PricingPlansCatalog() {
  const router = useRouter();
  const plansQuery = useBillingPlans();
  const overviewQuery = useBillingOverview();

  const plans = plansQuery.data ?? [];
  const activeCode = overviewQuery.data?.plan.code;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#84b3ff]/14 pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.15em] text-[#00D9FF]">
            <CreditCard className="h-3.5 w-3.5" />
            <span>ARGYRON Platform Plans</span>
          </div>
          <h1 className="mt-2 font-display text-2xl font-semibold tracking-tight text-[#F2F7FA] sm:text-3xl">
            Pricing &amp; Subscription Plans
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#95a6c4]">
            Live plan pricing and resource allowances loaded directly from your organization&apos;s
            ARGYRON billing configuration.
          </p>
        </div>

        <Link href="/dashboard/billing">
          <Button type="button" size="sm" variant="secondary" className="rounded-xl text-xs">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Billing Overview</span>
          </Button>
        </Link>
      </div>

      <div className="rounded-2xl border border-[#84b3ff]/18 bg-[#050b1d]/90 p-4 text-xs text-[#a9cbff]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Billing cadence: <strong className="text-white">Monthly</strong> (annual contract
            pricing requires backend billing-cycle schema support).
          </span>
          <span className="font-mono text-[#fbbf24]">
            Gateway:{" "}
            {overviewQuery.data?.payment_provider_configured
              ? overviewQuery.data.payment_provider.toUpperCase()
              : "Not Configured"}
          </span>
        </div>
      </div>

      {plansQuery.isLoading || overviewQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-72 animate-pulse rounded-2xl border border-[#84b3ff]/16 bg-[#071026]/70"
            />
          ))}
        </div>
      ) : plansQuery.isError ? (
        <div className="rounded-2xl border border-[#fb7185]/35 bg-[#2a0a14]/80 p-5 text-xs text-[#fda4af]">
          Unable to load live plans from `/api/v1/billing/plans`. Verify backend connectivity
          and retry.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {plans.map((plan) => {
              const isCurrent = activeCode === plan.code;
              const awsLimit = plan.features.aws_accounts as number | undefined;
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col justify-between rounded-2xl border p-6 transition ${
                    isCurrent
                      ? "border-[#00D9FF]/55 bg-[#081b3d]/95 shadow-[0_0_28px_rgba(0,217,255,0.12)]"
                      : "border-[#84b3ff]/18 bg-[#050b1d]/90"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-semibold text-white">
                        {plan.name}
                      </h2>
                      {isCurrent ? (
                        <span className="rounded-full border border-[#34d399]/35 bg-[#05231b] px-2.5 py-0.5 font-mono text-[10px] text-[#6ee7b7]">
                          ACTIVE
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-3 flex items-baseline gap-1">
                      <span className="font-display text-3xl font-semibold text-[#F2F7FA]">
                        ${plan.monthly_price_usd.toFixed(0)}
                      </span>
                      <span className="text-xs text-[#7e98c4]">/ month</span>
                    </div>

                    <ul className="mt-5 space-y-2.5 text-xs text-[#c5dbff]">
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-[#00D9FF]" />
                        <span>
                          {plan.included_resources_limit.toLocaleString()} discovered AWS resources
                        </span>
                      </li>
                      <li className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-[#00D9FF]" />
                        <span>
                          {plan.included_ai_tokens.toLocaleString()} AI Investigator tokens/mo
                        </span>
                      </li>
                      {awsLimit != null ? (
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-[#00D9FF]" />
                          <span>Up to {awsLimit} connected AWS STS accounts</span>
                        </li>
                      ) : null}
                      {Boolean(plan.features.rls_audit) ? (
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-[#34d399]" />
                          <span>Extended RLS Audit &amp; Compliance Matrix</span>
                        </li>
                      ) : null}
                      {Boolean(plan.features.dedicated_kms) ? (
                        <li className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-[#34d399]" />
                          <span>Dedicated KMS Encryption Support</span>
                        </li>
                      ) : null}
                    </ul>
                  </div>

                  <div className="mt-6">
                    <Button
                      key={`${plan.id}-${isCurrent ? "active" : "pick"}`}
                      type="button"
                      size="sm"
                      variant={isCurrent ? "secondary" : "default"}
                      onClick={() =>
                        router.push(`/checkout?plan=${encodeURIComponent(plan.code)}`)
                      }
                      className="w-full rounded-xl text-xs font-semibold transition-none"
                    >
                      <span>{isCurrent ? "Review Current Plan" : `Select ${plan.name}`}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Comparison Table */}
          <div className="argyron-glass-panel overflow-hidden rounded-2xl">
            <div className="border-b border-[#84b3ff]/14 px-5 py-3.5">
              <h2 className="font-display text-sm font-semibold text-white">
                Backend Plan Quota &amp; Feature Comparison
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#84b3ff]/14 bg-[#07112b]/80 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                    <th className="px-5 py-3">Capability</th>
                    {plans.map((p) => (
                      <th key={p.id} className="px-5 py-3 text-white">
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#84b3ff]/10">
                  <tr>
                    <td className="px-5 py-3 text-[#95a6c4]">Monthly Rate</td>
                    {plans.map((p) => (
                      <td key={p.id} className="px-5 py-3 font-mono text-[#00D9FF]">
                        ${p.monthly_price_usd.toFixed(2)}/mo
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-5 py-3 text-[#95a6c4]">AWS Resource Limit</td>
                    {plans.map((p) => (
                      <td key={p.id} className="px-5 py-3 font-mono text-white">
                        {p.included_resources_limit.toLocaleString()}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-5 py-3 text-[#95a6c4]">AI Investigator Tokens</td>
                    {plans.map((p) => (
                      <td key={p.id} className="px-5 py-3 font-mono text-white">
                        {p.included_ai_tokens.toLocaleString()}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="px-5 py-3 text-[#95a6c4]">AWS Accounts Limit</td>
                    {plans.map((p) => (
                      <td key={p.id} className="px-5 py-3 font-mono text-[#a9cbff]">
                        {String(p.features.aws_accounts ?? "—")}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function PricingPage() {
  const sessionCheck = useQuery({
    queryKey: ["argyron", "pricing-auth-probe"],
    queryFn: () => authApi.me(),
    retry: false,
    staleTime: 10_000,
  });

  if (sessionCheck.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#030612] text-xs text-[#95a6c4]">
        Loading ARGYRON plan catalog...
      </div>
    );
  }

  if (sessionCheck.isSuccess) {
    return (
      <DashboardAuthGuard>
        <DashboardShell>
          <PricingPlansCatalog />
        </DashboardShell>
      </DashboardAuthGuard>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#030612] px-4 py-12 text-[#f8fafc]">
      <div className="argyron-glass-panel w-full max-w-lg rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <ArgyronLogoIcon className="h-8 w-8" />
          <div>
            <div className="font-display text-base font-semibold uppercase tracking-[0.14em] text-white">
              ARGYRON
            </div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
              Backend-Verified Pricing Catalog
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#fbbf24]/28 bg-[#1a1306]/80 p-4 text-xs text-[#fde68a]">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]" />
            <div>
              <div className="font-semibold text-white">
                Sign In Required to Load Tenant Plans
              </div>
              <p className="mt-1 leading-relaxed">
                ARGYRON never invents client-side prices. Subscription plan tiers and
                resource quotas are served directly from authenticated endpoint{" "}
                <code className="font-mono text-[#00D9FF]">/api/v1/billing/plans</code>.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-2">
          <Link href="/login?next=%2Fpricing" className="flex-1">
            <Button type="button" size="sm" className="w-full rounded-xl text-xs font-semibold">
              <Lock className="h-3.5 w-3.5" />
              <span>Sign In to View Pricing</span>
            </Button>
          </Link>
          <Link href="/" className="flex-1">
            <Button type="button" size="sm" variant="secondary" className="w-full rounded-xl text-xs">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Platform Home</span>
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
