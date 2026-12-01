"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  Loader2,
  Mail,
  Smartphone,
} from "lucide-react";
import {
  AuthNoticeBanner,
  AuthPasswordField,
  AuthTextField,
} from "@/components/argyron/auth/auth-fields";
import { AuthCard } from "@/components/argyron/auth/auth-shell";
import {
  ProviderAuthGrid,
  type AuthProviderId,
} from "@/components/argyron/auth/provider-logos";
import { Button } from "@/components/ui/button";
import {
  AuthApiError,
  authApi,
  hasClientSessionHint,
  isUnauthenticatedSessionError,
  savePendingVerification,
} from "@/lib/auth-api";
import {
  detectIdentifierKind,
  extractFieldErrors,
  loginSchema,
} from "@/lib/auth-validation";

const LOGIN_PROVIDERS = [
  { id: "google" as const, label: "Continue with Google" },
  { id: "github" as const, label: "Continue with GitHub" },
  { id: "microsoft" as const, label: "Continue with Microsoft" },
  { id: "aws" as const, label: "Continue with AWS SSO" },
];

function resolveSafeNextPath(raw: string | null): string {
  if (!raw) return "/dashboard";
  if (
    raw === "/dashboard" ||
    raw.startsWith("/dashboard/") ||
    raw.startsWith("/dashboard?")
  ) {
    return raw;
  }
  return "/dashboard";
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const nextPath = resolveSafeNextPath(searchParams.get("next"));
  const [identifier, setIdentifier] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [rememberMe, setRememberMe] = React.useState(true);
  const [awsOrgSlug, setAwsOrgSlug] = React.useState("");
  const [showAwsPanel, setShowAwsPanel] = React.useState(false);

  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const submittingRef = React.useRef(false);

  const [loadingProvider, setLoadingProvider] =
    React.useState<AuthProviderId | null>(null);
  const [statusNotice, setStatusNotice] = React.useState<{
    tone: "info" | "success" | "warning" | "error";
    title: string;
    message: string;
    verificationTicket?: string;
    nextStep?: string;
  } | null>(null);

  const idKind = React.useMemo(
    () => detectIdentifierKind(identifier),
    [identifier]
  );

  React.useEffect(() => {
    if (!hasClientSessionHint() || submittingRef.current) {
      return;
    }
    let active = true;
    authApi
      .me()
      .then((me) => {
        if (!active || submittingRef.current) return;
        queryClient.setQueryData(["auth", "me"], me);
        router.replace(nextPath);
      })
      .catch(() => {
        // Expired or invalid server session falls back to Sign In form
      });
    return () => {
      active = false;
    };
  }, [nextPath, queryClient, router]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatusNotice(null);

    const parsed = loginSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      setErrors(extractFieldErrors(parsed.error));
      return;
    }

    setErrors({});
    submittingRef.current = true;
    setSubmitting(true);
    let credentialsAccepted = false;
    try {
      await queryClient.cancelQueries({ queryKey: ["auth", "me"] });
      const result = await authApi.login({
        identifier: identifier.trim(),
        password,
        remember_me: rememberMe,
      });
      credentialsAccepted = true;
      const verifiedSession = await authApi.me();
      queryClient.setQueryData(["auth", "me"], verifiedSession);
      setPassword("");
      setStatusNotice({
        tone: "success",
        title: "Authentication Complete",
        message: `Signed in cleanly as @${result.user.username}. Redirecting to your ARGYRON workspace...`,
      });
      router.replace(nextPath);
    } catch (err) {
      if (credentialsAccepted) {
        queryClient.removeQueries({ queryKey: ["auth", "me"] });
        if (isUnauthenticatedSessionError(err)) {
          setStatusNotice({
            tone: "error",
            title: "Session Cookie Verification Failed",
            message:
              "Sign-in succeeded, but browser session cookies were not accepted or forwarded on /api/v1/auth/me. Ensure cookies are enabled for this origin and only ARGYRON is serving localhost:3000.",
          });
          return;
        }
        const detail =
          err instanceof AuthApiError
            ? err.message
            : "Unable to verify authenticated session after sign-in.";
        setStatusNotice({
          tone: "error",
          title: "Workspace Session Verification Failed",
          message: detail,
        });
        return;
      }
      if (err instanceof AuthApiError) {
        if (err.code === "VERIFICATION_REQUIRED") {
          const ticket =
            typeof err.extra.verification_ticket === "string"
              ? err.extra.verification_ticket
              : undefined;
          const nextStep =
            typeof err.extra.next_step === "string"
              ? err.extra.next_step
              : "verify_email";
          const maskedEmail =
            typeof err.extra.masked_email === "string"
              ? err.extra.masked_email
              : undefined;
          const maskedMobile =
            typeof err.extra.masked_mobile === "string"
              ? err.extra.masked_mobile
              : undefined;
          const emailVerified = Boolean(err.extra.email_verified);
          const mobileVerified = Boolean(err.extra.mobile_verified);

          savePendingVerification({
            verification_ticket: ticket,
            masked_email: maskedEmail,
            masked_mobile: maskedMobile,
            email_verified: emailVerified,
            mobile_verified: mobileVerified,
            ...(idKind === "email" ? { email: identifier.trim() } : {}),
            ...(idKind === "mobile" ? { mobile_number: identifier.trim() } : {}),
          });

          const targetRoute =
            nextStep === "verify_mobile" ? "/verify-mobile" : "/verify-email";
          const targetUrl = ticket
            ? `${targetRoute}?ticket=${encodeURIComponent(ticket)}`
            : targetRoute;

          setStatusNotice({
            tone: "warning",
            title: "Verification Required Before Sign In",
            message: err.message,
            verificationTicket: ticket,
            nextStep,
          });
          router.push(targetUrl);
          return;
        }

        if (err.code === "ACCOUNT_LOCKED") {
          setStatusNotice({
            tone: "error",
            title: "Account Temporarily Locked",
            message: err.message,
          });
          return;
        }

        setStatusNotice({
          tone: "error",
          title:
            err.code === "ACCOUNT_SUSPENDED"
              ? "Account Suspended"
              : "Sign In Failed",
          message: err.message,
        });
        return;
      }

      setStatusNotice({
        tone: "error",
        title: "Authentication Service Unavailable",
        message: "Unable to complete sign-in right now. Please try again.",
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleProviderClick = async (provider: AuthProviderId) => {
    setErrors({});
    if (provider === "aws") {
      setShowAwsPanel((prev) => !prev);
    } else {
      setShowAwsPanel(false);
    }

    setLoadingProvider(provider);
    try {
      const response = await authApi.startOAuthAuthorize(provider);
      if (response.configured && response.authorization_url) {
        window.location.assign(response.authorization_url);
        return;
      }
      setStatusNotice({
        tone: "warning",
        title: `${provider.toUpperCase()} SSO Not Configured`,
        message: response.message,
      });
    } catch (err) {
      const message =
        err instanceof AuthApiError
          ? err.message
          : "Federated provider is not configured in this environment.";
      setStatusNotice({
        tone: "warning",
        title: `${provider === "aws" ? "AWS IAM Identity Center" : `${provider.charAt(0).toUpperCase() + provider.slice(1)} OAuth`} Not Configured`,
        message,
      });
    } finally {
      setLoadingProvider(null);
    }
  };

  return (
    <AuthCard
      eyebrow="Workspace Access"
      title="Sign In to ARGYRON"
      description="Access your unified FinOps, Cloud Security, SRE, Digital Twin, and AI Operations workspace."
      footer={
        <span>
          New to ARGYRON?{" "}
          <Link
            href="/signup"
            className="font-medium text-[#9ec5ff] transition hover:text-white underline-offset-4 hover:underline"
          >
            Create Account
          </Link>
        </span>
      }
    >
      {/* Federated Enterprise SSO Providers */}
      <div className="space-y-3">
        <ProviderAuthGrid
          providers={LOGIN_PROVIDERS}
          loadingProvider={loadingProvider}
          onSelectProvider={handleProviderClick}
        />

        {showAwsPanel ? (
          <div className="rounded-xl border border-[#84b3ff]/20 bg-[#050b1d]/90 p-3.5 space-y-2.5">
            <AuthTextField
              id="aws-sso-portal"
              label="AWS SSO Organization Portal"
              value={awsOrgSlug}
              onChange={setAwsOrgSlug}
              placeholder="your-org.awsapps.com/start"
              hint="AWS IAM Identity Center start URL configured via AWS_SSO_START_URL."
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowAwsPanel(false)}
              >
                Dismiss
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => handleProviderClick("aws")}
              >
                Check AWS SSO Status
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Balanced Divider Between Social SSO and Credentials */}
      <div className="relative flex items-center py-1">
        <div className="h-px flex-1 bg-[#84b3ff]/16" />
        <span className="px-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#758db8]">
          Or sign in with credentials
        </span>
        <div className="h-px flex-1 bg-[#84b3ff]/16" />
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <AuthTextField
          id="login-identifier"
          label="Email Address or Mobile Number"
          value={identifier}
          onChange={(val) => {
            setIdentifier(val);
            if (errors.identifier) {
              setErrors((prev) => {
                const next = { ...prev };
                delete next.identifier;
                return next;
              });
            }
          }}
          icon={idKind === "mobile" ? Smartphone : Mail}
          placeholder="engineer@company.com or +1 415 555 0198"
          autoComplete="username"
          error={errors.identifier}
          rightSlot={
            idKind !== "unknown" ? (
              <span className="rounded border border-[#84b3ff]/20 bg-[#091534] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#9ec4ff]">
                {idKind === "mobile" ? "Mobile" : "Email"}
              </span>
            ) : null
          }
        />

        <AuthPasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={(val) => {
            setPassword(val);
            if (errors.password) {
              setErrors((prev) => {
                const next = { ...prev };
                delete next.password;
                return next;
              });
            }
          }}
          autoComplete="current-password"
          error={errors.password}
        />

        {/* Aligned Remember Me & Forgot Password Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
          <label className="inline-flex items-center gap-2.5 text-xs text-[#b5c7e4] cursor-pointer select-none">
            <span className="relative flex h-4 w-4 items-center justify-center">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="peer sr-only"
              />
              <span className="flex h-4 w-4 items-center justify-center rounded border border-[#84b3ff]/35 bg-[#050c1f] transition peer-checked:border-[#8ec0ff] peer-checked:bg-[#2563eb] peer-focus-visible:ring-2 peer-focus-visible:ring-[#7cb3ff]/60">
                {rememberMe ? <Check className="h-3 w-3 text-white" /> : null}
              </span>
            </span>
            <span>Remember me for 30 days</span>
          </label>

          <Link
            href="/forgot-password"
            className="text-xs font-medium text-[#93b9f5] transition hover:text-white underline-offset-4 hover:underline"
          >
            Forgot Password?
          </Link>
        </div>

        {statusNotice ? (
          <AuthNoticeBanner
            tone={statusNotice.tone}
            title={statusNotice.title}
            message={statusNotice.message}
          >
            {statusNotice.verificationTicket ? (
              <div className="mt-2 flex flex-wrap gap-3 pt-1">
                <Link
                  href={`/verify-email?ticket=${encodeURIComponent(statusNotice.verificationTicket)}`}
                  className="text-[11px] font-medium text-[#9ec5ff] hover:text-white underline-offset-2 hover:underline"
                >
                  Verify Email →
                </Link>
                <Link
                  href={`/verify-mobile?ticket=${encodeURIComponent(statusNotice.verificationTicket)}`}
                  className="text-[11px] font-medium text-[#9ec5ff] hover:text-white underline-offset-2 hover:underline"
                >
                  Verify Mobile OTP →
                </Link>
              </div>
            ) : null}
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
                <span>Verifying Credentials...</span>
              </>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </div>
      </form>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <AuthCard
          eyebrow="Workspace Access"
          title="Sign In to ARGYRON"
          description="Loading workspace authentication interface..."
        >
          <div className="h-48 animate-pulse rounded-xl bg-[#07112b]/60" />
        </AuthCard>
      }
    >
      <LoginContent />
    </React.Suspense>
  );
}
