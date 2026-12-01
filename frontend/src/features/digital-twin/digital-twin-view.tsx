"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GitBranch, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { ModalDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { UnifiedInfraGraph } from "@/components/visualizations/unified-infra-graph";
import {
  DomainFoundationShell,
  type DomainSectionTab,
} from "@/features/shared/domain-section-shell";
import {
  platformApi,
  PlatformApiError,
  type TopologyNodePublic,
} from "@/lib/api/platform-api";
import { useAwsConnectionState } from "@/lib/api/use-platform-data";

const TWIN_TABS: DomainSectionTab[] = [
  {
    id: "overview",
    label: "Infrastructure Overview",
    summary: "Unified multi-account, regional, and VPC estate posture.",
    columns: ["Node Label", "Resource Type", "Region", "Live Status"],
    emptyMessage: "Awaiting AWS connection. Structural target topology blueprint shown above.",
    plannedSources: ["AWS Organizations", "Resource Groups Tagging"],
  },
  {
    id: "topology-2d",
    label: "2D Resource Topology",
    summary: "Interactive React Flow graph of network, compute, storage, and database tiers.",
    columns: ["Source Node", "Relation", "Target Node", "Graph Version"],
    emptyMessage: "Connect AWS account to replace target blueprint slots with discovered ARN nodes.",
    plannedSources: ["VPC APIs", "EKS / ECS / RDS"],
  },
  {
    id: "explorer",
    label: "Resource Explorer",
    summary: "Searchable catalog across compute clusters, volumes, buckets, and endpoints.",
    columns: ["Resource Label", "Type", "Layer", "Health Signal"],
    emptyMessage: "No telemetry available. Resource inventory populates upon AWS discovery.",
    plannedSources: ["AWS Config", "Resource Explorer"],
  },
];

