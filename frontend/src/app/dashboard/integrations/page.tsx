"use client";

import * as React from "react";
import {
  CheckCircle2,
  CloudOff,
  Copy,
  KeyRound,
  Lock,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  AwsDisconnectedBanner,
  DashboardPanel,
  ModulePageHeader,
} from "@/components/dashboard/dashboard-primitives";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DataTable } from "@/components/ui/data-table";
import { ModalDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
  platformApi,
  PlatformApiError,
  type AwsConnectionPublic,
  type AwsExternalIdRotateResponse,
} from "@/lib/api/platform-api";
import {
  useAwsConnectionState,
  useInvalidatePlatformQueries,
  useInvestigatorStatus,
  useJobs,
} from "@/lib/api/use-platform-data";
import { useDashboardStore } from "@/stores/dashboard-store";

export default function IntegrationsPage() {
  const setAwsConnectModalOpen = useDashboardStore(
    (s) => s.setAwsConnectModalOpen
  );
  const { allConnections, awsConnected } = useAwsConnectionState();
  const invStatus = useInvestigatorStatus();
  const jobsQuery = useJobs(25);
  const invalidateAll = useInvalidatePlatformQueries();
  const { toast } = useToast();

  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] =
    React.useState<AwsConnectionPublic | null>(null);
  const [reconnectTarget, setReconnectTarget] =
    React.useState<AwsConnectionPublic | null>(null);
  const [reconnectRoleArn, setReconnectRoleArn] = React.useState("");
  const [reconnectRegion, setReconnectRegion] = React.useState("us-east-1");
  const [rotatedInfo, setRotatedInfo] =
    React.useState<AwsExternalIdRotateResponse | null>(null);

  const handleSyncAll = async (connId: string) => {
    setBusyId(connId);
    setFeedback(null);
    try {
      await Promise.allSettled([
        platformApi.syncInventory(connId),
        platformApi.syncFinOps(connId),
        platformApi.syncSecurity(connId),
        platformApi.syncSre(connId),
        platformApi.syncTwin(connId),
      ]);
      await invalidateAll();
      setFeedback("Queued full multi-domain AWS discovery and intelligence sync.");
      toast({
        tone: "success",
        title: "Full multi-domain sync queued",
      });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Sync dispatch failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Sync dispatch failed", description: msg });
    } finally {
      setBusyId(null);
    }
  };

  const handleVerify = async (connId: string) => {
    setBusyId(connId);
    setFeedback(null);
    try {
      const verified = await platformApi.verifyAwsConnection(connId);
      await invalidateAll();
      const msg = `Verified STS AssumeRole for ${verified.aws_account_id} (${verified.status}).`;
      setFeedback(msg);
      toast({ tone: "success", title: "STS verification succeeded", description: msg });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError
          ? err.message
          : "STS AssumeRole health verification failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Verification failed", description: msg });
    } finally {
      setBusyId(null);
    }
  };

  const handleRotateExternalId = async (connId: string) => {
    setBusyId(connId);
    setFeedback(null);
    try {
      const res = await platformApi.rotateAwsExternalId(connId);
      await invalidateAll();
      setRotatedInfo(res);
      setFeedback(res.message);
      toast({
        tone: "info",
        title: "External ID rotated",
        description: "Update your IAM Trust Policy before next STS verification.",
      });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "External ID rotation failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Rotation failed", description: msg });
    } finally {
      setBusyId(null);
    }
  };

  const handleReconnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconnectTarget) return;
    setBusyId(reconnectTarget.id);
    setFeedback(null);
    try {
      const res = await platformApi.reconnectAwsConnection(reconnectTarget.id, {
        role_arn: reconnectRoleArn.trim() || undefined,
        default_region: reconnectRegion,
        regions_enabled: [reconnectRegion],
      });
      await invalidateAll();
      setReconnectTarget(null);
      setFeedback(`Reconnected ${res.display_name} (${res.aws_account_id}).`);
      toast({ tone: "success", title: "AWS delegation reconnected" });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Reconnect verification failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Reconnect failed", description: msg });
    } finally {
      setBusyId(null);
    }
  };

  const handleDisconnect = async (connId: string) => {
    setBusyId(connId);
    setFeedback(null);
    try {
      await platformApi.deleteAwsConnection(connId);
      await invalidateAll();
      setDisconnectTarget(null);
      setFeedback("AWS delegation disconnected cleanly.");
      toast({ tone: "info", title: "AWS delegation disconnected" });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Disconnect failed.";
      setFeedback(msg);
      toast({ tone: "error", title: "Disconnect failed", description: msg });
    } finally {
      setBusyId(null);
    }
  };

  const jobs = jobsQuery.data ?? [];

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <ModulePageHeader
        eyebrow="Management · Integrations"
        title="Cloud & Telemetry Integrations"
        description="Configure read-only AWS STS role delegation, multi-domain telemetry collectors, and AI Operations provider bindings."
      />

      <AwsDisconnectedBanner />

      {feedback ? (
        <div className="rounded-xl border border-[#00D9FF]/30 bg-[#051a2e]/85 px-4 py-3 text-xs text-[#9ec5ff]">
          {feedback}
        </div>
      ) : null}

      {/* Connected AWS Accounts Table */}
      <DashboardPanel>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#84b3ff]/14 pb-4">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-white">
              AWS Cross-Account STS Delegations ({allConnections.length})
            </h2>
          </div>

          <Button
            type="button"
            size="sm"
            onClick={() => setAwsConnectModalOpen(true)}
            className="rounded-xl text-xs font-semibold"
          >
            {awsConnected ? "Connect Another Account" : "Connect AWS Account"}
          </Button>
        </div>

        {allConnections.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#84b3ff]/20 bg-[#050b1d]/80 p-6 text-center text-xs text-[#95a6c4]">
            No AWS accounts linked yet. Generate an External ID and attach an
            STS read-only IAM role to begin telemetry ingestion.
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {allConnections.map((conn) => (
              <div
                key={conn.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-4 lg:flex-row lg:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-white text-sm">
                      {conn.display_name}
                    </span>
                    <span className="rounded-full border border-[#84b3ff]/20 bg-[#081534] px-2 py-0.5 font-mono text-[10px] text-[#a9cbff]">
                      {conn.aws_account_id}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                        conn.status === "CONNECTED"
                          ? "border border-[#34d399]/30 bg-[#05231b] text-[#6ee7b7]"
                          : "border border-[#fbbf24]/30 bg-[#1f1606] text-[#fde68a]"
                      }`}
                    >
                      {conn.status}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-[#7e98c4] break-all">
                    {conn.role_arn} · {conn.default_region}
                  </div>
                  <div className="flex flex-wrap gap-3 font-mono text-[10.5px] text-[#6f89b8]">
                    <span>
                      Last Verified:{" "}
                      {conn.last_verified_at
                        ? new Date(conn.last_verified_at).toLocaleString()
                        : "—"}
                    </span>
                    <span>
                      Last Sync:{" "}
                      {conn.last_sync_at
                        ? new Date(conn.last_sync_at).toLocaleString()
                        : "—"}
                    </span>
                    {conn.last_error_message ? (
                      <span className="text-[#fda4af]">{conn.last_error_message}</span>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busyId === conn.id}
                    onClick={() => void handleVerify(conn.id)}
                    className="rounded-xl text-xs"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Verify STS</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busyId === conn.id}
                    onClick={() => void handleRotateExternalId(conn.id)}
                    className="rounded-xl text-xs"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Rotate External ID</span>
                  </Button>

                  {conn.status === "CONNECTED" ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busyId === conn.id}
                        onClick={() => void handleSyncAll(conn.id)}
                        className="rounded-xl text-xs"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${busyId === conn.id ? "animate-spin" : ""}`}
                        />
                        <span>Sync Telemetry</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={busyId === conn.id}
                        onClick={() => setDisconnectTarget(conn)}
                        className="rounded-xl text-xs text-[#fda4af]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Disconnect</span>
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      disabled={busyId === conn.id}
                      onClick={() => {
                        setReconnectTarget(conn);
                        setReconnectRoleArn(conn.role_arn);
                        setReconnectRegion(conn.default_region);
                      }}
                      className="rounded-xl text-xs"
                    >
                      Reconnect
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </DashboardPanel>

      {/* Connector Status Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {[
          {
            name: "AWS Read-Only IAM Role & STS",
            status: awsConnected ? "Connected" : "Not Connected",
            scope:
              "Organizations, Cost Explorer, CloudWatch, Config, Security Hub",
            icon: Lock,
            healthy: awsConnected,
          },
          {
            name: "Google Gemini AI Investigator",
            status: invStatus.data?.configured
              ? `Ready (${invStatus.data.model})`
              : "API Key Unconfigured",
            scope:
              invStatus.data?.message ||
              "Requires GEMINI_API_KEY for evidence-grounded root-cause synthesis.",
            icon: PlugZap,
            healthy: Boolean(invStatus.data?.configured),
          },
          {
            name: "PostgreSQL RLS & Session Auth",
            status: "Active & Enforced",
            scope:
              "Multi-tenant Row-Level Security, Argon2id credentials, CSRF & audit logging.",
            icon: ShieldCheck,
            healthy: true,
          },
        ].map((connector) => {
          const Icon = connector.icon;
          return (
            <DashboardPanel
              key={connector.name}
              className="flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#84b3ff]/24 bg-[#081534] text-[#8ec0ff]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] ${
                      connector.healthy
                        ? "border-[#34d399]/30 bg-[#05231b] text-[#6ee7b7]"
                        : "border-[#84b3ff]/20 bg-[#071026] text-[#9eb5db]"
                    }`}
                  >
                    {connector.status}
                  </span>
                </div>
                <h2 className="mt-4 font-display text-base font-semibold text-white">
                  {connector.name}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#95a6c4]">
                  {connector.scope}
                </p>
              </div>

              <div className="mt-5 border-t border-[#84b3ff]/12 pt-3 flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 font-mono text-[10px] ${
                    connector.healthy ? "text-[#34d399]" : "text-[#fbbf24]"
                  }`}
                >
                  {connector.healthy ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <CloudOff className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {connector.healthy ? "Verified boundary" : "Awaiting config"}
                  </span>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setAwsConnectModalOpen(true)}
                  className="rounded-xl text-xs"
                >
                  Configure
                </Button>
              </div>
            </DashboardPanel>
          );
        })}
      </div>

      {/* Synchronization Job Queue */}
      <DashboardPanel delay={0.1}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">
            Synchronization Job History ({jobs.length})
          </h2>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => void jobsQuery.refetch()}
            className="rounded-xl text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh Jobs</span>
          </Button>
        </div>
        <DataTable
          rows={jobs}
          rowKey={(j) => j.id}
          pageSize={8}
          emptyState="No background synchronization jobs queued yet."
          columns={[
            {
              key: "type",
              header: "Job Type",
              sortValue: (j) => j.job_type,
              render: (j) => <span className="font-mono text-white">{j.job_type}</span>,
            },
            {
              key: "status",
              header: "Status",
              sortValue: (j) => j.status,
              render: (j) => (
                <span
                  className={`font-mono ${
                    j.status === "COMPLETED"
                      ? "text-[#6ee7b7]"
                      : j.status === "FAILED"
                        ? "text-[#fb7185]"
                        : "text-[#00D9FF]"
                  }`}
                >
                  {j.status}
                </span>
              ),
            },
            {
              key: "attempts",
              header: "Attempts",
              render: (j) => (
                <span className="font-mono text-[#a9cbff]">
                  {j.attempts}/{j.max_attempts}
                </span>
              ),
            },
            {
              key: "queued",
              header: "Queued At",
              sortValue: (j) => j.queued_at,
              render: (j) => (
                <span className="font-mono text-[#7e98c4]">
                  {new Date(j.queued_at).toLocaleString()}
                </span>
              ),
            },
          ]}
        />
      </DashboardPanel>

      {/* Disconnect Confirmation */}
      <ConfirmDialog
        open={Boolean(disconnectTarget)}
        onClose={() => setDisconnectTarget(null)}
        onConfirm={() => {
          if (disconnectTarget) {
            return handleDisconnect(disconnectTarget.id);
          }
        }}
        title="Disconnect AWS Delegation?"
        description={
          disconnectTarget
            ? `Disconnect ${disconnectTarget.display_name} (${disconnectTarget.aws_account_id})? ARGYRON will cease STS AssumeRole telemetry collection for this account.`
            : ""
        }
        confirmLabel="Disconnect Account"
        destructive
        busy={Boolean(disconnectTarget && busyId === disconnectTarget.id)}
      />

      {/* Reconnect Modal */}
      <ModalDialog
        open={Boolean(reconnectTarget)}
        onClose={() => setReconnectTarget(null)}
        title="Reconnect AWS STS Delegation"
        description={
          reconnectTarget
            ? `Update role ARN or default region for AWS account ${reconnectTarget.aws_account_id}.`
            : undefined
        }
      >
        <form onSubmit={handleReconnect} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block text-[#9cb1d4]">IAM Role ARN</label>
            <input
              type="text"
              required
              value={reconnectRoleArn}
              onChange={(e) => setReconnectRoleArn(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[#9cb1d4]">Default Region</label>
            <select
              value={reconnectRegion}
              onChange={(e) => setReconnectRegion(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-white"
            >
              <option value="us-east-1">us-east-1</option>
              <option value="us-west-2">us-west-2</option>
              <option value="eu-west-1">eu-west-1</option>
              <option value="ap-south-1">ap-south-1</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setReconnectTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={Boolean(reconnectTarget && busyId === reconnectTarget.id)}
            >
              Verify &amp; Reconnect
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Rotated External ID Modal */}
      <ModalDialog
        open={Boolean(rotatedInfo)}
        onClose={() => setRotatedInfo(null)}
        title="Updated STS External ID & Trust Policy"
        description="Attach the rotated External ID condition to your AWS IAM Role trust policy before re-verifying."
        className="max-w-lg"
      >
        {rotatedInfo ? (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-lg border border-[#84b3ff]/16 bg-[#07112b] px-3 py-2">
              <span className="font-mono text-[#6ee7b7]">{rotatedInfo.new_external_id}</span>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  void navigator.clipboard?.writeText(rotatedInfo.new_external_id)
                }
                className="h-7 rounded-lg px-2 text-[10px]"
              >
                <Copy className="h-3 w-3" />
                <span>Copy ID</span>
              </Button>
            </div>
            <pre className="max-h-52 overflow-auto rounded-xl border border-[#84b3ff]/16 bg-[#040917] p-3 font-mono text-[11px] text-[#a9cbff]">
              {JSON.stringify(rotatedInfo.trust_policy, null, 2)}
            </pre>
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}
