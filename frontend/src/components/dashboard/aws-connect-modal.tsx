"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  platformApi,
  PlatformApiError,
  type AwsOnboardingChallengeResponse,
} from "@/lib/api/platform-api";
import {
  useCurrentOrganization,
  useInvalidatePlatformQueries,
} from "@/lib/api/use-platform-data";
import { useDashboardStore } from "@/stores/dashboard-store";

export function AwsConnectModal() {
  const open = useDashboardStore((s) => s.awsConnectModalOpen);
  const setOpen = useDashboardStore((s) => s.setAwsConnectModalOpen);
  useCurrentOrganization();
  const invalidateAll = useInvalidatePlatformQueries();

  const [accountId, setAccountId] = React.useState("");
  const [displayName, setDisplayName] = React.useState("Production AWS");
  const [roleArn, setRoleArn] = React.useState("");
  const [defaultRegion, setDefaultRegion] = React.useState("us-east-1");
  const [challenge, setChallenge] =
    React.useState<AwsOnboardingChallengeResponse | null>(null);
  const [loadingChallenge, setLoadingChallenge] = React.useState(false);
  const [connecting, setConnecting] = React.useState(false);
  const [copiedKey, setCopiedKey] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  const handleGenerateChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    const cleaned = accountId.trim();
    if (!/^\d{12}$/.test(cleaned)) {
      setError("Enter a valid 12-digit AWS Account ID.");
      return;
    }
    setLoadingChallenge(true);
    try {
      const ch = await platformApi.createAwsChallenge(cleaned);
      setChallenge(ch);
      if (!roleArn.trim()) {
        setRoleArn(
          `arn:aws:iam::${cleaned}:role/${ch.suggested_role_name || "ArgyronReadOnlyIntelligenceRole"}`
        );
      }
    } catch (err) {
      setError(
        err instanceof PlatformApiError
          ? err.message
          : "Could not issue AWS STS onboarding challenge."
      );
    } finally {
      setLoadingChallenge(false);
    }
  };

  const handleVerifyAndConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setError(null);
    setConnecting(true);
    try {
      const conn = await platformApi.createAwsConnection({
        display_name: displayName.trim() || "AWS Account",
        aws_account_id: accountId.trim(),
        role_arn: roleArn.trim(),
        external_id: challenge.external_id,
        default_region: defaultRegion,
        regions_enabled: [defaultRegion],
      });
      await Promise.allSettled([
        platformApi.syncInventory(conn.id),
        platformApi.syncFinOps(conn.id),
        platformApi.syncSecurity(conn.id),
        platformApi.syncSre(conn.id),
      ]);
      await invalidateAll();
      setSuccessMsg(
        `Verified STS AssumeRole for AWS ${conn.aws_account_id} (${conn.display_name}) and queued initial discovery.`
      );
      setChallenge(null);
    } catch (err) {
      setError(
        err instanceof PlatformApiError
          ? err.message
          : "STS AssumeRole verification failed."
      );
    } finally {
      setConnecting(false);
    }
  };

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => setOpen(false)}
      title="Connect AWS Account (STS AssumeRole)"
      description="Zero static access keys. Cross-account read-only delegation using time-limited External ID challenge."
      className="max-w-2xl"
    >
      <div className="space-y-4 text-sm text-[#a6bad9]">
        {successMsg ? (
          <div className="rounded-xl border border-[#34d399]/35 bg-[#05231b]/80 p-4 text-xs text-[#6ee7b7]">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-[#fb7185]/35 bg-[#2a0a14]/80 p-3.5 text-xs text-[#fda4af]">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          </div>
        ) : null}

        {!challenge ? (
          <form onSubmit={handleGenerateChallenge} className="space-y-3">
            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 p-4 space-y-3">
              <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#00D9FF]">
                <KeyRound className="h-3.5 w-3.5" />
                <span>Step 1 · Generate STS External ID Challenge</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[#9cb1d4]">
                    AWS Account ID (12 digits)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={12}
                    placeholder="123456789012"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-xs text-white focus:border-[#00D9FF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[#9cb1d4]">
                    Primary AWS Region
                  </label>
                  <select
                    value={defaultRegion}
                    onChange={(e) => setDefaultRegion(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-xs text-white focus:border-[#00D9FF] focus:outline-none"
                  >
                    <option value="us-east-1">us-east-1</option>
                    <option value="us-west-2">us-west-2</option>
                    <option value="eu-west-1">eu-west-1</option>
                    <option value="ap-south-1">ap-south-1</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="flex items-center gap-1.5 text-[11px] text-[#7e98c4]">
                  <Lock className="h-3.5 w-3.5 text-[#00D9FF]" />
                  <span>Permanent IAM keys are never accepted or persisted.</span>
                </span>
                <Button
                  type="submit"
                  size="sm"
                  disabled={loadingChallenge}
                  className="rounded-xl text-xs font-semibold"
                >
                  {loadingChallenge ? "Issuing Challenge..." : "Generate External ID"}
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleVerifyAndConnect} className="space-y-3">
            <div className="rounded-xl border border-[#00D9FF]/28 bg-[#050b1d]/90 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#00D9FF]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Step 2 · Create Read-Only IAM Role &amp; Verify STS</span>
                </div>
                <button
                  type="button"
                  onClick={() => setChallenge(null)}
                  className="text-[11px] text-[#8db2ee] hover:text-white cursor-pointer"
                >
                  Reset
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#84b3ff]/16 bg-[#07112b] px-3 py-2">
                <div className="truncate">
                  <span className="text-[#7e98c4]">External ID: </span>
                  <span className="font-mono text-[#6ee7b7]">
                    {challenge.external_id}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => copyText("ext", challenge.external_id)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#9ec5ff] hover:text-white cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copiedKey === "ext" ? "Copied" : "Copy"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      "trust",
                      JSON.stringify(challenge.trust_policy, null, 2)
                    )
                  }
                  className="flex items-center justify-between rounded-lg border border-[#84b3ff]/16 bg-[#07112b] px-3 py-2 text-left text-[11px] text-[#b5c9ea] hover:border-[#00D9FF]/40 cursor-pointer"
                >
                  <span>Copy IAM Trust Policy JSON</span>
                  <span className="font-mono text-[#00D9FF]">
                    {copiedKey === "trust" ? "Copied" : "JSON"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      "perm",
                      JSON.stringify(
                        challenge.permissions_policy,
                        null,
                        2
                      )
                    )
                  }
                  className="flex items-center justify-between rounded-lg border border-[#84b3ff]/16 bg-[#07112b] px-3 py-2 text-left text-[11px] text-[#b5c9ea] hover:border-[#00D9FF]/40 cursor-pointer"
                >
                  <span>Copy Read-Only Policy JSON</span>
                  <span className="font-mono text-[#00D9FF]">
                    {copiedKey === "perm" ? "Copied" : "JSON"}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
                <div>
                  <label className="mb-1 block text-[#9cb1d4]">
                    Connection Label
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 text-xs text-white focus:border-[#00D9FF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[#9cb1d4]">
                    IAM Role ARN
                  </label>
                  <input
                    type="text"
                    required
                    value={roleArn}
                    onChange={(e) => setRoleArn(e.target.value)}
                    placeholder="arn:aws:iam::123456789012:role/ArgyronReadOnlyIntelligenceRole"
                    className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-xs text-white focus:border-[#00D9FF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <Button
                  type="submit"
                  size="sm"
                  disabled={connecting}
                  className="rounded-xl text-xs font-semibold"
                >
                  {connecting
                    ? "Verifying STS AssumeRole..."
                    : "Verify & Connect AWS"}
                </Button>
              </div>
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[#84b3ff]/12">
          <Link
            href="/dashboard/integrations"
            onClick={() => setOpen(false)}
            className="inline-flex items-center gap-1.5 text-xs text-[#9ec5ff] hover:text-white"
          >
            <span>Manage All Connections in Integrations Hub</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Button variant="secondary" size="sm" onClick={() => setOpen(false)}>
            Close
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
