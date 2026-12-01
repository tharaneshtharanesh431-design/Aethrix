"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { CheckoutShell } from "@/components/billing/checkout-shell";
import { Button } from "@/components/ui/button";
import { useBillingOverview, useCurrentOrganization } from "@/lib/api/use-platform-data";

function PaymentMethodContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const invoiceIdParam = searchParams.get("invoice_id")?.trim() || "";
  const planParam = searchParams.get("plan")?.trim() || "";

  const overviewQuery = useBillingOverview();
  const orgQuery = useCurrentOrganization();
  const data = overviewQuery.data;

  const targetInvoice =
    data?.invoices.find((i) => i.id === invoiceIdParam) ?? data?.invoices[0] ?? null;
  const resolvedInvoiceId = targetInvoice?.id ?? invoiceIdParam;
  const canBill =
    orgQuery.data?.role === "OWNER" || orgQuery.data?.role === "ADMIN";

  return (
    <CheckoutShell
      step={2}
      title="Payment Method Configuration"
      description="Only payment methods tokenized and supported by the server-configured payment gateway are accepted."
    >
      <div className="argyron-glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#84b3ff]/14 pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Gateway Status:{" "}
              {data?.payment_provider_configured
                ? data.payment_provider.toUpperCase()
                : "NOT CONFIGURED"}
            </h2>
            <p className="mt-1 text-xs text-[#95a6c4]">{data?.message}</p>
          </div>
          {targetInvoice ? (
            <div className="rounded-xl border border-[#84b3ff]/18 bg-[#050b1d] px-3 py-2 font-mono text-xs">
              <div className="text-white">{targetInvoice.invoice_number}</div>
              <div className="text-[#00D9FF]">
                ${targetInvoice.amount_usd.toFixed(2)} {targetInvoice.currency}
              </div>
            </div>
          ) : null}
        </div>

        {!data?.payment_provider_configured ? (
          <div className="rounded-xl border border-[#fbbf24]/30 bg-[#1f1506]/75 p-4 text-xs text-[#fde68a] space-y-2">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]" />
              <div>
                <div className="font-semibold text-white">
                  No Live Payment Methods Available
                </div>
                <p className="mt-1 leading-relaxed">
                  Card entry and tokenized billing methods are disabled because no external
                  payment gateway (e.g., Stripe with `PAYMENT_GATEWAY_API_KEY`) is configured on
                  the FastAPI backend. ARGYRON never renders raw un-tokenized card forms or stores
                  cardholder PAN/CVV fields.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-[#34d399]/30 bg-[#05231b]/70 p-4 text-xs text-[#6ee7b7]">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" />
              <span>Hosted provider tokenization active via {data.payment_provider}.</span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 rounded-xl border border-[#84b3ff]/14 bg-[#050b1d]/85 px-4 py-3 text-xs text-[#9eb5db]">
          <Lock className="h-4 w-4 shrink-0 text-[#00D9FF]" />
          <span>
            Submitting initiates server-side payment authorization via{" "}
            <code className="font-mono text-[#a9cbff]">
              POST /api/v1/billing/invoices/&#123;id&#125;/pay
            </code>{" "}
            and verifies the exact backend transaction status.
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Link
            href={`/checkout${planParam ? `?plan=${encodeURIComponent(planParam)}` : ""}`}
          >
            <Button type="button" size="sm" variant="secondary" className="rounded-xl text-xs">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Summary</span>
            </Button>
          </Link>

          <Button
            type="button"
            size="sm"
            disabled={!resolvedInvoiceId || !canBill}
            onClick={() => {
              const attemptKey = `argyron_pay_attempt_${resolvedInvoiceId}`;
              try {
                window.sessionStorage.removeItem(attemptKey);
              } catch {
                // ignore storage limits
              }
              router.push(
                `/checkout/processing?invoice_id=${encodeURIComponent(
                  resolvedInvoiceId
                )}&plan=${encodeURIComponent(planParam || data?.plan.code || "")}&initiate=1`
              );
            }}
            className="rounded-xl text-xs font-semibold"
          >
            <span>Verify Gateway &amp; Initiate Payment</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </CheckoutShell>
  );
}

export default function CheckoutPaymentMethodPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#030612] text-xs text-[#95a6c4]">
          Loading payment method verification...
        </div>
      }
    >
      <PaymentMethodContent />
    </React.Suspense>
  );
}
