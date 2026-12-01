"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { AuthNoticeBanner } from "@/components/argyron/auth/auth-fields";
import { AuthCard } from "@/components/argyron/auth/auth-shell";
import { buttonVariants } from "@/components/ui/button";
import {
  AuthApiError,
  authApi,
  loadPendingVerification,
  type VerificationStatusResponse,
} from "@/lib/auth-api";
import { cn } from "@/lib/utils";

function AccountVerificationContent() {
  const searchParams = useSearchParams();
  const urlTicket = searchParams.get("ticket")?.trim() || "";

  const [ticket, setTicket] = React.useState(urlTicket);
  const [statusData, setStatusData] =
    React.useState<VerificationStatusResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const stored = loadPendingVerification();
      const resolvedTicket = urlTicket || stored.verification_ticket || "";
      setTicket(resolvedTicket);

      if (!resolvedTicket) {
        setLoading(false);
        return;
      }

      authApi
        .getVerificationStatus(resolvedTicket)
        .then((res) => {
          if (active) setStatusData(res);
        })
        .catch((err) => {
          if (active) {
            setErrorMessage(
              err instanceof AuthApiError
                ? err.message
                : "Verification status could not be loaded."
            );
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    });
    return () => {
      active = false;
    };
  }, [urlTicket]);

  const emailDone = statusData?.email_verified ?? false;
  const mobileDone = statusData?.mobile_verified ?? false;
  const accountActive = statusData?.account_status === "ACTIVE";
  const ticketSuffix = ticket ? `?ticket=${encodeURIComponent(ticket)}` : "";

  const steps = [
    {
      id: "email",
      label: "Enterprise Email Confirmation",
      detail: statusData
        ? emailDone
          ? `Verified (${statusData.masked_email})`
          : `Confirm code sent for ${statusData.masked_email}`
        : "Awaiting registration verification ticket",
      done: emailDone,
      href: `/verify-email${ticketSuffix}`,
      actionLabel: emailDone ? "Verified" : "Verify Email",
      icon: Mail,
    },
    {
      id: "mobile",
      label: "Mobile SMS Two-Factor Enrollment",
      detail: statusData
        ? mobileDone
          ? `Verified (${statusData.masked_mobile})`
          : `Confirm 6-digit OTP for ${statusData.masked_mobile}`
        : "Complete SMS OTP challenge after registration",
      done: mobileDone,
      href: `/verify-mobile${ticketSuffix}`,
      actionLabel: mobileDone ? "Verified" : "Verify Mobile",
      icon: Smartphone,
    },
    {
      id: "activation",
      label: "Account Activation Gate",
      detail: accountActive
        ? "Account status ACTIVE — sign in enabled"
        : "Unlocks once both email and mobile verification succeed",
      done: accountActive,
      href: accountActive ? "/login" : `/verify-email${ticketSuffix}`,
      actionLabel: accountActive ? "Sign In" : "Pending",
      icon: ShieldCheck,
    },
  ];

  return (
    <AuthCard
      eyebrow="Onboarding Readiness"
      title="Account Verification"
      description="Live verification status for your email, mobile OTP, and account activation gate."
      footer={
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 font-medium text-[#9ec5ff] transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Sign In</span>
        </Link>
      }
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 p-6 text-xs text-[#9eb4d9]">
          <Loader2 className="h-4 w-4 animate-spin text-[#8ec0ff]" />
          <span>Loading live verification status...</span>
        </div>
      ) : (
        <>
          <div className="space-y-2.5">
            {steps.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 p-3.5"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                        step.done
                          ? "border-[#34d399]/35 bg-[#072620] text-[#34d399]"
                          : "border-[#84b3ff]/24 bg-[#0a1634] text-[#93c5fd]"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-white">
                        <span>{step.label}</span>
                        {step.done ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#34d399]" />
                        ) : (
                          <Clock className="h-3.5 w-3.5 text-[#fbbf24]" />
                        )}
                      </div>
                      <p className="mt-0.5 text-[11.5px] leading-snug text-[#8fa5cb]">
                        {step.detail}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={step.href}
                    className="shrink-0 rounded-lg border border-[#84b3ff]/20 bg-[#0a1634] px-2.5 py-1 text-[11px] font-medium text-[#c8ddff] transition hover:border-[#9ec5ff]/45 hover:text-white"
                  >
                    {step.actionLabel}
                  </Link>
                </div>
              );
            })}
          </div>

          {errorMessage ? (
            <AuthNoticeBanner
              tone="warning"
              title="Verification Ticket Expired or Missing"
              message={errorMessage}
            />
          ) : !statusData ? (
            <AuthNoticeBanner
              tone="info"
              title="Start Registration or Sign In to Resume Verification"
              message="Create an account on /signup or attempt sign-in on /login with your unverified credentials to load your active verification status."
            />
          ) : (
            <AuthNoticeBanner
              tone={accountActive ? "success" : "info"}
              title={
                accountActive
                  ? `Account @${statusData.username} Is Active`
                  : `Verification Pending for @${statusData.username}`
              }
              message={
                accountActive
                  ? "Email and mobile verification are complete. Proceed to Sign In to establish your authenticated session."
                  : "Complete both email and mobile verification checkpoints before signing in."
              }
            />
          )}

          <Link
            href={
              accountActive
                ? "/login"
                : !emailDone
                  ? `/verify-email${ticketSuffix}`
                  : `/verify-mobile${ticketSuffix}`
            }
            className={cn(
              buttonVariants({ variant: "default", size: "lg" }),
              "h-11 w-full rounded-xl text-sm font-semibold"
            )}
          >
            <span>
              {accountActive
                ? "Continue to Sign In"
                : !emailDone
                  ? "Continue to Email Verification"
                  : "Continue to Mobile OTP"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </>
      )}
    </AuthCard>
  );
}

export default function AccountVerificationPage() {
  return (
    <React.Suspense
      fallback={
        <AuthCard
          eyebrow="Onboarding Readiness"
          title="Account Verification"
          description="Loading verification checkpoints..."
        >
          <div className="h-48 animate-pulse rounded-xl bg-[#07112b]/60" />
        </AuthCard>
      }
    >
      <AccountVerificationContent />
    </React.Suspense>
  );
}
