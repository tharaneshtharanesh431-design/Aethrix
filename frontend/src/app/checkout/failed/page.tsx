"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { CheckoutShell } from "@/components/billing/checkout-shell";
import { Button } from "@/components/ui/button";

function CheckoutFailedContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get("code")?.trim() || "PAYMENT_PROVIDER_NOT_CONFIGURED";
  const invoiceId = searchParams.get("invoice_id")?.trim() || "";
  const plan = searchParams.get("plan")?.trim() || "";
  const message =
    searchParams.get("message")?.trim() ||
    "External payment gateway is not configured in this environment. No payment was processed.";

  return (
    <CheckoutShell
      step={4}
      title="Payment Not Processed"
      description="Review the server error code and billing state below."
    >
      <div className="argyron-glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#fb7185]/35 bg-[#2a0a14] text-[#fb7185]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#fda4af]">
              {code}
            </div>
            <h2 className="mt-1 font-display text-base font-semibold text-white">
              Transaction Did Not Complete
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#fecdd3]">{message}</p>
            {invoiceId ? (
              <div className="mt-2 font-mono text-[11px] text-[#7e98c4]">
                Invoice Reference: {invoiceId}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#84b3ff]/12 pt-4">
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/billing">
              <Button type="button" size="sm" variant="secondary" className="rounded-xl text-xs">
                Return to Billing
              </Button>
            </Link>
            <Link href="/pricing">
              <Button type="button" size="sm" variant="secondary" className="rounded-xl text-xs">
                Review Plans
              </Button>
            </Link>
          </div>

          {invoiceId ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                try {
                  window.sessionStorage.removeItem(`argyron_pay_attempt_${invoiceId}`);
                } catch {
                  // ignore
                }
                router.push(
                  `/checkout/payment-method?invoice_id=${encodeURIComponent(
                    invoiceId
                  )}&plan=${encodeURIComponent(plan)}`
                );
              }}
              className="rounded-xl text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry Payment Check</span>
            </Button>
          ) : null}
        </div>
      </div>
    </CheckoutShell>
  );
}

export default function CheckoutFailedPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#030612] text-xs text-[#95a6c4]">
          Loading payment failure details...
        </div>
      }
    >
      <CheckoutFailedContent />
    </React.Suspense>
  );
}
