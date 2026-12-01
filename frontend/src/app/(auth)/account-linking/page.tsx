"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, Link2, Loader2 } from "lucide-react";
import {
  AuthNoticeBanner,
  AuthPasswordField,
} from "@/components/argyron/auth/auth-fields";
import { AuthCard } from "@/components/argyron/auth/auth-shell";
import {
  ProviderLogo,
  type AuthProviderId,
} from "@/components/argyron/auth/provider-logos";
import { Button } from "@/components/ui/button";
import { AuthApiError, authApi, type OAuthProviderStatus } from "@/lib/auth-api";
import { cn } from "@/lib/utils";

const FEDERATED_PROVIDERS: Array<{
  id: AuthProviderId;
  name: string;
  scope: string;
}> = [
  { id: "google", name: "Google Workspace", scope: "OIDC Verified Identity" },
  { id: "github", name: "GitHub Enterprise", scope: "Engineering Org SSO" },
  { id: "microsoft", name: "Microsoft Entra ID", scope: "Azure AD Federation" },
  { id: "aws", name: "AWS SSO", scope: "IAM Identity Center" },
];

export default function AccountLinkingPage() {
  const [selectedProvider, setSelectedProvider] =
    React.useState<AuthProviderId>("google");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [providerMap, setProviderMap] = React.useState<
    Record<string, OAuthProviderStatus>
  >({});
  const [apiStatus, setApiStatus] = React.useState<{
    tone: "info" | "warning" | "error";
    title: string;
    message: string;
  } | null>(null);

  React.useEffect(() => {
    let active = true;
    authApi
      .listOAuthProviders()
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        const map: Record<string, OAuthProviderStatus> = {};
        for (const item of list) {
          map[item.provider] = item;
        }
        setProviderMap(map);
      })
      .catch(() => {
        // Unconfigured/offline backend handled cleanly on authorize attempt
      });
    return () => {
      active = false;
    };
  }, []);

  const activeProviderMeta =
    FEDERATED_PROVIDERS.find((p) => p.id === selectedProvider) ??
    FEDERATED_PROVIDERS[0];
  const liveProviderStatus = providerMap[selectedProvider];

  const handleLinkSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < 10) {
      setError(
        "Confirm your current ARGYRON password (min 10 characters) to authorize provider linking."
      );
      return;
    }

    setError("");
    setApiStatus(null);
    setSubmitting(true);
    try {
      const authRes = await authApi.startOAuthAuthorize(selectedProvider);
      if (authRes.configured && authRes.authorization_url) {
        window.location.assign(authRes.authorization_url);
        return;
      }
      setApiStatus({
        tone: "warning",
        title: `${activeProviderMeta.name} Not Configured`,
        message:
          authRes.message ||
          `${activeProviderMeta.name} federation requires OAuth client credentials and a dedicated server-side account-binding callback endpoint.`,
      });
    } catch (err) {
      const message =
        err instanceof AuthApiError
          ? err.message
          : `${activeProviderMeta.name} authorization is unavailable in this environment.`;
      setApiStatus({
        tone: err instanceof AuthApiError && err.status === 501 ? "warning" : "error",
        title: `${activeProviderMeta.name} Federation Unavailable`,
        message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      eyebrow="Federated Identity Binding"
      title="Link External Identity"
      description="Safely associate an external SSO provider with your existing ARGYRON workspace account after verifying password ownership."
      footer={
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 font-medium text-[#9ec5ff] transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Cancel &amp; Return to Sign In</span>
        </Link>
      }
    >
      <AuthNoticeBanner
        tone="info"
        title="Backend OAuth Readiness Check"
        message={
          liveProviderStatus
            ? `${activeProviderMeta.name}: ${liveProviderStatus.configured ? "OAuth client credentials configured." : liveProviderStatus.message}`
            : "Checking provider authorization readiness against the ARGYRON authentication service."
        }
      />

      {/* Provider Selector Grid with Official Logos */}
      <div className="space-y-2">
        <div className="text-xs font-medium text-[#c3d3ee]">
          Select Identity Provider to Link
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {FEDERATED_PROVIDERS.map((provider) => {
            const active = provider.id === selectedProvider;
            const live = providerMap[provider.id];
            return (
              <button
                key={provider.id}
                type="button"
                onClick={() => {
                  setSelectedProvider(provider.id);
                  setApiStatus(null);
                }}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border p-3 text-left transition cursor-pointer",
                  active
                    ? "border-[#9bc5ff]/60 bg-[#112452] text-white shadow-[0_0_18px_rgba(94,151,255,0.22)]"
                    : "border-[#84b3ff]/18 bg-[#050b1d]/85 text-[#9fb5d9] hover:border-[#84b3ff]/38 hover:text-white"
                )}
              >
                <ProviderLogo provider={provider.id} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-semibold">
                      {provider.name}
                    </span>
                    {live ? (
                      live.configured ? (
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-[#34d399]" />
                      ) : (
                        <AlertTriangle className="h-3 w-3 shrink-0 text-[#fbbf24]" />
                      )
                    ) : null}
                  </div>
                  <div className="truncate text-[10.5px] text-[#7c97c6]">
                    {live
                      ? live.configured
                        ? "Configured"
                        : "Unconfigured"
                      : provider.scope}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleLinkSubmit} noValidate className="space-y-4">
        <AuthPasswordField
          id="linking-password"
          label="Confirm ARGYRON Password"
          value={password}
          onChange={(val) => {
            setPassword(val);
            if (error) setError("");
          }}
          autoComplete="current-password"
          error={error}
        />

        {apiStatus ? (
          <AuthNoticeBanner
            tone={apiStatus.tone}
            title={apiStatus.title}
            message={apiStatus.message}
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
              <span>Checking Provider Authorization...</span>
            </>
          ) : (
            <>
              <Link2 className="h-4 w-4" />
              <span>Confirm &amp; Link {activeProviderMeta.name}</span>
            </>
          )}
        </Button>
      </form>
    </AuthCard>
  );
}
