"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { CheckoutShell } from "@/components/billing/checkout-shell";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { platformApi, PlatformApiError } from "@/lib/api/platform-api";
import {
  useBillingOverview,
  useBillingPlans,
  useCurrentOrganization,
} from "@/lib/api/use-platform-data";

function CheckoutSummaryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planParam = searchParams.get("plan")?.trim().toLowerCase() || "";
  const invoiceParam = searchParams.get("invoice_id")?.trim() || "";

  const orgQuery = useCurrentOrganization();
  const plansQuery = useBillingPlans();
  const overviewQuery = useBillingOverview();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [selectedCode, setSelectedCode] = React.useState<string>(planParam);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const plans = plansQuery.data ?? [];
  const resolvedCode =
    selectedCode || overviewQuery.data?.plan.code || "enterprise";
  const selectedPlan =
    plans.find((p) => p.code === resolvedCode) ?? plans[0] ?? null;

  const canBill =
    orgQuery.data?.role === "OWNER" || orgQuery.data?.role === "ADMIN";

  const handleConfirmOrder = async () => {
    if (!selectedPlan) return;
    const code = selectedPlan.code as "starter" | "enterprise" | "sovereign";
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const updated = await platformApi.selectBillingPlan(code);
      await qc.invalidateQueries({ queryKey: ["argyron", "billing"] });
      setConfirmOpen(false);
      const latestInvoice = updated.invoices[0]?.id ?? invoiceParam;
      toast({
        tone: "success",
        title: "Subscription invoice created",
        description: `Recorded ${selectedPlan.name} selection on backend.`,
      });
      router.push(
        `/checkout/payment-method?plan=${encodeURIComponent(code)}${
          latestInvoice ? `&invoice_id=${encodeURIComponent(latestInvoice)}` : ""
        }`
      );
    } catch (err) {
      const msg =
        err instanceof PlatformApiError
          ? err.message
          : "Unable to confirm subscription selection.";
      setErrorMsg(msg);
      toast({ tone: "error", title: "Checkout confirmation failed", description: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CheckoutShell
      step={1}
      title="Checkout & Subscription Summary"
      description="Review server-configured plan limits, base pricing, and tenant billing scope before payment method verification."
    >
      {errorMsg ? (
        <div className="rounded-xl border border-[#fb7185]/35 bg-[#2a0a14]/80 p-4 text-xs text-[#fda4af]">
          {errorMsg}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <div className="argyron-glass-panel rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-white">
              Select Plan Configuration
            </h2>
            {plansQuery.isLoading ? (
              <div className="h-32 animate-pulse rounded-xl bg-[#07112b]" />
            ) : (
              <div className="space-y-2.5">
                {plans.map((p) => {
                  const active = selectedPlan?.code === p.code;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedCode(p.code)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-4 text-left transition cursor-pointer ${
                        active
                          ? "border-[#00D9FF]/55 bg-[#091c42] text-white"
                          : "border-[#84b3ff]/16 bg-[#050b1d]/85 text-[#a9cbff] hover:border-[#84b3ff]/35"
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2 font-display text-sm font-semibold text-white">
                          <span>{p.name}</span>
                          {active ? (
                            <CheckCircle2 className="h-4 w-4 text-[#00D9FF]" />
                          ) : null}
                        </div>
                        <div className="mt-1 text-xs text-[#8ea5ce]">
                          Up to {p.included_resources_limit.toLocaleString()} AWS resources ·{" "}
                          {p.included_ai_tokens.toLocaleString()} AI tokens/mo
                        </div>
                      </div>
                      <div className="font-mono text-sm font-semibold text-[#00D9FF]">
                        ${p.monthly_price_usd.toFixed(2)}/mo
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="argyron-glass-panel rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3 text-xs">
            <h2 className="font-display text-base font-semibold text-white">
              Server Cost Breakdown
            </h2>
            <div className="space-y-2 border-b border-[#84b3ff]/14 pb-3">
              <div className="flex justify-between">
                <span className="text-[#7e98c4]">Organization</span>
                <span className="font-semibold text-white">
                  {orgQuery.data?.organization.name ?? "Active Organization"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7e98c4]">Selected Plan</span>
                <span className="font-mono text-[#a9cbff]">
                  {selectedPlan?.name ?? "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7e98c4]">Monthly Base Rate</span>
                <span className="font-mono text-white">
                  {selectedPlan ? `$${selectedPlan.monthly_price_usd.toFixed(2)} USD` : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7e98c4]">Applicable Taxes</span>
                <span className="font-mono text-[#fbbf24]">
                  Provider quote required
                </span>
              </div>
            </div>
            <div className="flex justify-between text-sm font-semibold">
              <span className="text-white">Estimated Subtotal</span>
              <span className="font-mono text-[#00D9FF]">
                {selectedPlan ? `$${selectedPlan.monthly_price_usd.toFixed(2)} USD` : "—"}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#7e98c4]">
              Backend validates plan pricing on submission. External tax calculation requires an
              active payment gateway configuration.
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            disabled={!selectedPlan || submitting || !canBill}
            onClick={() => setConfirmOpen(true)}
            className="h-10 w-full rounded-xl text-xs font-semibold"
          >
            <span>Confirm Order &amp; Payment Method</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirmOrder}
        title="Confirm Subscription Order?"
        description={
          selectedPlan
            ? `Record subscription update to ${selectedPlan.name} ($${selectedPlan.monthly_price_usd.toFixed(
                2
              )}/mo) and proceed to payment method verification?`
            : ""
        }
        confirmLabel="Confirm & Continue"
        busy={submitting}
      />
    </CheckoutShell>
  );
}

export default function CheckoutPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#030612] text-xs text-[#95a6c4]">
          Loading checkout summary...
        </div>
      }
    >
      <CheckoutSummaryContent />
    </React.Suspense>
  );
}
