"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { ModalDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { SecurityBlastExplorer } from "@/components/visualizations/security-blast-explorer";
import {
  DomainFoundationShell,
  type DomainSectionTab,
} from "@/features/shared/domain-section-shell";
import {
  platformApi,
  PlatformApiError,
  type SecurityFindingPublic,
} from "@/lib/api/platform-api";
import {
  useAwsConnectionState,
  useSecurityBlastRadius,
  useSecurityOverview,
} from "@/lib/api/use-platform-data";

const SECURITY_TABS: DomainSectionTab[] = [
  {
    id: "overview",
    label: "Security Overview",
    summary: "Cross-account posture baseline, encryption coverage, and trust health.",
    columns: ["Finding Title", "Severity", "Affected Resource", "Action / Status"],
    emptyMessage: "Awaiting AWS connection. Zero verified posture claims without ingestion.",
    plannedSources: ["AWS Security Hub", "IAM Access Analyzer"],
  },
  {
    id: "findings",
    label: "Security Findings",
    summary: "Evidence-backed misconfiguration and exposure findings.",
    columns: ["Finding", "Severity", "Resource ID", "Workflow Status"],
    emptyMessage: "No telemetry available. Findings remain empty until AWS Config & Security Hub connect.",
    plannedSources: ["Security Hub", "AWS Config", "GuardDuty"],
  },
  {
    id: "classification",
    label: "Risk Classification",
    summary: "Contextual severity weighted by public exposure and crown-jewel proximity.",
    columns: ["Finding", "Category", "Blast Score", "Status"],
    emptyMessage: "Connect AWS account to classify IAM and network exposure risks.",
    plannedSources: ["IAM Policy Graph", "VPC Reachability"],
  },
  {
    id: "exposure",
    label: "Resource Exposure",
    summary: "Public ingress endpoints, open CIDRs, and bucket ACL inspection.",
    columns: ["Exposed Resource", "Category", "Region", "Severity"],
    emptyMessage: "Awaiting AWS resource inventory and security group ingestion.",
    plannedSources: ["VPC Security Groups", "S3 Public Access Block"],
  },
  {
    id: "blast-radius",
    label: "Blast-Radius Explorer",
    summary: "Downstream dependency traversal showing impacted workloads per compromised role.",
    columns: ["Origin Resource", "Blast Score", "Impacted Count", "Recommendation"],
    emptyMessage: "Connect AWS account to compute graph-backed blast-radius paths.",
    plannedSources: ["IAM Trust Policies", "Digital Twin Graph"],
  },
  {
    id: "remediation",
    label: "Remediation Guidance",
    summary: "Human-reviewed least-privilege patches with rollback context.",
    columns: ["Resource", "Recommended Change", "Evidence Source", "Workflow Status"],
    emptyMessage: "Zero remediation changes queued while disconnected.",
    plannedSources: ["Policy Verifier", "Human Governance"],
  },
];

