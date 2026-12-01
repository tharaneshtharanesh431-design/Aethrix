"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  KeyRound,
  RotateCcw,
} from "lucide-react";
import { AuthNoticeBanner } from "@/components/argyron/auth/auth-fields";
import { AuthCard } from "@/components/argyron/auth/auth-shell";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type FailureMode = "credentials" | "oauth" | "locked";

const FAILURE_MODES: Record<
  FailureMode,
  {
    label: string;
    code: string;
    headline: string;
    detail: string;
    guidance: string;
  }
> = {
  credentials: {
    label: "Credentials",
    code: "AUTH_CREDENTIAL_MISMATCH",
    headline: "Identity verification did not match workspace records",
    detail:
      "The email/mobile identifier or password combination could not be validated against this tenant boundary.",
    guidance:
      "Verify keyboard layout, check your federated SSO provider if enforced, or rotate your password via Forgot Password.",
  },
  oauth: {
    label: "SSO Handshake",
    code: "OIDC_CALLBACK_REJECTED",
    headline: "Cross-platform SSO assertion was not accepted",
    detail:
      "Your external OAuth / SAML assertion expired or returned an unlinked workspace email claim.",
    guidance:
      "Link your external identity under Account Linking or retry directly through your organization portal.",
  },
  locked: {
    label: "Rate Guard",
    code: "AUTH_ATTEMPT_THROTTLED",
    headline: "Repeated sign-in attempts triggered protective cooldown",
    detail:
      "To safeguard cloud telemetry workspaces against credential stuffing, authentication is briefly paused.",
    guidance:
      "Wait 15 minutes before retrying, or verify identity via password recovery.",
  },
};

function AuthFailedContent() {
  const searchParams = useSearchParams();
  const urlMode = searchParams.get("mode");
  const initialMode: FailureMode =
    urlMode === "oauth" || urlMode === "locked" ? urlMode : "credentials";
  const urlCode = searchParams.get("code")?.trim();
  const urlMessage = searchParams.get("message")?.trim();

  const [mode, setMode] = React.useState<FailureMode>(initialMode);
  const [copied, setCopied] = React.useState(false);

  const baseInfo = FAILURE_MODES[mode];
  const displayedCode = urlCode && mode === initialMode ? urlCode : baseInfo.code;
  const displayedDetail =
    urlMessage && mode === initialMode ? urlMessage : baseInfo.detail;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard?.writeText(displayedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <AuthCard
      eyebrow="Authentication Diagnostic"
      title="Authentication Failed"
      description="ARGYRON could not complete sign-in authorization under your active security policy."
      footer={
        <Link
          href="/account-linking"
          className="text-[#9ec5ff] transition hover:text-white"
        >
          Link an external SSO identity instead →
        </Link>
      }
    >
      {/* Failure Scenario Reference Selector */}
      <div className="space-y-1.5">
        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
          Diagnostic State Reference
        </div>
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 p-1">
          {(Object.keys(FAILURE_MODES) as FailureMode[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={cn(
                "rounded-lg py-1.5 text-xs font-medium transition cursor-pointer",
                mode === key
                  ? "bg-[#2b121c] text-[#fecdd3] border border-[#f87171]/35"
                  : "text-[#8ea5ce] hover:text-white"
              )}
            >
              {FAILURE_MODES[key].label}
            </button>
          ))}
        </div>
      </div>

      <AuthNoticeBanner
        tone="error"
        title={baseInfo.headline}
        message={displayedDetail}
      />

      {/* Diagnostic Details Card */}
      <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-[11px] text-[#fca5a5]">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>{displayedCode}</span>
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1 rounded-md border border-[#84b3ff]/20 bg-[#0a1634] px-2 py-1 text-[11px] font-medium text-[#b9d0f6] transition hover:text-white cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-[#34d399]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy Code</span>
              </>
            )}
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[#95a6c4]">{baseInfo.guidance}</p>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <Link
          href="/login"
          className={cn(
            buttonVariants({ variant: "default", size: "lg" }),
            "h-11 rounded-xl text-sm font-semibold"
          )}
        >
          <RotateCcw className="h-4 w-4" />
          <span>Retry Sign In</span>
        </Link>
        <Link
          href="/forgot-password"
          className={cn(
            buttonVariants({ variant: "secondary", size: "lg" }),
            "h-11 rounded-xl text-sm font-medium"
          )}
        >
          <KeyRound className="h-4 w-4" />
          <span>Reset Password</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </AuthCard>
  );
}

export default function AuthFailedPage() {
  return (
    <React.Suspense
      fallback={
        <AuthCard
          eyebrow="Authentication Diagnostic"
          title="Authentication Failed"
          description="Loading failure diagnostics..."
        >
          <div className="h-48 animate-pulse rounded-xl bg-[#07112b]/60" />
        </AuthCard>
      }
    >
      <AuthFailedContent />
    </React.Suspense>
  );
}
