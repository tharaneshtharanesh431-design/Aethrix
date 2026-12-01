"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { CheckoutShell } from "@/components/billing/checkout-shell";
import { Button } from "@/components/ui/button";
import { useBillingOverview } from "@/lib/api/use-platform-data";

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const invoiceId = searchParams.get("invoice_id")?.trim() || "";
  const overviewQuery = useBillingOverview();
  const data = overviewQuery.data;

  const matchedInvoice = data?.invoices.find((i) => i.id === invoiceId);
  const serverConfirmed = Boolean(
    data?.payment_provider_configured &&
      matchedInvoice &&
      matchedInvoice.status === "PAID"
  );

  return (
    <CheckoutShell
      step={4}
      title={serverConfirmed ? "Payment Confirmed" : "Payment Confirmation Pending"}
      description="ARGYRON renders confirmed payment state strictly from verified backend gateway records."
    >
      {overviewQuery.isLoading ? (
        <div className="h-44 animate-pulse rounded-2xl bg-[#07112b]" />
      ) : serverConfirmed && matchedInvoice ? (
        <div className="argyron-glass-panel rounded-2xl p-6 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#34d399]/35 bg-[#05231b] text-[#34d399]">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h2 className="font-display text-lg font-semibold text-white">
            Payment Verified for {matchedInvoice.invoice_number}
          </h2>
          <p className="text-xs text-[#a8dec8]">
            Amount settled: ${matchedInvoice.amount_usd.toFixed(2)} {matchedInvoice.currency} via{" "}
            {data?.payment_provider}.
          </p>
          <div className="flex justify-center gap-2.5">
            <Link href="/dashboard/billing">
              <Button size="sm" className="rounded-xl text-xs font-semibold">
                Go to Billing Overview
              </Button>
            </Link>
            <Link href="/dashboard/billing/transactions">
              <Button size="sm" variant="secondary" className="rounded-xl text-xs">
                View Transactions
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="argyron-glass-panel rounded-2xl p-6 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#fbbf24]/35 bg-[#1f1606] text-[#fbbf24]">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h2 className="font-display text-lg font-semibold text-white">
            No Server Payment Confirmation Recorded
          </h2>
          <p className="mx-auto max-w-md text-xs leading-relaxed text-[#fde68a]">
            {data?.payment_provider_configured
              ? "The referenced invoice has not transitioned to PAID status."
              : "No external payment provider is configured in this environment, so no real charge was verified or completed."}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <Link href="/dashboard/billing">
              <Button size="sm" className="rounded-xl text-xs font-semibold">
                Return to Billing Overview
              </Button>
            </Link>
            <Link href="/dashboard/billing/transactions">
              <Button size="sm" variant="secondary" className="rounded-xl text-xs">
                Inspect Invoice Ledger
              </Button>
            </Link>
          </div>
        </div>
      )}
    </CheckoutShell>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#030612] text-xs text-[#95a6c4]">
          Verifying server payment confirmation...
        </div>
      }
    >
      <CheckoutSuccessContent />
    </React.Suspense>
  );
}
