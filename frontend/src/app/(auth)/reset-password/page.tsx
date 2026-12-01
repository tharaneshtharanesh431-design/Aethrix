"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound, Loader2 } from "lucide-react";
import {
  AuthNoticeBanner,
  AuthPasswordField,
  AuthTextField,
  PasswordStrengthMeter,
} from "@/components/argyron/auth/auth-fields";
import { AuthCard } from "@/components/argyron/auth/auth-shell";
import { Button } from "@/components/ui/button";
import {
  AuthApiError,
  authApi,
  clearPendingRecovery,
  loadPendingRecovery,
} from "@/lib/auth-api";
import { extractFieldErrors, resetPasswordSchema } from "@/lib/auth-validation";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlToken = searchParams.get("token")?.trim() || "";

  const [code, setCode] = React.useState(urlToken);
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [devHint, setDevHint] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const recovery = loadPendingRecovery();
      if (!urlToken && recovery?.preview_code) {
        setCode(recovery.preview_code);
        setDevHint(recovery.preview_code);
      }
    });
    return () => {
      active = false;
    };
  }, [urlToken]);

  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

  const clearError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const parsed = resetPasswordSchema.safeParse({
      code,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      setErrors(extractFieldErrors(parsed.error));
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const response = await authApi.resetPassword({
        token_or_code: parsed.data.code,
        password: parsed.data.password,
        confirm_password: parsed.data.confirmPassword,
      });
      clearPendingRecovery();
      router.push(`/reset-password-success?revoked=${response.sessions_revoked}`);
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.field === "password") {
          setErrors({ password: err.message });
        }
        setFormError(err.message);
      } else {
        setFormError("Unable to rotate password right now. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      eyebrow="Credential Rotation"
      title="Reset Password"
      description="Establish a strong new enterprise password and revoke active workspace sessions immediately."
      footer={
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/forgot-password"
            className="text-[#9ec5ff] transition hover:text-white"
          >
            Request New Code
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
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <AuthTextField
          id="reset-code"
          label="Verification Token or Recovery Code"
          value={code}
          onChange={(val) => {
            setCode(val);
            clearError("code");
          }}
          icon={KeyRound}
          placeholder="Paste recovery token or 6-digit OTP"
          error={errors.code}
          hint="Single-use recovery token or 6-digit SMS code issued for your account."
        />

        <AuthPasswordField
          id="reset-new-password"
          label="New Password"
          value={password}
          onChange={(val) => {
            setPassword(val);
            clearError("password");
          }}
          autoComplete="new-password"
          error={errors.password}
        />

        <PasswordStrengthMeter password={password} />

        <AuthPasswordField
          id="reset-confirm-password"
          label="Confirm New Password"
          value={confirmPassword}
          onChange={(val) => {
            setConfirmPassword(val);
            clearError("confirmPassword");
          }}
          autoComplete="new-password"
          error={
            errors.confirmPassword ||
            (confirmPassword.length > 0 && password !== confirmPassword
              ? "Passwords do not match."
              : undefined)
          }
          rightLabelSlot={
            passwordsMatch ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6ee7b7]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Passwords match</span>
              </span>
            ) : null
          }
        />

        {devHint ? (
          <AuthNoticeBanner
            tone="info"
            title="Local Development Recovery Token Pre-filled"
            message={`Development mode issued token/code: ${devHint}`}
          />
        ) : null}

        {formError ? (
          <AuthNoticeBanner
            tone="error"
            title="Password Reset Rejected"
            message={formError}
          />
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
              <span>Rotating Credentials...</span>
            </>
          ) : (
            <>
              <span>Update Password</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </form>
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <React.Suspense
      fallback={
        <AuthCard
          eyebrow="Credential Rotation"
          title="Reset Password"
          description="Loading password rotation form..."
        >
          <div className="h-48 animate-pulse rounded-xl bg-[#07112b]/60" />
        </AuthCard>
      }
    >
      <ResetPasswordContent />
    </React.Suspense>
  );
}