export function SecurityView({ initialTab }: { initialTab?: string }) {
  const { awsConnected } = useAwsConnectionState();
  const ov = useSecurityOverview();
  const blastQuery = useSecurityBlastRadius();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [syncing, setSyncing] = React.useState(false);
  const [severityFilter, setSeverityFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [searchText, setSearchText] = React.useState("");
  const [selectedFinding, setSelectedFinding] =
    React.useState<SecurityFindingPublic | null>(null);

  const findingsQuery = useQuery({
    queryKey: ["argyron", "security", "findings", severityFilter, statusFilter],
    queryFn: () =>
      platformApi.listSecurityFindings({
        severity: severityFilter || undefined,
        status: statusFilter || undefined,
        limit: 100,
      }),
    enabled: Boolean(ov.data?.aws_connected),
    retry: false,
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      await platformApi.syncSecurity();
      await qc.invalidateQueries({ queryKey: ["argyron", "security"] });
      toast({
        tone: "success",
        title: "Security assessment queued",
        description: "IAM, network exposure, and Security Hub scan dispatched.",
      });
    } catch (err) {
      toast({
        tone: "error",
        title: "Security sync failed",
        description:
          err instanceof PlatformApiError ? err.message : "Unable to start security scan.",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleStatusUpdate = async (
    id: string,
    status: "OPEN" | "SUPPRESSED" | "RESOLVED"
  ) => {
    try {
      const updated = await platformApi.updateSecurityFindingStatus(id, status);
      await qc.invalidateQueries({ queryKey: ["argyron", "security"] });
      setSelectedFinding((prev) => (prev?.id === id ? updated : prev));
      toast({
        tone: "success",
        title: `Finding updated to ${status}`,
      });
    } catch (err) {
      toast({
        tone: "error",
        title: "Finding update failed",
        description:
          err instanceof PlatformApiError ? err.message : "Unable to update finding.",
      });
    }
  };

  const data = ov.data;
  const findings = React.useMemo(() => {
    const needle = searchText.trim().toLowerCase();
    return (findingsQuery.data ?? []).filter((f) => {
      if (!needle) return true;
      return (
        f.title.toLowerCase().includes(needle) ||
        f.resource_id.toLowerCase().includes(needle) ||
        f.category.toLowerCase().includes(needle) ||
        f.region.toLowerCase().includes(needle)
      );
    });
  }, [findingsQuery.data, searchText]);
  const blastEntries = blastQuery.data ?? [];

  return (
    <>
      <DomainFoundationShell
        eyebrow="02 · Cloud Security"
        title="Cloud Security Intelligence"
        description="Evaluate IAM trust chains, network exposure, and encryption boundaries with verifiable blast-radius clarity."
        tabs={SECURITY_TABS}
        initialTabId={initialTab}
        headerActions={
          awsConnected ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={syncing}
              onClick={() => void handleSync()}
              className="rounded-xl text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>Run Security Scan</span>
            </Button>
          ) : null
        }
        kpis={[
          {
            label: "Security Posture",
            value:
              data?.aws_connected && data.posture_score != null
                ? `${data.posture_score}/100`
                : "—",
            note: data?.aws_connected ? "Evidence-weighted score" : "Awaiting AWS connection.",
          },
          {
            label: "Critical Findings",
            value: data?.aws_connected ? String(data.critical_count) : "—",
            note: "Zero unverified claims",
          },
          {
            label: "High-Risk Resources",
            value: data?.aws_connected ? String(data.high_count) : "—",
            note: data?.aws_connected ? "Across discovered estate" : "No telemetry available.",
          },
          {
            label: "Assessed Assets",
            value: data?.aws_connected ? String(data.assessed_resources_count) : "0",
            note: data?.aws_connected ? "Read-only inspection" : "Connect AWS account to begin.",
          },
        ]}
        renderTabContent={(tab) => {
          if (tab.id === "blast-radius" && blastEntries.length > 0) {
            return (
              <div className="p-3">
                <DataTable
                  rows={blastEntries}
                  rowKey={(b) => b.finding_id}
                  pageSize={8}
                  columns={[
                    {
                      key: "resource",
                      header: "Origin Resource",
                      sortValue: (b) => b.resource_id,
                      render: (b) => (
                        <div>
                          <div className="font-mono font-semibold text-white">{b.resource_id}</div>
                          <div className="text-[11px] text-[#7e98c4]">{b.resource_type}</div>
                        </div>
                      ),
                    },
                    {
                      key: "score",
                      header: "Blast Score",
                      sortValue: (b) => b.blast_radius_score,
                      render: (b) => (
                        <span className="font-mono text-[#fb7185]">
                          {b.blast_radius_score} ({b.severity})
                        </span>
                      ),
                    },
                    {
                      key: "impacted",
                      header: "Impacted Workloads",
                      sortValue: (b) => b.impacted_resources.length,
                      render: (b) => (
                        <span className="font-mono text-[#a9cbff]">
                          {b.impacted_resources.length} resource(s)
                        </span>
                      ),
                    },
                    {
                      key: "action",
                      header: "Recommendation",
                      render: (b) => (
                        <span className="text-[#c5dbff]">{b.recommended_action}</span>
                      ),
                    },
                  ]}
                />
              </div>
            );
          }

          if (!findings.length && !data?.aws_connected) return null;
          if (!findings.length && !severityFilter && !statusFilter && !searchText) return null;

          return (
            <div className="p-3">
              <DataTable
                rows={findings}
                rowKey={(f) => f.id}
                pageSize={10}
                searchValue={searchText}
                onSearchChange={setSearchText}
                searchPlaceholder="Search finding title, resource ID, region..."
                onRowClick={(f) => setSelectedFinding(f)}
                filterSlot={
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label="Filter by severity"
                      value={severityFilter}
                      onChange={(e) => setSeverityFilter(e.target.value)}
                      className="h-9 rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-2.5 font-mono text-xs text-white"
                    >
                      <option value="">All Severities</option>
                      <option value="CRITICAL">CRITICAL</option>
                      <option value="HIGH">HIGH</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="LOW">LOW</option>
                    </select>
                    <select
                      aria-label="Filter by status"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="h-9 rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-2.5 font-mono text-xs text-white"
                    >
                      <option value="">All Statuses</option>
                      <option value="OPEN">OPEN</option>
                      <option value="SUPPRESSED">SUPPRESSED</option>
                      <option value="RESOLVED">RESOLVED</option>
                    </select>
                  </div>
                }
                columns={[
                  {
                    key: "title",
                    header: "Finding",
                    sortValue: (f) => f.title,
                    render: (f) => (
                      <div>
                        <div className="font-semibold text-white">{f.title}</div>
                        <div className="text-[10.5px] text-[#7e98c4]">
                          {f.source_service} · {f.category}
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: "severity",
                    header: "Severity / Blast",
                    sortValue: (f) => f.blast_radius_score,
                    render: (f) => (
                      <span
                        className={`font-mono ${
                          f.severity === "CRITICAL"
                            ? "text-[#fb7185]"
                            : f.severity === "HIGH"
                              ? "text-[#fbbf24]"
                              : "text-[#a9cbff]"
                        }`}
                      >
                        {f.severity} ({f.blast_radius_score})
                      </span>
                    ),
                  },
                  {
                    key: "resource",
                    header: "Resource",
                    sortValue: (f) => f.resource_id,
                    render: (f) => (
                      <div>
                        <div className="max-w-[220px] truncate font-mono text-[#a9cbff]">
                          {f.resource_id}
                        </div>
                        <div className="font-mono text-[10px] text-[#7e98c4]">{f.region}</div>
                      </div>
                    ),
                  },
                  {
                    key: "status",
                    header: "Workflow",
                    render: (f) => (
                      <div
                        className="flex flex-wrap items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="font-mono text-[#00D9FF]">{f.status}</span>
                        {f.status === "OPEN" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleStatusUpdate(f.id, "RESOLVED")}
                            className="h-7 rounded-lg px-2 text-[10px]"
                          >
                            Resolve
                          </Button>
                        ) : null}
                      </div>
                    ),
                  },
                ]}
              />
            </div>
          );
        }}
      >
        {() => <SecurityBlastExplorer />}
      </DomainFoundationShell>

      <ModalDialog
        open={Boolean(selectedFinding)}
        onClose={() => setSelectedFinding(null)}
        title={selectedFinding?.title ?? "Finding Details"}
        description={
          selectedFinding
            ? `${selectedFinding.resource_type} · ${selectedFinding.resource_id} · ${selectedFinding.region}`
            : undefined
        }
        className="max-w-xl"
      >
        {selectedFinding ? (
          <div className="space-y-4 text-xs text-[#a6bad9]">
            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                <span className="text-[#fb7185]">
                  {selectedFinding.severity} · Blast Score {selectedFinding.blast_radius_score}
                </span>
                <span className="text-[#00D9FF]">
                  {selectedFinding.compliance_status} · {selectedFinding.status}
                </span>
              </div>
              <p className="leading-relaxed text-[#dbeafe]">
                {selectedFinding.description}
              </p>
              <div className="border-t border-[#84b3ff]/12 pt-2">
                <div className="font-mono text-[10px] uppercase text-[#6ee7b7]">
                  Remediation Guidance
                </div>
                <p className="mt-1 text-[#d1fae5]">
                  {selectedFinding.recommended_action}
                </p>
              </div>
            </div>

            {selectedFinding.blast_radius_resources.length > 0 ? (
              <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                  Blast-Radius Impacted Resources
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedFinding.blast_radius_resources.map((rid) => (
                    <span
                      key={rid}
                      className="rounded-lg border border-[#84b3ff]/20 bg-[#081330] px-2 py-0.5 font-mono text-[10.5px] text-[#a9cbff]"
                    >
                      {rid}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#040917] p-3">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                Observed Evidence ({selectedFinding.finding_key})
              </div>
              <pre className="max-h-44 overflow-auto font-mono text-[11px] text-[#a9cbff]">
                {JSON.stringify(selectedFinding.evidence, null, 2)}
              </pre>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              {(["OPEN", "SUPPRESSED", "RESOLVED"] as const).map((st) => (
                <Button
                  key={st}
                  type="button"
                  size="sm"
                  variant={selectedFinding.status === st ? "default" : "secondary"}
                  disabled={selectedFinding.status === st}
                  onClick={() => void handleStatusUpdate(selectedFinding.id, st)}
                  className="rounded-xl text-xs"
                >
                  Mark {st}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </>
  );
}
