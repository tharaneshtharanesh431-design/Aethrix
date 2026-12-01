"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, CreditCard, ShieldAlert } from "lucide-react";
import { DashboardAuthGuard } from "@/components/auth/dashboard-auth-guard";
import { DashboardShell } from "@/components/navigation/dashboard-shell";
import { useCurrentOrganization } from "@/lib/api/use-platform-data";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: 1, label: "Plan & Summary", href: "/checkout" },
  { id: 2, label: "Payment Method", href: "/checkout/payment-method" },
  { id: 3, label: "Processing", href: "/checkout/processing" },
  { id: 4, label: "Confirmation", href: "/checkout/success" },
] as const;

function CheckoutInner({
  step,
  title,
  description,
  children,
}: {
  step: 1 | 2 | 3 | 4;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const orgQuery = useCurrentOrganization();
  const role = orgQuery.data?.role;
  const canBill = role === "OWNER" || role === "ADMIN";

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="space-y-3 border-b border-[#84b3ff]/14 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.15em] text-[#00D9FF]">
            <CreditCard className="h-3.5 w-3.5" />
            <span>Administration · Tenant Checkout</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <Link href="/pricing" className="text-[#9ec5ff] hover:text-white">
              Pricing &amp; Plans
            </Link>
            <span className="text-[#4a628d]">·</span>
            <Link href="/dashboard/billing" className="text-[#9ec5ff] hover:text-white">
              Billing Overview
            </Link>
          </div>
        </div>

        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F2F7FA] sm:text-3xl">
          {title}
        </h1>
        <p className="text-sm text-[#95a6c4]">{description}</p>

        {/* Checkout Stepper */}
        <div className="grid grid-cols-2 gap-2 pt-2 sm:grid-cols-4">
          {STEPS.map((item) => {
            const done = item.id < step;
            const active = item.id === step;
            return (
              <div
                key={item.id}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-3 py-2 text-xs",
                  active
                    ? "border-[#00D9FF]/50 bg-[#091c42] text-white"
                    : done
                      ? "border-[#34d399]/35 bg-[#05231b]/70 text-[#6ee7b7]"
                      : "border-[#84b3ff]/14 bg-[#050b1d]/85 text-[#7e98c4]"
                )}
              >
                {done ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#34d399]" />
                ) : (
                  <span className="font-mono text-[10px]">{item.id}.</span>
                )}
                <span className="truncate font-medium">{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {role && !canBill ? (
        <div className="rounded-2xl border border-[#fbbf24]/30 bg-[#1f1506]/80 p-4 text-xs text-[#fde68a]">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]" />
            <div>
              <div className="font-semibold text-white">
                Organization ADMIN or OWNER Role Required ({role})
              </div>
              <p className="mt-1 leading-relaxed">
                Subscription changes and invoice payment initiation require ADMIN or OWNER
                permissions in <span className="font-mono">{orgQuery.data?.organization.name}</span>.
              </p>
              <Link
                href="/access-denied?scope=billing:subscription&role=ADMIN"
                className="mt-2 inline-block font-mono text-[11px] text-[#00D9FF] hover:underline"
              >
                Inspect RBAC Policy Boundary →
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      <div className="rounded-2xl border border-[#84b3ff]/18 bg-[#050b1d]/90 p-4 text-xs text-[#9eb5db]">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]" />
          <span>
            ARGYRON enforces strict financial honesty: raw card details are never collected
            or stored locally, and paid transitions occur only after verified backend payment
            gateway confirmation.
          </span>
        </div>
      </div>

      {children}
    </div>
  );
}

export function CheckoutShell({
  step,
  title,
  description,
  children,
}: {
  step: 1 | 2 | 3 | 4;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <DashboardAuthGuard>
      <DashboardShell>
        <CheckoutInner step={step} title={title} description={description}>
          {children}
        </CheckoutInner>
      </DashboardShell>
    </DashboardAuthGuard>
  );
}
