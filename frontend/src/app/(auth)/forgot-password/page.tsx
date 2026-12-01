"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, KeyRound, Loader2, Mail, Smartphone } from "lucide-react";
import {
  AuthNoticeBanner,
  AuthTextField,
} from "@/components/argyron/auth/auth-fields";
import { AuthCard } from "@/components/argyron/auth/auth-shell";
import { Button } from "@/components/ui/button";
import {
  AuthApiError,
  authApi,
  type ForgotPasswordResponse,
  savePendingRecovery,
} from "@/lib/auth-api";
import { EMAIL_REGEX, MOBILE_REGEX, normalizeMobile } from "@/lib/auth-validation";

type RecoveryChannel = "email" | "mobile";

export default function ForgotPasswordPage() {
  const [channel, setChannel] = React.useState<RecoveryChannel>("email");
  const [contact, setContact] = React.useState("");
  const [error, setError] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<ForgotPasswordResponse | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = contact.trim();

    if (channel === "email") {
      if (!EMAIL_REGEX.test(trimmed)) {
        setError("Enter the registered enterprise email address.");
        return;
      }
    } else if (!MOBILE_REGEX.test(normalizeMobile(trimmed))) {
      setError("Enter a valid mobile number with country code.");
      return;
    }

    setError("");
    setSubmitting(true);
    try {
      const normalizedContact =
        channel === "mobile" ? normalizeMobile(trimmed) : trimmed.toLowerCase();
      const response = await authApi.forgotPassword({
        channel,
        contact: normalizedContact,
      });
      savePendingRecovery({
        channel,
        contact: normalizedContact,
        preview_code: response.delivery?.development_preview_code,
        provider: response.delivery?.provider,
      });
      setResult(response);
    } catch (err) {
      setError(
        err instanceof AuthApiError
          ? err.message
          : "Unable to initiate password recovery right now."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      eyebrow="Credential Recovery"
      title="Forgot Password"
      description="Select your verified recovery channel to request password reset authorization for your ARGYRON workspace account."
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
      {/* Recovery Channel Selector */}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 p-1">
        <button
          type="button"
          onClick={() => {
            setChannel("email");
            setError("");
            setResult(null);
          }}
          className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium transition cursor-pointer ${
            channel === "email"
              ? "bg-[#122552] text-white shadow-[0_0_16px_rgba(94,151,255,0.22)]"
              : "text-[#8ea5ce] hover:text-white"
          }`}
        >
          <Mail className="h-3.5 w-3.5 text-[#8ec0ff]" />
          <span>Email Recovery</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setChannel("mobile");
            setError("");
            setResult(null);
          }}
          className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-medium transition cursor-pointer ${
            channel === "mobile"
              ? "bg-[#122552] text-white shadow-[0_0_16px_rgba(94,151,255,0.22)]"
              : "text-[#8ea5ce] hover:text-white"
          }`}
        >
          <Smartphone className="h-3.5 w-3.5 text-[#8ec0ff]" />
          <span>Mobile SMS OTP</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <AuthTextField
          id="recovery-contact"
          label={channel === "email" ? "Registered Work Email" : "Verified Mobile Number"}
          type={channel === "email" ? "email" : "tel"}
          value={contact}
          onChange={(val) => {
            setContact(val);
            if (error) setError("");
            if (result) setResult(null);
          }}
          icon={channel === "email" ? Mail : Smartphone}
          placeholder={
            channel === "email"
              ? "engineer@company.com"
              : "+1 415 555 0198"
          }
          error={error}
          hint={
            channel === "email"
              ? "Recovery links expire automatically after 15 minutes."
              : "One-time recovery code expires after 15 minutes."
          }
        />

        {result ? (
          <AuthNoticeBanner
            tone={result.delivery?.dispatched === false ? "info" : "success"}
            title="Recovery Request Processed"
            message={
              result.delivery?.development_mode &&
              result.delivery.development_preview_code
                ? `${result.message} Development token/OTP: ${result.delivery.development_preview_code}`
                : result.message
            }
          >
            <div className="mt-2 flex flex-wrap gap-3 pt-1">
              <Link
                href="/reset-password"
                className="text-[11px] font-medium text-[#9ec5ff] hover:text-white underline-offset-2 hover:underline"
              >
                Continue to Reset Password →
              </Link>
            </div>
          </AuthNoticeBanner>
        ) : null}

        <Button
          type="submit"
          variant="default"
          size="lg"
          disabled={submitting}
          className="h-11 w-full rounded-xl text-sm font-semibold"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Preparing Recovery Token...</span>
            </>
          ) : (
            <>
              <KeyRound className="h-4 w-4" />
              <span>Send Recovery Instructions</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </form>
    </AuthCard>
  );
}
