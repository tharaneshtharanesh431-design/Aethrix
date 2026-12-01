"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { AiInvestigatorPanel } from "@/components/intelligence/ai-investigator-panel";
import { DataTable } from "@/components/ui/data-table";
import { ModalDialog } from "@/components/ui/dialog";
import {
  DomainFoundationShell,
  type DomainSectionTab,
} from "@/features/shared/domain-section-shell";
import { platformApi, type EvidenceRecordPublic } from "@/lib/api/platform-api";
import {
  useAwsConnectionState,
  useInvestigatorStatus,
} from "@/lib/api/use-platform-data";

const INVESTIGATOR_TABS: DomainSectionTab[] = [
  {
    id: "workspace",
    label: "AI Investigation Workspace",
    summary: "Query unified FinOps, Security, SRE, and Digital Twin evidence safely.",
    columns: ["Session Title", "Domain Focus", "Updated", "Status"],
    emptyMessage: "Connect AWS account before running automated cross-domain investigations.",
    plannedSources: ["Digital Twin Graph", "CUR / CloudWatch / Security Hub"],
  },
  {
    id: "evidence",
    label: "Evidence Explorer",
    summary: "Strict separation between observed telemetry facts and model hypotheses.",
    columns: ["Domain", "Evidence Title", "Source Table", "Updated"],
    emptyMessage: "No telemetry facts ingested yet. Zero fabricated citations permitted.",
    plannedSources: ["Tenant Evidence Store", "Cosine / Keyword Index"],
  },
];