export function DigitalTwinView() {
  const { awsConnected } = useAwsConnectionState();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [syncing, setSyncing] = React.useState(false);
  const [selectedSnapshotId, setSelectedSnapshotId] = React.useState<string>("");
  const [nodeSearch, setNodeSearch] = React.useState("");
  const [selectedNode, setSelectedNode] = React.useState<TopologyNodePublic | null>(null);

  const snapshotsQuery = useQuery({
    queryKey: ["argyron", "twin", "snapshots"],
    queryFn: () => platformApi.listTwinSnapshots(),
    enabled: awsConnected,
    staleTime: 20_000,
    retry: false,
  });

  const twin = useQuery({
    queryKey: ["argyron", "twin", "topology", selectedSnapshotId || "latest"],
    queryFn: () => platformApi.getTwinTopology(selectedSnapshotId || undefined),
    staleTime: 20_000,
    retry: false,
  });

  const depsTraceQuery = useQuery({
    queryKey: ["argyron", "twin", "deps", selectedNode?.node_key],
    queryFn: () => platformApi.traceTwinDependencies(selectedNode!.node_key),
    enabled: Boolean(selectedNode?.node_key),
    retry: false,
  });

  const blastTraceQuery = useQuery({
    queryKey: ["argyron", "twin", "blast", selectedNode?.node_key],
    queryFn: () => platformApi.traceTwinBlastRadius(selectedNode!.node_key),
    enabled: Boolean(selectedNode?.node_key),
    retry: false,
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      await platformApi.syncTwin();
      await qc.invalidateQueries({ queryKey: ["argyron", "twin"] });
      toast({
        tone: "success",
        title: "Topology snapshot rebuild queued",
      });
    } catch (err) {
      toast({
        tone: "error",
        title: "Topology sync failed",
        description:
          err instanceof PlatformApiError ? err.message : "Unable to rebuild topology.",
      });
    } finally {
      setSyncing(false);
    }
  };

  const data = twin.data;
  const snapshots = snapshotsQuery.data ?? [];
  const hasReal = Boolean(data?.data_available && data.nodes.length > 0);
  const filteredNodes = React.useMemo(() => {
    const list = data?.nodes ?? [];
    const needle = nodeSearch.trim().toLowerCase();
    if (!needle) return list;
    return list.filter(
      (n) =>
        n.label.toLowerCase().includes(needle) ||
        n.node_key.toLowerCase().includes(needle) ||
        n.resource_type.toLowerCase().includes(needle) ||
        n.region.toLowerCase().includes(needle)
    );
  }, [data?.nodes, nodeSearch]);

  return (
    <>
      <DomainFoundationShell
        eyebrow="04 · Infrastructure Digital Twin"
        title="Infrastructure Digital Twin"
        description="Live structural model connecting AWS Organizations, regional VPC fabrics, compute meshes, and storage dependencies."
        tabs={TWIN_TABS}
        headerActions={
          <div className="flex flex-wrap items-center gap-2">
            {snapshots.length > 0 ? (
              <select
                aria-label="Select topology snapshot"
                value={selectedSnapshotId}
                onChange={(e) => setSelectedSnapshotId(e.target.value)}
                className="h-9 rounded-xl border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-xs text-white"
              >
                <option value="">Latest Snapshot</option>
                {snapshots.map((snap) => (
                  <option key={snap.id} value={snap.id}>
                    Snapshot v{snap.version} ({snap.node_count} nodes)
                  </option>
                ))}
              </select>
            ) : null}
            {awsConnected ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={syncing}
                onClick={() => void handleSync()}
                className="rounded-xl text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                <span>Rebuild Topology Snapshot</span>
              </Button>
            ) : null}
          </div>
        }
        kpis={[
          {
            label: "Discovered Resources",
            value: hasReal ? String(data?.nodes.length ?? 0) : "—",
            note: hasReal ? `Snapshot v${data?.snapshot?.version}` : "Awaiting AWS connection.",
          },
          {
            label: "Connected Services",
            value: hasReal
              ? String(new Set(data?.nodes.map((n) => n.resource_type)).size)
              : "—",
            note: hasReal ? "Distinct resource tiers" : "No telemetry available.",
          },
          {
            label: "Dependency Links",
            value: hasReal ? String(data?.edges.length ?? 0) : "—",
            note: hasReal ? "Verified relationships" : "Blueprint slots shown",
          },
          {
            label: "Topology Health",
            value: hasReal
              ? data?.nodes.some((n) => n.status === "CRITICAL")
                ? "Attention"
                : "Healthy"
              : "—",
            note: hasReal ? "Security & SRE overlaid" : "Connect AWS account to begin.",
          },
        ]}
        renderTabContent={(tab) => {
          if (!hasReal || !data) return null;
          if (tab.id === "topology-2d") {
            return (
              <div className="p-3">
                <DataTable
                  rows={data.edges}
                  rowKey={(e) => e.id}
                  pageSize={10}
                  columns={[
                    {
                      key: "source",
                      header: "Source Node",
                      sortValue: (e) => e.source_node_key,
                      render: (e) => (
                        <span className="font-mono text-white">{e.source_node_key}</span>
                      ),
                    },
                    {
                      key: "relation",
                      header: "Relation",
                      render: (e) => <span className="font-mono text-[#00D9FF]">{e.relation}</span>,
                    },
                    {
                      key: "target",
                      header: "Target Node",
                      sortValue: (e) => e.target_node_key,
                      render: (e) => (
                        <span className="font-mono text-[#a9cbff]">{e.target_node_key}</span>
                      ),
                    },
                    {
                      key: "version",
                      header: "Snapshot",
                      render: () => (
                        <span className="font-mono text-[#95a6c4]">v{data.snapshot?.version}</span>
                      ),
                    },
                  ]}
                />
              </div>
            );
          }

          return (
            <div className="p-3">
              <DataTable
                rows={filteredNodes}
                rowKey={(n) => n.id}
                pageSize={10}
                searchValue={nodeSearch}
                onSearchChange={setNodeSearch}
                searchPlaceholder="Search node label, key, resource type, region..."
                onRowClick={(n) => setSelectedNode(n)}
                columns={[
                  {
                    key: "label",
                    header: "Node Label",
                    sortValue: (n) => n.label,
                    render: (n) => (
                      <div>
                        <div className="font-semibold text-white">{n.label}</div>
                        <div className="font-mono text-[10.5px] text-[#7e98c4]">{n.node_key}</div>
                      </div>
                    ),
                  },
                  {
                    key: "type",
                    header: "Type / Layer",
                    sortValue: (n) => n.resource_type,
                    render: (n) => (
                      <span className="font-mono text-[#a9cbff]">
                        {n.resource_type} · {n.layer}
                      </span>
                    ),
                  },
                  {
                    key: "region",
                    header: "Region",
                    sortValue: (n) => n.region,
                    render: (n) => <span className="font-mono text-[#95a6c4]">{n.region}</span>,
                  },
                  {
                    key: "status",
                    header: "Health & Trace",
                    render: (n) => (
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono ${
                            n.status === "CRITICAL"
                              ? "text-[#fb7185]"
                              : n.status === "WARNING"
                                ? "text-[#fbbf24]"
                                : "text-[#6ee7b7]"
                          }`}
                        >
                          {n.status}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#9ec5ff]">
                          <GitBranch className="h-3 w-3" />
                          <span>Trace</span>
                        </span>
                      </div>
                    ),
                  },
                ]}
              />
            </div>
          );
        }}
      >
        {() => <UnifiedInfraGraph />}
      </DomainFoundationShell>

      <ModalDialog
        open={Boolean(selectedNode)}
        onClose={() => setSelectedNode(null)}
        title={selectedNode?.label ?? "Node Topology Details"}
        description={
          selectedNode
            ? `${selectedNode.resource_type} · ${selectedNode.region} · Account ${selectedNode.aws_account_id}`
            : undefined
        }
        className="max-w-xl"
      >
        {selectedNode ? (
          <div className="space-y-4 text-xs text-[#a6bad9]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3">
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#00D9FF]">
                  Upstream / Downstream Dependencies
                </div>
                {depsTraceQuery.isLoading ? (
                  <p className="mt-2 text-[#7e98c4]">Tracing dependency graph...</p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    <div>
                      <span className="text-[#7e98c4]">Upstream: </span>
                      <span className="font-mono text-white">
                        {(depsTraceQuery.data?.upstream ?? []).join(", ") || "None"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#7e98c4]">Downstream: </span>
                      <span className="font-mono text-[#a9cbff]">
                        {(depsTraceQuery.data?.downstream ?? []).join(", ") || "None"}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3">
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#fb7185]">
                  Blast-Radius Impact
                </div>
                {blastTraceQuery.isLoading ? (
                  <p className="mt-2 text-[#7e98c4]">Calculating blast radius...</p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    <div className="font-mono text-white">
                      {blastTraceQuery.data?.impact_count ?? 0} impacted workload(s)
                    </div>
                    <div className="font-mono text-[11px] text-[#fda4af]">
                      {(blastTraceQuery.data?.impacted_node_keys ?? []).join(", ") || "Isolated"}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#040917] p-3">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                Node Metadata ({selectedNode.node_key})
              </div>
              <pre className="max-h-44 overflow-auto font-mono text-[11px] text-[#a9cbff]">
                {JSON.stringify(selectedNode.metadata_json, null, 2)}
              </pre>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </>
  );
}
