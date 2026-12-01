"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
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
  loadPendingVerification,
  savePendingVerification,
} from "@/lib/auth-api";
import { EMAIL_REGEX, maskEmailAddress } from "@/lib/auth-validation";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const urlToken = searchParams.get("token")?.trim() || "";
  const urlTicket = searchParams.get("ticket")?.trim() || "";
  const urlEmail = searchParams.get("email")?.trim() || "";

  const [email, setEmail] = React.useState(urlEmail);
  const [maskedEmail, setMaskedEmail] = React.useState(
    urlEmail ? maskEmailAddress(urlEmail) : ""
  );
  const [ticket, setTicket] = React.useState(urlTicket);
  const [devPreviewCode, setDevPreviewCode] = React.useState<string | null>(null);
  const [editingEmail, setEditingEmail] = React.useState(false);
  const [draftEmail, setDraftEmail] = React.useState("");
  const [emailError, setEmailError] = React.useState("");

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
      const resolvedEmail = urlEmail || stored.email || "";

      if (resolvedTicket) setTicket(resolvedTicket);
      if (resolvedEmail) {
        setEmail(resolvedEmail);
        setMaskedEmail(maskEmailAddress(resolvedEmail));
      } else if (stored.masked_email) {
        setMaskedEmail(stored.masked_email);
      }
      if (stored.email_preview_code) {
        setDevPreviewCode(stored.email_preview_code);
      }

      if (urlToken) {
        setVerifying(true);
        authApi
          .verifyEmail({ token: urlToken })
          .then((res) => {
            if (!active) return;
            savePendingVerification({ email_verified: res.email_verified });
            setVerifiedState({
              message: res.message,
              nextStep: res.next_step,
              accountStatus: res.account_status,
            });
          })
          .catch((err) => {
            if (!active) return;
            setStatusNotice({
              tone: "error",
              title: "Verification Link Invalid",
              message:
                err instanceof AuthApiError
                  ? err.message
                  : "Could not confirm email verification token.",
            });
          })
          .finally(() => {
            if (active) setVerifying(false);
          });
        return;
      }

      if (resolvedTicket) {
        authApi
          .getVerificationStatus(resolvedTicket)
          .then((status) => {
            if (!active) return;
            setMaskedEmail((prev) => status.masked_email || prev);
            if (status.email_verified) {
              savePendingVerification({ email_verified: true });
              setVerifiedState({
                message:
                  status.next_step === "verify_mobile"
                    ? "Email address confirmed. Proceed to Mobile OTP verification next."
                    : "Email address verified.",
                nextStep: status.next_step,
                accountStatus: status.account_status,
              });
            }
          })
          .catch(() => {
            // Allow manual email verification if ticket expired
          });
      }
    });
    return () => {
      active = false;
    };
  }, [urlEmail, urlTicket, urlToken]);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [cooldown]);

  const handleVerify = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatusNotice(null);

    if (otp.trim().length < 6) {
      setOtpError("Enter all 6 characters from your verification email.");
      return;
    }
    if (!EMAIL_REGEX.test(email.trim()) && !ticket) {
      setOtpError("Enter your registered email address first using Change Email.");
      return;
    }

    setOtpError("");
    setVerifying(true);
    try {
      const res = await authApi.verifyEmail({
        ...(EMAIL_REGEX.test(email.trim()) ? { email: email.trim() } : {}),
        ...(ticket ? { verification_ticket: ticket } : {}),
        code: otp.trim(),
      });
      savePendingVerification({ email_verified: res.email_verified });
      setVerifiedState({
        message: res.message,
        nextStep: res.next_step,
        accountStatus: res.account_status,
      });
    } catch (err) {
      setOtpError(
        err instanceof AuthApiError
          ? err.message
          : "Email verification failed. Check the 6-digit code and try again."
      );
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    setStatusNotice(null);
    if (!EMAIL_REGEX.test(email.trim()) && !ticket) {
      setEmailError("Provide your registered email address first.");
      setEditingEmail(true);
      return;
    }

    setResending(true);
    try {
      const res = await authApi.resendEmail({
        ...(EMAIL_REGEX.test(email.trim()) ? { email: email.trim() } : {}),
        ...(ticket ? { verification_ticket: ticket } : {}),
      });
      setCooldown(60);
      if (res.delivery?.development_mode && res.delivery.development_preview_code) {
        setDevPreviewCode(res.delivery.development_preview_code);
        savePendingVerification({
          email_preview_code: res.delivery.development_preview_code,
        });
      }
      setStatusNotice({
        tone: res.delivery?.dispatched === false ? "warning" : "info",
        title: "Email Verification Challenge Updated",
        message: res.message,
      });
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.code === "RESEND_COOLDOWN" && typeof err.extra.retry_after === "number") {
          setCooldown(err.extra.retry_after);
        }
        setStatusNotice({
          tone: "warning",
          title: "Cannot Resend Yet",
          message: err.message,
        });
      }
    } finally {
      setResending(false);
    }
  };

  const handleSaveEmail = () => {
    if (!EMAIL_REGEX.test(draftEmail.trim())) {
      setEmailError("Enter a valid enterprise email address.");
      return;
    }
    const nextEmail = draftEmail.trim().toLowerCase();
    setEmailError("");
    setEmail(nextEmail);
    setMaskedEmail(maskEmailAddress(nextEmail));
    savePendingVerification({ email: nextEmail });
    setEditingEmail(false);
    setVerifiedState(null);
  };

  const nextMobileHref = ticket
    ? `/verify-mobile?ticket=${encodeURIComponent(ticket)}`
    : "/verify-mobile";

  return (
    <AuthCard
      eyebrow="Identity Verification · Step 1"
      title="Email Verification"
      description="Confirm ownership of your enterprise email address before binding tenant telemetry access."
      footer={
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link
            href={nextMobileHref}
            className="text-[#9ec5ff] transition hover:text-white"
          >
            Mobile OTP Verification →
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
      {/* Email Destination Box */}
      <div className="rounded-xl border border-[#84b3ff]/18 bg-[#050b1d]/90 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#84b3ff]/24 bg-[#0b1838] text-[#93c5fd]">
              <Mail className="h-4 w-4" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#839ec9]">
                Target Address
              </div>
              <div className="text-xs font-medium text-white">
                {maskedEmail || "Enter your registered email"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setDraftEmail(email);
              setEmailError("");
              setEditingEmail((prev) => !prev);
            }}
            className="text-xs font-medium text-[#9ec5ff] transition hover:text-white cursor-pointer"
          >
            {editingEmail ? "Cancel" : email ? "Change Email" : "Specify Email"}
          </button>
        </div>

        {editingEmail ? (
          <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-end">
            <AuthTextField
              id="update-verify-email"
              label="Registered Email Address"
              type="email"
              value={draftEmail}
              onChange={(val) => {
                setDraftEmail(val);
                if (emailError) setEmailError("");
              }}
              error={emailError}
              className="flex-1"
            />
            <Button
              type="button"
              variant="secondary"
              onClick={handleSaveEmail}
              className="h-11"
            >
              Update Target
            </Button>
          </div>
        ) : null}
      </div>

      {devPreviewCode ? (
        <AuthNoticeBanner
          tone="info"
          title="Local Development Email Code"
          message={`Development mode is enabled (AUTH_DEV_MODE=true). Verification code: ${devPreviewCode}`}
        />
      ) : null}

      <form onSubmit={handleVerify} noValidate className="space-y-4">
        <OtpCodeInput
          label="6-Digit Email Verification Code"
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
            title="Email Address Verified"
            message={verifiedState.message}
          >
            <div className="mt-2 pt-1">
              <Link
                href={
                  verifiedState.accountStatus === "ACTIVE"
                    ? "/login"
                    : nextMobileHref
                }
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6ee7b7] hover:text-white underline-offset-2 hover:underline"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {verifiedState.accountStatus === "ACTIVE"
                    ? "Proceed to Sign In →"
                    : "Continue to Mobile OTP Verification →"}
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
              <span>Verifying Email...</span>
            </>
          ) : (
            <>
              <span>Verify Email Address</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>

        <div className="flex items-center justify-between gap-3 pt-1 text-xs">
          <span className="text-[#8097bf]">Didn&apos;t receive the verification message?</span>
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
                  : "Resend Verification"}
            </span>
          </button>
        </div>
      </form>
    </AuthCard>
  );
}

export default function VerifyEmailPage() {
  return (
    <React.Suspense
      fallback={
        <AuthCard
          eyebrow="Identity Verification · Step 1"
          title="Email Verification"
          description="Loading verification interface..."
        >
          <div className="h-44 animate-pulse rounded-xl bg-[#07112b]/60" />
        </AuthCard>
      }
    >
      <VerifyEmailContent />
    </React.Suspense>
  );
}
