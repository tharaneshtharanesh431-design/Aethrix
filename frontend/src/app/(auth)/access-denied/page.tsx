"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Lock, ShieldAlert, SwitchCamera } from "lucide-react";
import { AuthNoticeBanner } from "@/components/argyron/auth/auth-fields";
import { AuthCard } from "@/components/argyron/auth/auth-shell";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function AccessDeniedContent() {
  const searchParams = useSearchParams();
  const boundary = searchParams.get("scope")?.trim() || "organization / RBAC boundary";
  const requiredRole = searchParams.get("role")?.trim() || "ADMIN or OWNER";
  const reason = searchParams.get("reason")?.trim();

  return (
    <AuthCard
      eyebrow="HTTP 403 · IAM Policy Boundary"
      title="Access Denied"
      description="Your authenticated identity does not currently hold permission for the requested ARGYRON tenant scope."
      footer={
        <Link
          href="/?intro=0"
          className="text-[#9ec5ff] transition hover:text-white"
        >
          Return to ARGYRON Platform Overview →
        </Link>
      }
    >
      <div className="rounded-xl border border-[#fbbf24]/30 bg-[#1f1506]/75 p-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#fbbf24]/35 bg-[#2d1e07] text-[#fbbf24]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#fcd34d]">
              POLICY_BOUNDARY_RESTRICTED
            </div>
            <h2 className="mt-1 font-display text-sm font-semibold text-white">
              Organization Role Authorization Required
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#fDE68A]/85">
              {reason ||
                "Protected billing actions, IAM onboarding mutations, and team governance operations require elevated workspace RBAC assignment."}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 p-4 text-xs text-[#9cb1d4]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#7891bd]">Requested Boundary</span>
          <span className="truncate font-mono text-white">{boundary}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#7891bd]">Enforcement Policy</span>
          <span className="font-mono text-[#93c5fd]">
            RBAC ({requiredRole}) + PostgreSQL RLS
          </span>
        </div>
      </div>

      <AuthNoticeBanner
        tone="info"
        title="Workspace Elevation Guidance"
        message="Return to the workspace dashboard, request role elevation from an organization Owner/Admin, or sign in with an authorized account."
      />

      <div className="grid gap-2.5 sm:grid-cols-2">
        <Link
          href="/dashboard"
          className={cn(
            buttonVariants({ variant: "default", size: "lg" }),
            "h-11 rounded-xl text-sm font-semibold"
          )}
        >
          <span>Return to Dashboard</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href="/login"
          className={cn(
            buttonVariants({ variant: "secondary", size: "lg" }),
            "h-11 rounded-xl text-sm font-medium"
          )}
        >
          <SwitchCamera className="h-4 w-4" />
          <span>Switch Account</span>
        </Link>
      </div>

      <Link
        href="/account-linking"
        className="flex items-center justify-center gap-1.5 text-xs text-[#9ec5ff] transition hover:text-white"
      >
        <Lock className="h-3.5 w-3.5" />
        <span>Inspect SSO Identity Binding</span>
      </Link>
    </AuthCard>
  );
}

export default function AccessDeniedPage() {
  return (
    <React.Suspense
      fallback={
        <AuthCard
          eyebrow="HTTP 403 · IAM Policy Boundary"
          title="Access Denied"
          description="Loading policy boundary details..."
        >
          <div className="h-48 animate-pulse rounded-xl bg-[#07112b]/60" />
        </AuthCard>
      }
    >
      <AccessDeniedContent />
    </React.Suspense>
  );
}
