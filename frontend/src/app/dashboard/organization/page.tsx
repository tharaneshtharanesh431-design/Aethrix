"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, Check, Layers, Plus, Settings2, ShieldCheck } from "lucide-react";
import {
  AwsDisconnectedBanner,
  DashboardPanel,
  ModulePageHeader,
} from "@/components/dashboard/dashboard-primitives";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { platformApi, PlatformApiError } from "@/lib/api/platform-api";
import {
  useAwsConnectionState,
  useCurrentOrganization,
  useInvalidatePlatformQueries,
  useOrganizations,
} from "@/lib/api/use-platform-data";
import { useAuthenticatedSession } from "@/lib/auth/session-context";
import { useDashboardStore } from "@/stores/dashboard-store";

export default function OrganizationPage() {
  const { sessionData } = useAuthenticatedSession();
  const orgQuery = useCurrentOrganization();
  const orgsQuery = useOrganizations();
  const { awsConnected, connectedAccounts } = useAwsConnectionState();
  const invalidateAll = useInvalidatePlatformQueries();
  const setActiveOrganizationId = useDashboardStore((s) => s.setActiveOrganizationId);
  const qc = useQueryClient();
  const { toast } = useToast();

  const cur = orgQuery.data;
  const orgId = cur?.organization.id;
  const myRole = cur?.role ?? "VIEWER";
  const canAdmin = myRole === "OWNER" || myRole === "ADMIN";
  const canEngineer = canAdmin || myRole === "ENGINEER";

  const [wsName, setWsName] = React.useState("");
  const [wsEnv, setWsEnv] = React.useState("production");
  const [newOrgName, setNewOrgName] = React.useState("");
  const [govDraft, setGovDraft] = React.useState<{
    orgId: string | null;
    renameOrgName?: string;
    defaultRegion?: string;
    requireMfa?: boolean;
    budgetUsd?: string;
    retentionDays?: string;
    allowedCidrs?: string;
  } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const scopedDraft = govDraft?.orgId === (orgId ?? null) ? govDraft : null;
  const renameOrgName = scopedDraft?.renameOrgName ?? cur?.organization.name ?? "";
  const defaultRegion =
    scopedDraft?.defaultRegion ?? cur?.settings?.default_aws_region ?? "us-east-1";
  const requireMfa =
    scopedDraft?.requireMfa ?? Boolean(cur?.settings?.require_mfa_for_admins);
  const budgetUsd =
    scopedDraft?.budgetUsd ??
    (cur?.settings?.cost_budget_monthly_usd != null
      ? String(cur.settings.cost_budget_monthly_usd)
      : "");
  const retentionDays =
    scopedDraft?.retentionDays ?? String(cur?.settings?.retention_days ?? 90);
  const allowedCidrs =
    scopedDraft?.allowedCidrs ?? (cur?.settings?.allowed_ip_cidrs ?? []).join(", ");

  const updateGovDraft = (
    patch: Partial<{
      renameOrgName: string;
      defaultRegion: string;
      requireMfa: boolean;
      budgetUsd: string;
      retentionDays: string;
      allowedCidrs: string;
    }>
  ) =>
    setGovDraft((prev) => ({
      ...(prev?.orgId === (orgId ?? null) ? prev : { orgId: orgId ?? null }),
      ...patch,
    }));

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !wsName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      await platformApi.createWorkspace(orgId, {
        name: wsName.trim(),
        environment: wsEnv,
      });
      setWsName("");
      await qc.invalidateQueries({ queryKey: ["argyron", "organization"] });
      await qc.invalidateQueries({ queryKey: ["argyron", "organizations"] });
      const msg = "Workspace created under tenant organization boundary.";
      setFeedback(msg);
      toast({ tone: "success", title: "Workspace created", description: msg });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Unable to create workspace.";
      setFeedback(msg);
      toast({ tone: "error", title: "Workspace creation failed", description: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const created = await platformApi.createOrganization({
        name: newOrgName.trim(),
        default_aws_region: defaultRegion,
      });
      setNewOrgName("");
      setActiveOrganizationId(created.organization.id);
      await invalidateAll();
      toast({
        tone: "success",
        title: "Organization created",
        description: `Switched active RLS context to ${created.organization.name}.`,
      });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Unable to create organization.";
      setFeedback(msg);
      toast({ tone: "error", title: "Creation failed", description: msg });
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchOrg = async (targetId: string) => {
    setBusy(true);
    try {
      const res = await platformApi.switchOrganization(targetId);
      setActiveOrganizationId(res.active_organization_id);
      await invalidateAll();
      toast({
        tone: "success",
        title: `Switched to ${res.organization.name}`,
      });
    } catch (err) {
      toast({
        tone: "error",
        title: "Switch failed",
        description:
          err instanceof PlatformApiError ? err.message : "Unable to switch organization.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (renameOrgName.trim() && renameOrgName.trim() !== cur?.organization.name) {
        await platformApi.updateOrganization(orgId, { name: renameOrgName.trim() });
      }
      await platformApi.updateOrganizationSettings(orgId, {
        default_aws_region: defaultRegion,
        require_mfa_for_admins: requireMfa,
        cost_budget_monthly_usd: budgetUsd.trim() ? Number(budgetUsd) : null,
        retention_days: Math.max(7, Math.min(3650, Number(retentionDays) || 90)),
        allowed_ip_cidrs: allowedCidrs
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean),
      });
      await invalidateAll();
      setGovDraft(null);
      setFeedback("Organization governance settings updated cleanly.");
      toast({ tone: "success", title: "Governance settings saved" });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError
          ? err.message
          : "Unable to save organization settings.";
      setFeedback(msg);
      toast({ tone: "error", title: "Update failed", description: msg });
    } finally {
      setBusy(false);
    }
  };

  const allOrgs = orgsQuery.data?.organizations ?? [];

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <ModulePageHeader
        eyebrow="Administration · Organization"
        title="Organization & Tenant Governance"
        description="Multi-tenant PostgreSQL Row-Level Security boundary, isolated workspaces, governance guardrails, and AWS Organization connectivity."
      />

      <AwsDisconnectedBanner compact />

      {feedback ? (
        <div className="rounded-xl border border-[#00D9FF]/30 bg-[#051a2e]/85 px-4 py-3 text-xs text-[#9ec5ff]">
          {feedback}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Active Org + Directory & Create */}
        <DashboardPanel>
          <div className="flex items-center gap-2.5">
            <Building2 className="h-4 w-4 text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-white">
              Active Organization Context
            </h2>
          </div>
          <dl className="mt-4 space-y-3 text-xs">
            <div className="flex justify-between gap-4 border-b border-[#84b3ff]/12 pb-2.5">
              <dt className="text-[#7e98c4]">Organization</dt>
              <dd className="font-semibold text-white">
                {cur?.organization.name || "Primary Organization"}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[#84b3ff]/12 pb-2.5">
              <dt className="text-[#7e98c4]">Slug &amp; Role</dt>
              <dd className="font-mono text-[#a9cbff]">
                {cur?.organization.slug || "default"} · {myRole}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[#84b3ff]/12 pb-2.5">
              <dt className="text-[#7e98c4]">Signed-In Operator</dt>
              <dd className="font-mono text-[#a9cbff]">
                @{sessionData.user.username} ({sessionData.user.email})
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-[#84b3ff]/12 pb-2.5">
              <dt className="text-[#7e98c4]">Workspaces Count</dt>
              <dd className="font-mono text-white">
                {cur?.workspaces.length ?? 1} workspace(s)
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#7e98c4]">AWS Delegation Status</dt>
              <dd
                className={`font-mono ${awsConnected ? "text-[#34d399]" : "text-[#fde68a]"
                  }`}
              >
                {awsConnected
                  ? `CONNECTED (${connectedAccounts.length} account)`
                  : "NOT CONNECTED"}
              </dd>
            </div>
          </dl>

          {allOrgs.length > 0 ? (
            <div className="mt-5 space-y-2 border-t border-[#84b3ff]/12 pt-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                Your Organizations ({allOrgs.length})
              </div>
              {allOrgs.map((item) => {
                const isActive = item.organization.id === orgId;
                return (
                  <div
                    key={item.organization.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-white">
                        {item.organization.name}
                      </div>
                      <div className="font-mono text-[10.5px] text-[#7e98c4]">
                        {item.organization.slug} · {item.role}
                      </div>
                    </div>
                    {isActive ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#34d399]/30 bg-[#05231b] px-2.5 py-0.5 font-mono text-[10px] text-[#6ee7b7]">
                        <Check className="h-3 w-3" />
                        Active
                      </span>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => void handleSwitchOrg(item.organization.id)}
                        className="h-7 rounded-lg px-2.5 text-[11px]"
                      >
                        Switch
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}

          <form
            onSubmit={handleCreateOrg}
            className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#84b3ff]/12 pt-4"
          >
            <input
              type="text"
              placeholder="New organization name..."
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              className="h-9 flex-1 min-w-[160px] rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 text-xs text-white focus:border-[#00D9FF] focus:outline-none"
            />
            <Button
              type="submit"
              size="sm"
              variant="secondary"
              disabled={busy || !newOrgName.trim()}
              className="h-9 rounded-xl text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Create Organization</span>
            </Button>
          </form>
        </DashboardPanel>

        {/* Right: Workspaces & RLS Isolation */}
        <DashboardPanel delay={0.08}>
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#7cb3ff]" />
            <h2 className="font-display text-base font-semibold text-white">
              Tenant Workspaces &amp; Isolation ({allOrgs.length || 1})
            </h2>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-[#95a6c4]">
            All AWS connections, discovered inventory, FinOps CUR records,
            security findings, SRE incidents, Digital Twin graphs, and AI
            investigations are scoped via strict PostgreSQL Row-Level Security
            (RLS) policies keyed to <code className="text-[#a9cbff]">organization_id</code>.
          </p>

          <div className="mt-4 space-y-2">
            {(cur?.workspaces ?? []).map((ws) => (
              <div
                key={ws.id}
                className="flex items-center justify-between rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5 text-[#00D9FF]" />
                  <span className="font-semibold text-white">{ws.name}</span>
                </div>
                <span className="rounded-full border border-[#84b3ff]/20 bg-[#081534] px-2 py-0.5 font-mono text-[10px] text-[#a9cbff]">
                  {ws.environment}
                </span>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleCreateWorkspace}
            className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#84b3ff]/12 pt-4"
          >
            <input
              type="text"
              placeholder="New workspace name..."
              value={wsName}
              onChange={(e) => setWsName(e.target.value)}
              className="h-9 flex-1 min-w-[160px] rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 text-xs text-white focus:border-[#00D9FF] focus:outline-none"
            />
            <select
              value={wsEnv}
              onChange={(e) => setWsEnv(e.target.value)}
              className="h-9 rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-2.5 font-mono text-xs text-white focus:border-[#00D9FF] focus:outline-none"
            >
              <option value="production">production</option>
              <option value="staging">staging</option>
              <option value="sandbox">sandbox</option>
              <option value="development">development</option>
            </select>
            <Button
              type="submit"
              size="sm"
              disabled={busy || !wsName.trim() || !orgId || !canEngineer}
              className="h-9 rounded-xl text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Workspace</span>
            </Button>
          </form>
        </DashboardPanel>
      </div>

      {/* Organization Governance & Preferences */}
      <DashboardPanel delay={0.14}>
        <div className="flex items-center justify-between gap-2 border-b border-[#84b3ff]/14 pb-3">
          <div className="flex items-center gap-2.5">
            <Settings2 className="h-4 w-4 text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-white">
              Organization Governance &amp; Security Policy
            </h2>
          </div>
          {!canAdmin ? (
            <span className="font-mono text-[10.5px] text-[#fbbf24]">
              ADMIN or OWNER role required to edit
            </span>
          ) : null}
        </div>

        <form
          onSubmit={handleSaveSettings}
          className="mt-4 grid grid-cols-1 gap-4 text-xs md:grid-cols-2"
        >
          <div>
            <label className="mb-1 block text-[#9cb1d4]">Organization Display Name</label>
            <input
              type="text"
              disabled={!canAdmin}
              value={renameOrgName}
              onChange={(e) => updateGovDraft({ renameOrgName: e.target.value })}
              className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 text-white disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-[#9cb1d4]">Default AWS Region</label>
            <select
              disabled={!canAdmin}
              value={defaultRegion}
              onChange={(e) => updateGovDraft({ defaultRegion: e.target.value })}
              className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-white disabled:opacity-60"
            >
              <option value="us-east-1">us-east-1</option>
              <option value="us-west-2">us-west-2</option>
              <option value="eu-west-1">eu-west-1</option>
              <option value="ap-south-1">ap-south-1</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[#9cb1d4]">Monthly Cost Budget Guardrail (USD)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              disabled={!canAdmin}
              placeholder="Optional USD threshold..."
              value={budgetUsd}
              onChange={(e) => updateGovDraft({ budgetUsd: e.target.value })}
              className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-white disabled:opacity-60"
            />
          </div>
          <div>
            <label className="mb-1 block text-[#9cb1d4]">Telemetry Retention Window (Days)</label>
            <input
              type="number"
              min="7"
              max="3650"
              disabled={!canAdmin}
              value={retentionDays}
              onChange={(e) => updateGovDraft({ retentionDays: e.target.value })}
              className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-white disabled:opacity-60"
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block text-[#9cb1d4]">
              Allowed IP CIDRs (comma-separated, optional)
            </label>
            <input
              type="text"
              disabled={!canAdmin}
              placeholder="e.g. 203.0.113.0/24, 198.51.100.14/32"
              value={allowedCidrs}
              onChange={(e) => updateGovDraft({ allowedCidrs: e.target.value })}
              className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-white disabled:opacity-60"
            />
          </div>
          <div className="flex items-center gap-2 md:col-span-2">
            <input
              id="require-mfa-admins"
              type="checkbox"
              disabled={!canAdmin}
              checked={requireMfa}
              onChange={(e) => updateGovDraft({ requireMfa: e.target.checked })}
              className="h-4 w-4 accent-[#00D9FF]"
            />
            <label htmlFor="require-mfa-admins" className="text-[#c5dbff]">
              Enforce elevated MFA verification policy for organization administrators
            </label>
          </div>
          {canAdmin ? (
            <div className="flex justify-end md:col-span-2">
              <Button type="submit" size="sm" disabled={busy || !orgId} className="rounded-xl text-xs font-semibold">
                Save Governance Settings
              </Button>
            </div>
          ) : null}
        </form>
      </DashboardPanel>
    </div>
  );
}
