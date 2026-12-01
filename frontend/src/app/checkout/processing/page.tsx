"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Clock, Loader2, RefreshCw } from "lucide-react";
import { CheckoutShell } from "@/components/billing/checkout-shell";
import { Button } from "@/components/ui/button";
import { platformApi, PlatformApiError } from "@/lib/api/platform-api";

type PayOutcome =
  | { outcome: "success" }
  | { outcome: "failed"; code: string; message: string };

const inflightPayAttempts = new Map<string, Promise<PayOutcome>>();

function getOrStartPayAttempt(
  invoiceId: string,
  idempotencyKey: string
): Promise<PayOutcome> {
  const existing = inflightPayAttempts.get(idempotencyKey);
  if (existing) return existing;

  try {
    window.sessionStorage.setItem(
      idempotencyKey,
      JSON.stringify({ status: "pending", ts: Date.now() })
    );
  } catch {
    // ignore storage errors
  }

  const attempt: Promise<PayOutcome> = platformApi
    .payInvoice(invoiceId)
    .then((): PayOutcome => {
      try {
        window.sessionStorage.setItem(
          idempotencyKey,
          JSON.stringify({ status: "success" })
        );
      } catch {
        // ignore
      }
      return { outcome: "success" };
    })
    .catch((err): PayOutcome => {
      const code =
        err instanceof PlatformApiError ? err.code : "PAYMENT_PROCESSING_ERROR";
      const message =
        err instanceof PlatformApiError
          ? err.message
          : "Payment processing could not be completed.";
      try {
        window.sessionStorage.setItem(
          idempotencyKey,
          JSON.stringify({ status: "failed", code, message })
        );
      } catch {
        // ignore
      }
      return { outcome: "failed", code, message };
    })
    .finally(() => {
      inflightPayAttempts.delete(idempotencyKey);
    });

  inflightPayAttempts.set(idempotencyKey, attempt);
  return attempt;
}

function ProcessingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const invoiceId = searchParams.get("invoice_id")?.trim() || "";
  const plan = searchParams.get("plan")?.trim() || "";
  const initiate = searchParams.get("initiate") === "1";

  const [pendingReason, setPendingReason] = React.useState<string>(
    "Awaiting server-side payment authorization status."
  );
  const [checking, setChecking] = React.useState(false);

  React.useEffect(() => {
    if (!invoiceId || !initiate) {
      return;
    }

    const idempotencyKey = `argyron_pay_attempt_${invoiceId}`;
    let hasStalePending = false;
    try {
      const prior = window.sessionStorage.getItem(idempotencyKey);
      if (prior) {
        const parsed = JSON.parse(prior) as {
          status: "failed" | "success" | "pending";
          code?: string;
          message?: string;
        };
        if (parsed.status === "success") {
          router.replace(
            `/checkout/success?invoice_id=${encodeURIComponent(invoiceId)}`
          );
          return;
        }
        if (parsed.status === "failed") {
          router.replace(
            `/checkout/failed?invoice_id=${encodeURIComponent(
              invoiceId
            )}&plan=${encodeURIComponent(plan)}&code=${encodeURIComponent(
              parsed.code || "PAYMENT_PROVIDER_NOT_CONFIGURED"
            )}&message=${encodeURIComponent(parsed.message || "")}`
          );
          return;
        }
        hasStalePending = !inflightPayAttempts.has(idempotencyKey);
      }
    } catch {
      // Proceed cleanly if sessionStorage disabled
    }

    let active = true;
    if (hasStalePending) {
      void platformApi
        .getBillingOverview()
        .then((overview) => {
          if (!active) return;
          const inv = overview.invoices.find((i) => i.id === invoiceId);
          if (inv && inv.status === "PAID" && overview.payment_provider_configured) {
            router.replace(
              `/checkout/success?invoice_id=${encodeURIComponent(invoiceId)}`
            );
            return;
          }
          setPendingReason(
            inv
              ? `Previous attempt interrupted cleanly without double-charging. Invoice ${inv.invoice_number} status is ${inv.status}.`
              : "Previous attempt interrupted. Use Check Server Invoice Status or return to Payment Method to retry."
          );
        })
        .catch(() => {
          // keep default pending state
        });
      return () => {
        active = false;
      };
    }

    void getOrStartPayAttempt(invoiceId, idempotencyKey).then((res) => {
      if (!active) return;
      if (res.outcome === "success") {
        router.replace(`/checkout/success?invoice_id=${encodeURIComponent(invoiceId)}`);
      } else {
        router.replace(
          `/checkout/failed?invoice_id=${encodeURIComponent(
            invoiceId
          )}&plan=${encodeURIComponent(plan)}&code=${encodeURIComponent(
            res.code
          )}&message=${encodeURIComponent(res.message)}`
        );
      }
    });

    return () => {
      active = false;
    };
  }, [initiate, invoiceId, plan, router]);

  const handleRefreshStatus = async () => {
    setChecking(true);
    try {
      const overview = await platformApi.getBillingOverview();
      const inv = overview.invoices.find((i) => i.id === invoiceId);
      if (inv && inv.status === "PAID" && overview.payment_provider_configured) {
        router.replace(`/checkout/success?invoice_id=${encodeURIComponent(invoiceId)}`);
        return;
      }
      setPendingReason(
        inv
          ? `Current invoice ${inv.invoice_number} status is ${inv.status} (${overview.payment_provider}).`
          : "No active invoice confirmation found yet."
      );
    } catch (err) {
      setPendingReason(
        err instanceof PlatformApiError
          ? err.message
          : "Unable to query billing status right now."
      );
    } finally {
      setChecking(false);
    }
  };

  return (
    <CheckoutShell
      step={3}
      title="Payment Authorization & Verification"
      description="Idempotency-guarded payment initiation and server transaction status polling."
    >
      <div className="argyron-glass-panel rounded-2xl p-8 text-center space-y-4">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#00D9FF]/35 bg-[#06182c] text-[#00D9FF]">
          {initiate && invoiceId ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <Clock className="h-6 w-6" />
          )}
        </div>

        <h2 className="font-display text-lg font-semibold text-white">
          {initiate && invoiceId
            ? "Verifying Payment Gateway & Invoice Status"
            : "Transaction Status Pending Verification"}
        </h2>
        <p className="mx-auto max-w-md text-xs leading-relaxed text-[#95a6c4]">
          {pendingReason}
        </p>

        {invoiceId ? (
          <div className="font-mono text-[11px] text-[#7e98c4]">
            Invoice Reference: {invoiceId}
          </div>
        ) : null}

        <div className="flex flex-wrap justify-center gap-2.5 pt-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={checking}
            onClick={() => void handleRefreshStatus()}
            className="rounded-xl text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
            <span>Check Server Invoice Status</span>
          </Button>
          <Link href="/dashboard/billing">
            <Button type="button" size="sm" variant="secondary" className="rounded-xl text-xs">
              Return to Billing Overview
            </Button>
          </Link>
        </div>
      </div>
    </CheckoutShell>
  );
}

export default function CheckoutProcessingPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#030612] text-xs text-[#95a6c4]">
          Checking transaction status...
        </div>
      }
    >
      <ProcessingContent />
    </React.Suspense>
  );
}
