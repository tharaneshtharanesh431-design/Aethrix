"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Loader2,
  Mail,
  ShieldCheck,
  Smartphone,
  User,
} from "lucide-react";
import {
  AuthNoticeBanner,
  AuthPasswordField,
  AuthTextField,
  PasswordStrengthMeter,
} from "@/components/argyron/auth/auth-fields";
import { AuthCard } from "@/components/argyron/auth/auth-shell";
import {
  ProviderAuthGrid,
  type AuthProviderId,
} from "@/components/argyron/auth/provider-logos";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  AuthApiError,
  authApi,
  hasClientSessionHint,
  savePendingVerification,
} from "@/lib/auth-api";
import {
  extractFieldErrors,
  normalizeMobile,
  signupSchema,
} from "@/lib/auth-validation";

const SIGNUP_PROVIDERS = [
  { id: "google" as const, label: "Sign up with Google" },
  { id: "github" as const, label: "Sign up with GitHub" },
  { id: "microsoft" as const, label: "Sign up with Microsoft" },
];

function GroupHeading({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 pt-1">
      <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8db2ee]">
        {label}
      </span>
      <span className="h-px flex-1 bg-[#84b3ff]/14" aria-hidden="true" />
    </div>
  );
}

export default function SignUpPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [username, setUsername] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [mobile, setMobile] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [acceptTerms, setAcceptTerms] = React.useState(false);

  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [loadingProvider, setLoadingProvider] =
    React.useState<AuthProviderId | null>(null);
  const [legalModal, setLegalModal] = React.useState<
    "terms" | "privacy" | null
  >(null);
  const [notice, setNotice] = React.useState<{
    tone: "info" | "success" | "warning" | "error";
    title: string;
    message: string;
  } | null>(null);

  const clearError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

  React.useEffect(() => {
    if (!hasClientSessionHint()) {
      return;
    }
    let active = true;
    authApi
      .me()
      .then((me) => {
        if (!active) return;
        queryClient.setQueryData(["auth", "me"], me);
        router.replace("/dashboard");
      })
      .catch(() => {
        // Unauthenticated visitors remain on Sign Up
      });
    return () => {
      active = false;
    };
  }, [queryClient, router]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setNotice(null);

    const parsed = signupSchema.safeParse({
      username,
      email,
      mobile,
      password,
      confirmPassword,
      acceptTerms,
    });

    if (!parsed.success) {
      setErrors(extractFieldErrors(parsed.error));
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const result = await authApi.register({
        username: parsed.data.username,
        email: parsed.data.email,
        mobile_number: normalizeMobile(parsed.data.mobile),
        password: parsed.data.password,
        confirm_password: parsed.data.confirmPassword,
        accept_terms: parsed.data.acceptTerms,
        accept_privacy: parsed.data.acceptTerms,
      });

      savePendingVerification({
        username: result.user.username,
        email: result.user.email,
        mobile_number: result.user.mobile_number,
        masked_email: result.masked_email,
        masked_mobile: result.masked_mobile,
        verification_ticket: result.verification_ticket,
        email_verified: result.user.email_verified,
        mobile_verified: result.user.mobile_verified,
        email_preview_code: result.email_delivery.development_preview_code,
        mobile_preview_code: result.mobile_delivery.development_preview_code,
        email_provider: result.email_delivery.provider,
        sms_provider: result.mobile_delivery.provider,
      });

      setNotice({
        tone: "success",
        title: "Account Created — Verification Required",
        message: result.message,
      });
      router.push(
        `/verify-email?ticket=${encodeURIComponent(result.verification_ticket)}`
      );
    } catch (err) {
      if (err instanceof AuthApiError) {
        const mappedField =
          err.field === "mobile_number"
            ? "mobile"
            : err.field === "confirm_password"
              ? "confirmPassword"
              : err.field === "accept_terms" || err.field === "accept_privacy"
                ? "acceptTerms"
                : err.field;
        if (mappedField) {
          setErrors({ [mappedField]: err.message });
        }
        setNotice({
          tone: "error",
          title: "Registration Could Not Be Completed",
          message: err.message,
        });
      } else {
        setNotice({
          tone: "error",
          title: "Registration Service Unavailable",
          message: "Unable to create account right now. Please try again.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleProviderSignUp = async (provider: AuthProviderId) => {
    setLoadingProvider(provider);
    try {
      const response = await authApi.startOAuthAuthorize(provider);
      if (response.configured && response.authorization_url) {
        window.location.assign(response.authorization_url);
        return;
      }
      setNotice({
        tone: "warning",
        title: `${provider.charAt(0).toUpperCase() + provider.slice(1)} OAuth Not Configured`,
        message: response.message,
      });
    } catch (err) {
      setNotice({
        tone: "warning",
        title: `${provider.charAt(0).toUpperCase() + provider.slice(1)} OAuth Not Configured`,
        message:
          err instanceof AuthApiError
            ? err.message
            : "Federated provider is not configured in this environment.",
      });
    } finally {
      setLoadingProvider(null);
    }
  };

  return (
    <>
      <AuthCard
        eyebrow="Workspace Onboarding"
        title="Create Your ARGYRON Account"
        description="Provision your enterprise cloud intelligence identity across telemetry, security, and verification channels."
        footer={
          <span>
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-medium text-[#9ec5ff] transition hover:text-white underline-offset-4 hover:underline"
            >
              Sign In
            </Link>
          </span>
        }
      >
        {/* Group 1 — Social Registration */}
        <section aria-label="Social Registration" className="space-y-3">
          <GroupHeading label="01 · Social Registration" />
          <ProviderAuthGrid
            providers={SIGNUP_PROVIDERS}
            loadingProvider={loadingProvider}
            onSelectProvider={handleProviderSignUp}
          />
        </section>

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* Group 2 — Account Information */}
          <section aria-label="Account Information" className="space-y-4">
            <GroupHeading label="02 · Account Information" />

            <AuthTextField
              id="signup-username"
              label="Username"
              value={username}
              onChange={(val) => {
                setUsername(val);
                clearError("username");
              }}
              icon={User}
              placeholder="alex.mercer"
              autoComplete="username"
              error={errors.username}
              hint="3-32 characters: letters, numbers, dots, underscores, or hyphens."
            />

            {/* Email Address */}
            <AuthTextField
              id="signup-email"
              type="email"
              label="Email Address"
              value={email}
              onChange={(val) => {
                setEmail(val);
                clearError("email");
              }}
              icon={Mail}
              placeholder="alex.mercer@enterprise.io"
              autoComplete="email"
              error={errors.email}
              hint="Verified after registration via a 6-digit challenge code or link."
              rightSlot={
                <span className="rounded-full bg-[#08122b] px-2 py-0.5 font-mono text-[10px] text-[#7e98c6]">
                  Required Step
                </span>
              }
            />

            {/* Mobile Number */}
            <AuthTextField
              id="signup-mobile"
              type="tel"
              label="Mobile Number"
              value={mobile}
              onChange={(val) => {
                setMobile(val);
                clearError("mobile");
              }}
              icon={Smartphone}
              placeholder="+1 415 555 0198"
              autoComplete="tel"
              error={errors.mobile}
              hint="Include country code (e.g. +14155550198) for SMS OTP verification."
              rightSlot={
                <span className="rounded-full bg-[#08122b] px-2 py-0.5 font-mono text-[10px] text-[#7e98c6]">
                  OTP Step
                </span>
              }
            />
          </section>

          {/* Group 3 — Security */}
          <section aria-label="Security Credentials" className="space-y-4">
            <GroupHeading label="03 · Security" />

            <div className="space-y-2">
              <AuthPasswordField
                id="signup-password"
                label="Password"
                value={password}
                onChange={(val) => {
                  setPassword(val);
                  clearError("password");
                }}
                autoComplete="new-password"
                error={errors.password}
              />
              <PasswordStrengthMeter password={password} />
            </div>

            <AuthPasswordField
              id="signup-confirm-password"
              label="Confirm Password"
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
          </section>

          {/* Group 4 — Verification & Consent */}
          <section aria-label="Verification and Consent" className="space-y-4">
            <GroupHeading label="04 · Verification & Consent" />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9cb1d4]">
              <Link
                href="/verify-email"
                className="inline-flex items-center gap-1.5 text-[#9ec5ff] transition hover:text-white underline-offset-4 hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Email Verification Page →</span>
              </Link>
              <Link
                href="/verify-mobile"
                className="inline-flex items-center gap-1.5 text-[#9ec5ff] transition hover:text-white underline-offset-4 hover:underline"
              >
                <Smartphone className="h-3.5 w-3.5" />
                <span>Mobile OTP Verification →</span>
              </Link>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-start gap-2.5 text-xs leading-relaxed text-[#a8bddf] cursor-pointer">
                <span className="relative mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                  <input
                    type="checkbox"
                    checked={acceptTerms}
                    onChange={(e) => {
                      setAcceptTerms(e.target.checked);
                      clearError("acceptTerms");
                    }}
                    aria-invalid={Boolean(errors.acceptTerms)}
                    className="peer sr-only"
                  />
                  <span className="flex h-4 w-4 items-center justify-center rounded border border-[#84b3ff]/35 bg-[#050c1f] transition peer-checked:border-[#8ec0ff] peer-checked:bg-[#2563eb] peer-focus-visible:ring-2 peer-focus-visible:ring-[#7cb3ff]/60">
                    {acceptTerms ? <Check className="h-3 w-3 text-white" /> : null}
                  </span>
                </span>
                <span>
                  I accept the{" "}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setLegalModal("terms");
                    }}
                    className="font-medium text-[#9ec5ff] underline-offset-4 hover:text-white hover:underline cursor-pointer"
                  >
                    Terms of Service
                  </button>{" "}
                  and acknowledge the{" "}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setLegalModal("privacy");
                    }}
                    className="font-medium text-[#9ec5ff] underline-offset-4 hover:text-white hover:underline cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>
              {errors.acceptTerms ? (
                <p className="text-xs text-[#fca5a5]">{errors.acceptTerms}</p>
              ) : null}
            </div>
          </section>

          {notice ? (
            <AuthNoticeBanner
              tone={notice.tone}
              title={notice.title}
              message={notice.message}
            >
              <div className="mt-2 flex flex-wrap gap-3 pt-1">
                <Link
                  href="/account-verification"
                  className="text-[11px] font-medium text-[#9ec5ff] hover:text-white underline-offset-2 hover:underline"
                >
                  Open Account Verification →
                </Link>
                <Link
                  href="/verify-email"
                  className="text-[11px] font-medium text-[#9ec5ff] hover:text-white underline-offset-2 hover:underline"
                >
                  Email Verification →
                </Link>
              </div>
            </AuthNoticeBanner>
          ) : null}

          <div className="pt-1">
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
                  <span>Validating Registration...</span>
                </>
              ) : (
                <>
                  <span>Create Account</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          </div>
        </form>
      </AuthCard>

      <ModalDialog
        open={legalModal !== null}
        onClose={() => setLegalModal(null)}
        title={
          legalModal === "privacy"
            ? "ARGYRON Privacy Policy"
            : "ARGYRON Terms of Service"
        }
        description={
          legalModal === "privacy"
            ? "Data stewardship, read-only telemetry scope, and tenant isolation principles."
            : "Operational governance, least-privilege IAM, and human-reviewed recommendations."
        }
      >
        <div className="space-y-3 text-sm leading-relaxed text-[#9cb0d1]">
          {legalModal === "privacy" ? (
            <>
              <p>
                ARGYRON enforces strict tenant isolation, read-only cloud
                telemetry ingestion, and transparent evidence attribution across
                all five operational intelligence domains.
              </p>
              <p>
                Registration records are persisted with Argon2id credential
                hashing and hashed verification challenges without querying live
                customer AWS infrastructure in Phase 1.
              </p>
            </>
          ) : (
            <>
              <p>
                ARGYRON unifies FinOps, Cloud Security, SRE &amp; Reliability,
                Infrastructure Digital Twin, and AI Operations insights for
                engineering teams.
              </p>
              <p>
                All AI-generated recommendations remain advisory and strictly
                human-reviewed before any infrastructure or policy change is
                applied.
              </p>
            </>
          )}
          <div className="flex items-center justify-between pt-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-[#7fa4df]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Sovereign Enterprise Policy
            </span>
            <Button variant="secondary" onClick={() => setLegalModal(null)}>
              Close
            </Button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
