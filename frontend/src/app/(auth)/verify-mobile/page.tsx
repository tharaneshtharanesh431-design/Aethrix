"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Smartphone,
} from "lucide-react";
import {
  AuthNoticeBanner,
  AuthTextField,
  OtpCodeInput,
} from "@/components/argyron/auth/auth-fields";
import { AuthCard } from "@/components/argyron/auth/auth-shell";
import { Button } from "@/components/ui/button";
import {
  AuthApiError,
  authApi,
  clearPendingVerification,
  loadPendingVerification,
  savePendingVerification,
} from "@/lib/auth-api";
import {
  MOBILE_REGEX,
  maskMobileNumber,
  normalizeMobile,
} from "@/lib/auth-validation";

function VerifyMobileContent() {
  const searchParams = useSearchParams();
  const urlTicket = searchParams.get("ticket")?.trim() || "";
  const urlMobile = searchParams.get("mobile")?.trim() || "";

  const [mobile, setMobile] = React.useState(urlMobile);
  const [maskedMobile, setMaskedMobile] = React.useState(
    urlMobile ? maskMobileNumber(urlMobile) : ""
  );
  const [ticket, setTicket] = React.useState(urlTicket);
  const [devPreviewOtp, setDevPreviewOtp] = React.useState<string | null>(null);
  const [editingMobile, setEditingMobile] = React.useState(false);
  const [draftMobile, setDraftMobile] = React.useState("");
  const [mobileError, setMobileError] = React.useState("");

  const [otp, setOtp] = React.useState("");
  const [otpError, setOtpError] = React.useState("");
  const [cooldown, setCooldown] = React.useState(0);
  const [verifying, setVerifying] = React.useState(false);
  const [resending, setResending] = React.useState(false);
  const [verifiedState, setVerifiedState] = React.useState<{
    message: string;
    nextStep: string;
    accountStatus: string;
  } | null>(null);
  const [statusNotice, setStatusNotice] = React.useState<{
    tone: "info" | "warning" | "error" | "success";
    title: string;
    message: string;
  } | null>(null);

  React.useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const stored = loadPendingVerification();
      const resolvedTicket = urlTicket || stored.verification_ticket || "";
      const resolvedMobile = urlMobile || stored.mobile_number || "";

      if (resolvedTicket) setTicket(resolvedTicket);
      if (resolvedMobile) {
        setMobile(resolvedMobile);
        setMaskedMobile(maskMobileNumber(resolvedMobile));
      } else if (stored.masked_mobile) {
        setMaskedMobile(stored.masked_mobile);
      }
      if (stored.mobile_preview_code) {
        setDevPreviewOtp(stored.mobile_preview_code);
      }

      if (resolvedTicket) {
        authApi
          .getVerificationStatus(resolvedTicket)
          .then((status) => {
            if (!active) return;
            setMaskedMobile((prev) => status.masked_mobile || prev);
            if (status.mobile_verified) {
              savePendingVerification({ mobile_verified: true });
              setVerifiedState({
                message:
                  status.account_status === "ACTIVE"
                    ? "Your account is active. You can sign in now."
                    : "Mobile OTP verified. Complete email verification next.",
                nextStep: status.next_step,
                accountStatus: status.account_status,
              });
            }
          })
          .catch(() => {
            // Ignore expired tickets cleanly
          });
      }
    });
    return () => {
      active = false;
    };
  }, [urlMobile, urlTicket]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatusNotice(null);

    if (otp.trim().length < 6) {
      setOtpError("Enter the complete 6-digit SMS verification code.");
      return;
    }

    const normalizedMobile = mobile.trim() ? normalizeMobile(mobile) : "";
    if (!MOBILE_REGEX.test(normalizedMobile) && !ticket) {
      setOtpError("Specify your registered mobile number first using Change Number.");
      return;
    }

    setOtpError("");
    setVerifying(true);
    try {
      const res = await authApi.verifyMobileOtp({
        ...(MOBILE_REGEX.test(normalizedMobile)
          ? { mobile_number: normalizedMobile }
          : {}),
        ...(ticket ? { verification_ticket: ticket } : {}),
        otp: otp.trim(),
      });
      if (res.account_status === "ACTIVE") {
        clearPendingVerification();
      } else {
        savePendingVerification({ mobile_verified: res.mobile_verified });
      }
      setVerifiedState({
        message: res.message,
        nextStep: res.next_step,
        accountStatus: res.account_status,
      });
    } catch (err) {
      setOtpError(
        err instanceof AuthApiError
          ? err.message
          : "SMS OTP verification failed. Check the code and try again."
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    setStatusNotice(null);
    const normalizedMobile = mobile.trim() ? normalizeMobile(mobile) : "";
    if (!MOBILE_REGEX.test(normalizedMobile) && !ticket) {
      setMobileError("Enter your registered mobile number first.");
      setEditingMobile(true);
      return;
    }

    setResending(true);
    try {
      const res = await authApi.resendMobileOtp({
        ...(MOBILE_REGEX.test(normalizedMobile)
          ? { mobile_number: normalizedMobile }
          : {}),
        ...(ticket ? { verification_ticket: ticket } : {}),
      });
      setCooldown(45);
      if (res.delivery?.development_mode && res.delivery.development_preview_code) {
        setDevPreviewOtp(res.delivery.development_preview_code);
        savePendingVerification({
          mobile_preview_code: res.delivery.development_preview_code,
        });
      }
      setStatusNotice({
        tone: res.delivery?.dispatched === false ? "warning" : "info",
        title: "Mobile OTP Challenge Updated",
        message: res.message,
      });
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.code === "RESEND_COOLDOWN" && typeof err.extra.retry_after === "number") {
          setCooldown(err.extra.retry_after);
        }
        setStatusNotice({
          tone: "warning",
          title: "Cannot Resend OTP Yet",
          message: err.message,
        });
      }
    } finally {
      setResending(false);
    }
  };

  const handleSaveMobile = () => {
    const normalized = normalizeMobile(draftMobile);
    if (!MOBILE_REGEX.test(normalized)) {
      setMobileError("Enter a valid mobile number with country code.");
      return;
    }
    setMobileError("");
    setMobile(normalized);
    setMaskedMobile(maskMobileNumber(normalized));
    savePendingVerification({ mobile_number: normalized });
    setEditingMobile(false);
    setVerifiedState(null);
  };

  const emailHref = ticket
    ? `/verify-email?ticket=${encodeURIComponent(ticket)}`
    : "/verify-email";

  return (
    <AuthCard
      eyebrow="Identity Verification · Step 2"
      title="Mobile OTP Verification"
      description="Complete multi-factor mobile confirmation to protect tenant authentication and credential changes."
      footer={
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link
            href={emailHref}
            className="text-[#9ec5ff] transition hover:text-white"
          >
            ← Switch to Email Verification
          </Link>
          <span className="text-[#415377]">·</span>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 font-medium text-[#9ec5ff] transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      }
    >
      <div className="rounded-xl border border-[#84b3ff]/18 bg-[#050b1d]/90 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#84b3ff]/24 bg-[#0b1838] text-[#93c5fd]">
              <Smartphone className="h-4 w-4" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#839ec9]">
                SMS Destination
              </div>
              <div className="text-xs font-medium text-white">
                {maskedMobile || "Enter your registered mobile number"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setDraftMobile(mobile);
              setMobileError("");
              setEditingMobile((prev) => !prev);
            }}
            className="text-xs font-medium text-[#9ec5ff] transition hover:text-white cursor-pointer"
          >
            {editingMobile ? "Cancel" : mobile ? "Change Number" : "Specify Number"}
          </button>
        </div>

        {editingMobile ? (
          <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-end">
            <AuthTextField
              id="update-verify-mobile"
              label="Registered Mobile Number"
              type="tel"
              value={draftMobile}
              onChange={(val) => {
                setDraftMobile(val);
                if (mobileError) setMobileError("");
              }}
              error={mobileError}
              className="flex-1"
            />
            <Button
              type="button"
              variant="secondary"
              onClick={handleSaveMobile}
              className="h-11"
            >
              Save Number
            </Button>
          </div>
        ) : null}
      </div>

      {devPreviewOtp ? (
        <AuthNoticeBanner
          tone="info"
          title="Local Development SMS OTP"
          message={`Development mode is enabled (AUTH_DEV_MODE=true). Mobile OTP: ${devPreviewOtp}`}
        />
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <OtpCodeInput
          label="6-Digit SMS Verification Code"
          value={otp}
          onChange={(val) => {
            setOtp(val);
            if (otpError) setOtpError("");
          }}
          error={otpError}
        />

        {statusNotice ? (
          <AuthNoticeBanner
            tone={statusNotice.tone}
            title={statusNotice.title}
            message={statusNotice.message}
          />
        ) : null}

        {verifiedState ? (
          <AuthNoticeBanner
            tone="success"
            title={
              verifiedState.accountStatus === "ACTIVE"
                ? "Account Activated"
                : "Mobile Number Verified"
            }
            message={verifiedState.message}
          >
            <div className="mt-2 pt-1">
              <Link
                href={
                  verifiedState.accountStatus === "ACTIVE"
                    ? "/login"
                    : emailHref
                }
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6ee7b7] hover:text-white underline-offset-2 hover:underline"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {verifiedState.accountStatus === "ACTIVE"
                    ? "Continue to Sign In →"
                    : "Complete Email Verification →"}
                </span>
              </Link>
            </div>
          </AuthNoticeBanner>
        ) : null}

        <Button
          type="submit"
          variant="default"
          size="lg"
          disabled={verifying}
          className="h-11 w-full rounded-xl text-sm font-semibold"
        >
          {verifying ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Verifying OTP...</span>
            </>
          ) : (
            <>
              <span>Verify Mobile OTP</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>

        <div className="flex items-center justify-between gap-3 pt-1 text-xs">
          <span className="text-[#8097bf]">SMS delayed on carrier?</span>
          <button
            type="button"
            disabled={cooldown > 0 || resending}
            onClick={handleResend}
            className="inline-flex items-center gap-1.5 font-medium text-[#9ec5ff] transition hover:text-white disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
            <span>
              {cooldown > 0
                ? `Resend in ${cooldown}s`
                : resending
                  ? "Sending..."
                  : "Resend SMS Code"}
            </span>
          </button>
        </div>
      </form>
    </AuthCard>
  );
}

export default function VerifyMobilePage() {
  return (
    <React.Suspense
      fallback={
        <AuthCard
          eyebrow="Identity Verification · Step 2"
          title="Mobile OTP Verification"
          description="Loading OTP verification interface..."
        >
          <div className="h-44 animate-pulse rounded-xl bg-[#07112b]/60" />
        </AuthCard>
      }
    >
      <VerifyMobileContent />
    </React.Suspense>
  );
}