export function InvestigatorView() {
  const { awsConnected } = useAwsConnectionState();
  const invStatus = useInvestigatorStatus();
  const [selectedSessionId, setSelectedSessionId] = React.useState<string | null>(null);
  const [evidenceSearch, setEvidenceSearch] = React.useState("");
  const [evidenceDomain, setEvidenceDomain] = React.useState("");
  const [selectedEvidence, setSelectedEvidence] =
    React.useState<EvidenceRecordPublic | null>(null);

  const sessionsQuery = useQuery({
    queryKey: ["argyron", "investigator", "sessions"],
    queryFn: () => platformApi.listInvestigatorSessions(),
    staleTime: 15_000,
    retry: false,
  });

  const evidenceQuery = useQuery({
    queryKey: ["argyron", "investigator", "evidence", evidenceSearch, evidenceDomain],
    queryFn: () =>
      platformApi.searchEvidence({
        q: evidenceSearch || undefined,
        domain: evidenceDomain || undefined,
        limit: 50,
      }),
    staleTime: 15_000,
    retry: false,
  });

  const st = invStatus.data;
  const sessions = sessionsQuery.data ?? [];
  const evidence = evidenceQuery.data ?? [];

  return (
    <>
      <DomainFoundationShell
        eyebrow="05 · AI Investigator"
        title="AI Operations Investigator"
        description="Cross-domain reasoning strictly separating verified facts, generated explanations, recommendations, and unverified hypotheses."
        tabs={INVESTIGATOR_TABS}
        kpis={[
          {
            label: "Investigation Sessions",
            value: sessions.length > 0 ? String(sessions.length) : "—",
            note: "Tenant-scoped sessions",
          },
          {
            label: "Verified Evidence Facts",
            value: String(st?.evidence_count ?? 0),
            note: "Zero fabrication guarantee",
          },
          {
            label: "Gemini LLM Status",
            value: st?.configured ? "Ready" : "Unconfigured",
            note: st?.model || "gemini-2.5-flash",
          },
          {
            label: "AWS Integration",
            value: awsConnected ? "Connected" : "Not Connected",
            note: awsConnected ? "Live tenant corpus" : "Connect AWS account to begin.",
          },
        ]}
        renderTabContent={(tab) => {
          if (tab.id === "evidence" && (evidence.length > 0 || evidenceSearch || evidenceDomain)) {
            return (
              <div className="p-3">
                <DataTable
                  rows={evidence}
                  rowKey={(ev) => ev.id}
                  pageSize={10}
                  searchValue={evidenceSearch}
                  onSearchChange={setEvidenceSearch}
                  searchPlaceholder="Search indexed telemetry facts..."
                  onRowClick={(ev) => setSelectedEvidence(ev)}
                  filterSlot={
                    <select
                      aria-label="Filter evidence domain"
                      value={evidenceDomain}
                      onChange={(e) => setEvidenceDomain(e.target.value)}
                      className="h-9 rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-2.5 font-mono text-xs text-white"
                    >
                      <option value="">All Domains</option>
                      <option value="finops">finops</option>
                      <option value="security">security</option>
                      <option value="sre">sre</option>
                      <option value="inventory">inventory</option>
                      <option value="twin">twin</option>
                    </select>
                  }
                  columns={[
                    {
                      key: "domain",
                      header: "Domain",
                      sortValue: (ev) => ev.domain,
                      render: (ev) => (
                        <span className="font-mono uppercase text-[#00D9FF]">{ev.domain}</span>
                      ),
                    },
                    {
                      key: "title",
                      header: "Evidence Title",
                      sortValue: (ev) => ev.title,
                      render: (ev) => <span className="font-semibold text-white">{ev.title}</span>,
                    },
                    {
                      key: "source",
                      header: "Source Table",
                      render: (ev) => (
                        <span className="font-mono text-[#a9cbff]">{ev.source_table}</span>
                      ),
                    },
                    {
                      key: "updated",
                      header: "Updated",
                      sortValue: (ev) => ev.updated_at,
                      render: (ev) => (
                        <span className="font-mono text-[#7e98c4]">
                          {new Date(ev.updated_at).toLocaleString()}
                        </span>
                      ),
                    },
                  ]}
                />
              </div>
            );
          }

          if (sessions.length > 0) {
            return (
              <div className="p-3">
                <DataTable
                  rows={sessions}
                  rowKey={(s) => s.id}
                  pageSize={8}
                  onRowClick={(s) => setSelectedSessionId(s.id)}
                  columns={[
                    {
                      key: "title",
                      header: "Session Title",
                      sortValue: (s) => s.title,
                      render: (s) => (
                        <span className="font-semibold text-white">
                          {s.title}
                          {selectedSessionId === s.id ? " (Selected)" : ""}
                        </span>
                      ),
                    },
                    {
                      key: "focus",
                      header: "Focus",
                      render: (s) => (
                        <span className="font-mono text-[#a9cbff]">{s.domain_focus || "all"}</span>
                      ),
                    },
                    {
                      key: "updated",
                      header: "Updated",
                      sortValue: (s) => s.updated_at,
                      render: (s) => (
                        <span className="font-mono text-[#7e98c4]">
                          {new Date(s.updated_at).toLocaleString()}
                        </span>
                      ),
                    },
                    {
                      key: "status",
                      header: "Status",
                      render: (s) => <span className="font-mono text-[#6ee7b7]">{s.status}</span>,
                    },
                  ]}
                />
              </div>
            );
          }
          return null;
        }}
      >
        {() => (
          <AiInvestigatorPanel
            interactive
            selectedSessionId={selectedSessionId}
            onSelectSessionId={setSelectedSessionId}
          />
        )}
      </DomainFoundationShell>

      <ModalDialog
        open={Boolean(selectedEvidence)}
        onClose={() => setSelectedEvidence(null)}
        title={selectedEvidence?.title ?? "Evidence Record Details"}
        description={
          selectedEvidence
            ? `${selectedEvidence.domain.toUpperCase()} · ${selectedEvidence.source_table} (${selectedEvidence.source_id})`
            : undefined
        }
        className="max-w-xl"
      >
        {selectedEvidence ? (
          <div className="space-y-3 text-xs text-[#c5dbff]">
            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3.5 leading-relaxed">
              {selectedEvidence.summary_text}
            </div>
            <div className="font-mono text-[11px] text-[#7e98c4]">
              Evidence ID: {selectedEvidence.id} · Updated{" "}
              {new Date(selectedEvidence.updated_at).toLocaleString()}
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </>
  );
}
