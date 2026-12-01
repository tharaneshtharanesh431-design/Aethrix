"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Boxes, CheckCircle2, CloudOff, RefreshCw } from "lucide-react";
import {
  AwsDisconnectedBanner,
  DashboardPanel,
  ModulePageHeader,
} from "@/components/dashboard/dashboard-primitives";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { ModalDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { INFRA_BLUEPRINT_NODES } from "@/lib/api/dashboard-data";
import {
  platformApi,
  PlatformApiError,
  type AwsResourcePublic,
} from "@/lib/api/platform-api";
import { useAwsConnectionState } from "@/lib/api/use-platform-data";

function InventoryContent() {
  const searchParams = useSearchParams();
  const initialResourceUuid = searchParams.get("resource")?.trim() || null;
  const { awsConnected } = useAwsConnectionState();
  const qc = useQueryClient();
  const { toast } = useToast();

  const [tab, setTab] = React.useState<"assets" | "runs">("assets");
  const [search, setSearch] = React.useState("");
  const [resourceType, setResourceType] = React.useState("");
  const [regionFilter, setRegionFilter] = React.useState("");
  const [syncing, setSyncing] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [selectedResourceId, setSelectedResourceId] = React.useState<string | null>(
    initialResourceUuid
  );

  const summaryQuery = useQuery({
    queryKey: ["argyron", "inventory", "summary"],
    queryFn: () => platformApi.getInventorySummary(),
    staleTime: 15_000,
    retry: false,
  });

  const resourcesQuery = useQuery({
    queryKey: ["argyron", "inventory", "resources", search, resourceType, regionFilter],
    queryFn: () =>
      platformApi.listInventoryResources({
        search: search || undefined,
        resource_type: resourceType || undefined,
        region: regionFilter || undefined,
        limit: 150,
      }),
    enabled: awsConnected || (summaryQuery.data?.total_resources ?? 0) > 0,
    staleTime: 15_000,
    retry: false,
  });

  const runsQuery = useQuery({
    queryKey: ["argyron", "inventory", "runs"],
    queryFn: () => platformApi.listDiscoveryRuns(25),
    enabled: awsConnected || (summaryQuery.data?.total_resources ?? 0) > 0,
    staleTime: 15_000,
    retry: false,
  });

  const detailQuery = useQuery({
    queryKey: ["argyron", "inventory", "detail", selectedResourceId],
    queryFn: () => platformApi.getInventoryResourceDetail(selectedResourceId!),
    enabled: Boolean(selectedResourceId),
    retry: false,
  });

  const handleSync = async () => {
    setSyncing(true);
    setMessage(null);
    try {
      await platformApi.syncInventory();
      await qc.invalidateQueries({ queryKey: ["argyron", "inventory"] });
      const msg = "AWS multi-region discovery queued and refreshed.";
      setMessage(msg);
      toast({ tone: "success", title: "Discovery sync queued", description: msg });
    } catch (err) {
      const msg =
        err instanceof PlatformApiError ? err.message : "Discovery sync failed.";
      setMessage(msg);
      toast({ tone: "error", title: "Discovery sync failed", description: msg });
    } finally {
      setSyncing(false);
    }
  };

  const items = resourcesQuery.data?.items ?? [];
  const runs = runsQuery.data ?? [];
  const totalCount = summaryQuery.data?.total_resources ?? 0;

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <ModulePageHeader
        eyebrow="Management · Inventory"
        title="Resource Inventory"
        description="Normalized multi-region AWS asset directory across compute, networking, storage, and persistence tiers."
      />

      <AwsDisconnectedBanner compact />

      {message ? (
        <div className="rounded-xl border border-[#00D9FF]/30 bg-[#051a2e]/85 px-4 py-3 text-xs text-[#9ec5ff]">
          {message}
        </div>
      ) : null}

      <DashboardPanel>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#84b3ff]/14 pb-4">
          <div className="flex items-center gap-2.5">
            <Boxes className="h-4 w-4 text-[#00D9FF]" />
            <h2 className="font-display text-base font-semibold text-white">
              {awsConnected && totalCount > 0
                ? "Discovered Cloud Assets"
                : "Target Asset Schema Slots"}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-[#9eb5db]">
              Discovered Assets: {awsConnected ? totalCount : "—"}
            </span>
            {awsConnected ? (
              <div className="flex gap-1 rounded-xl border border-[#84b3ff]/18 bg-[#050b1d] p-1">
                {(["assets", "runs"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[10.5px] uppercase cursor-pointer ${
                      tab === t ? "bg-[#122552] text-white" : "text-[#8fa5cb] hover:text-white"
                    }`}
                  >
                    {t === "assets" ? "Assets" : "Discovery Runs"}
                  </button>
                ))}
              </div>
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
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                />
                <span>Sync Discovery</span>
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-4">
          {tab === "runs" && awsConnected ? (
            <DataTable
              rows={runs}
              rowKey={(r) => r.id}
              pageSize={10}
              emptyState="No discovery runs recorded yet."
              columns={[
                {
                  key: "status",
                  header: "Run Status",
                  sortValue: (r) => r.status,
                  render: (r) => <span className="font-mono text-[#00D9FF]">{r.status}</span>,
                },
                {
                  key: "regions",
                  header: "Regions Scanned",
                  render: (r) => (
                    <span className="font-mono text-[#a9cbff]">
                      {r.regions_scanned.join(", ") || "—"}
                    </span>
                  ),
                },
                {
                  key: "counts",
                  header: "Discovered (+Created / ~Updated / -Removed)",
                  sortValue: (r) => r.resources_discovered,
                  render: (r) => (
                    <span className="font-mono text-white">
                      {r.resources_discovered} (+{r.resources_created} / ~{r.resources_updated} / -
                      {r.resources_removed})
                    </span>
                  ),
                },
                {
                  key: "started",
                  header: "Started At",
                  sortValue: (r) => r.started_at,
                  render: (r) => (
                    <span className="font-mono text-[#7e98c4]">
                      {new Date(r.started_at).toLocaleString()}
                    </span>
                  ),
                },
              ]}
            />
          ) : items.length > 0 || (awsConnected && (search || resourceType || regionFilter)) ? (
            <DataTable<AwsResourcePublic>
              rows={items}
              rowKey={(r) => r.id}
              pageSize={12}
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Search by resource name, ID, or ARN..."
              loading={resourcesQuery.isLoading}
              onRowClick={(res) => setSelectedResourceId(res.id)}
              filterSlot={
                <div className="flex flex-wrap gap-2">
                  <select
                    aria-label="Filter resource type"
                    value={resourceType}
                    onChange={(e) => setResourceType(e.target.value)}
                    className="h-9 rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-xs text-white"
                  >
                    <option value="">All Resource Types</option>
                    {Object.keys(summaryQuery.data?.by_type ?? {}).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter region"
                    value={regionFilter}
                    onChange={(e) => setRegionFilter(e.target.value)}
                    className="h-9 rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-3 font-mono text-xs text-white"
                  >
                    <option value="">All Regions</option>
                    {Object.keys(summaryQuery.data?.by_region ?? {}).map((reg) => (
                      <option key={reg} value={reg}>
                        {reg}
                      </option>
                    ))}
                  </select>
                </div>
              }
              columns={[
                {
                  key: "name",
                  header: "Resource Name / ID",
                  sortValue: (r) => r.resource_name,
                  render: (r) => (
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">
                        {r.resource_name}
                      </div>
                      <div className="truncate font-mono text-[10.5px] text-[#7e98c4]">
                        {r.resource_id}
                      </div>
                    </div>
                  ),
                },
                {
                  key: "type",
                  header: "Type",
                  sortValue: (r) => r.resource_type,
                  render: (r) => (
                    <span className="font-mono text-[#a9cbff]">{r.resource_type}</span>
                  ),
                },
                {
                  key: "region",
                  header: "Region / Account",
                  sortValue: (r) => r.region,
                  render: (r) => (
                    <span className="font-mono text-[#95a6c4]">
                      {r.region} · {r.aws_account_id}
                    </span>
                  ),
                },
                {
                  key: "status",
                  header: "State",
                  sortValue: (r) => r.status,
                  render: (r) => (
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#6ee7b7]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{r.status}</span>
                    </span>
                  ),
                },
              ]}
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90">
              <div className="hidden grid-cols-4 gap-4 border-b border-[#84b3ff]/14 bg-[#07112b]/80 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4] sm:grid">
                <span>Architecture Slot</span>
                <span>AWS Category</span>
                <span>Target Region</span>
                <span>Ingestion State</span>
              </div>
              <div className="divide-y divide-[#84b3ff]/10">
                {INFRA_BLUEPRINT_NODES.map((node) => (
                  <div
                    key={node.id}
                    className="grid grid-cols-1 gap-2 px-4 py-3 text-xs sm:grid-cols-4 sm:items-center"
                  >
                    <span className="font-semibold text-white">
                      {node.label}
                    </span>
                    <span className="text-[#95a6c4]">{node.category}</span>
                    <span className="font-mono text-[#a9cbff]">
                      {node.region}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#fde68a]">
                      <CloudOff className="h-3.5 w-3.5 text-[#fbbf24]" />
                      <span>Awaiting AWS</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </DashboardPanel>

      {/* Resource Detail Modal */}
      <ModalDialog
        open={Boolean(selectedResourceId)}
        onClose={() => setSelectedResourceId(null)}
        title={detailQuery.data?.resource.resource_name ?? "AWS Resource Details"}
        description={
          detailQuery.data?.resource
            ? `${detailQuery.data.resource.resource_type} · ${detailQuery.data.resource.region} · ${detailQuery.data.resource.aws_account_id}`
            : undefined
        }
        className="max-w-2xl"
      >
        {detailQuery.isLoading ? (
          <div className="h-32 animate-pulse rounded-xl bg-[#07112b]" />
        ) : detailQuery.data ? (
          <div className="space-y-4 text-xs text-[#a6bad9]">
            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3 space-y-1.5">
              <div>
                <span className="text-[#7e98c4]">Resource ID: </span>
                <span className="font-mono text-white">
                  {detailQuery.data.resource.resource_id}
                </span>
              </div>
              {detailQuery.data.resource.resource_arn ? (
                <div className="break-all">
                  <span className="text-[#7e98c4]">ARN: </span>
                  <span className="font-mono text-[#a9cbff]">
                    {detailQuery.data.resource.resource_arn}
                  </span>
                </div>
              ) : null}
              <div>
                <span className="text-[#7e98c4]">Last Observed: </span>
                <span className="font-mono text-[#6ee7b7]">
                  {new Date(detailQuery.data.resource.last_observed_at).toLocaleString()}
                </span>
              </div>
            </div>

            {detailQuery.data.relationships.length > 0 ? (
              <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3">
                <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#00D9FF]">
                  Observed Relationships ({detailQuery.data.relationships.length})
                </div>
                <div className="space-y-1 font-mono text-[11px]">
                  {detailQuery.data.relationships.map((rel) => (
                    <div key={rel.id} className="text-[#c5dbff]">
                      {rel.source_resource_id} --[{rel.relation_type}]--&gt;{" "}
                      {rel.target_resource_id}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#040917] p-3">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                Tags &amp; Normalized Configuration
              </div>
              <pre className="max-h-48 overflow-auto font-mono text-[11px] text-[#a9cbff]">
                {JSON.stringify(
                  {
                    tags: detailQuery.data.resource.tags,
                    configuration: detailQuery.data.resource.configuration,
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          </div>
        ) : (
          <div className="text-xs text-[#fda4af]">
            Unable to load resource metadata.
          </div>
        )}
      </ModalDialog>
    </div>
  );
}

export default function InventoryPage() {
  return (
    <React.Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-2xl border border-[#84b3ff]/16 bg-[#071026]/60" />
      }
    >
      <InventoryContent />
    </React.Suspense>
  );
}
