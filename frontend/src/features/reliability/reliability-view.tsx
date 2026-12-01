"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { ModalDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { DependencyPropagationPanel } from "@/components/visualizations/dependency-propagation-panel";
import {
  DomainFoundationShell,
  type DomainSectionTab,
} from "@/features/shared/domain-section-shell";
import {
  platformApi,
  PlatformApiError,
  type IncidentPublic,
} from "@/lib/api/platform-api";
import { useAwsConnectionState, useSreOverview } from "@/lib/api/use-platform-data";

const SRE_TABS: DomainSectionTab[] = [
  {
    id: "health",
    label: "Service Health & Alarms",
    summary: "Availability SLOs, CloudWatch alarms, and service-level health baselines.",
    columns: ["Alarm Name", "Metric", "Region", "State"],
    emptyMessage: "No telemetry available. Connect AWS CloudWatch or OpenTelemetry collectors.",
    plannedSources: ["CloudWatch", "OpenTelemetry"],
  },
  {
    id: "metrics",
    label: "Metrics Explorer",
    summary: "Latency histograms, error rates, queue depths, and CPU/memory headroom.",
    columns: ["Resource ID", "Metric Name", "Observed Value", "Timestamp"],
    emptyMessage: "Awaiting metric streams from AWS workloads.",
    plannedSources: ["CloudWatch Metrics", "Prometheus"],
  },
  {
    id: "incidents",
    label: "Incident Management",
    summary: "Tracked service degradations with root-cause attribution history.",
    columns: ["Incident Title", "Affected Service", "Severity", "Resolution State"],
    emptyMessage: "Zero incidents tracked while telemetry integration is disconnected.",
    plannedSources: ["Alarm Correlation", "Pager Signals"],
  },
  {
    id: "dependencies",
    label: "Dependency Analysis",
    summary: "Upstream callers and downstream persistence bottlenecks across microservices.",
    columns: ["Caller", "Target", "Protocol", "Relation"],
    emptyMessage: "Connect AWS account to populate live service dependency weights.",
    plannedSources: ["Service Traces", "Digital Twin Edges"],
  },
];

export function ReliabilityView() {
  const { awsConnected } = useAwsConnectionState();
  const ov = useSreOverview();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [syncing, setSyncing] = React.useState(false);
  const [metricSearch, setMetricSearch] = React.useState("");
  const [selectedIncident, setSelectedIncident] =
    React.useState<IncidentPublic | null>(null);

  const incidentsQuery = useQuery({
    queryKey: ["argyron", "sre", "incidents"],
    queryFn: () => platformApi.listSreIncidents(),
    enabled: Boolean(ov.data?.aws_connected),
    retry: false,
  });

  const alarmsQuery = useQuery({
    queryKey: ["argyron", "sre", "alarms"],
    queryFn: () => platformApi.listSreAlarms(),
    enabled: Boolean(ov.data?.aws_connected),
    retry: false,
  });

  const metricsQuery = useQuery({
    queryKey: ["argyron", "sre", "metrics"],
    queryFn: () => platformApi.listSreMetrics({ limit: 100 }),
    enabled: Boolean(ov.data?.aws_connected),
    retry: false,
  });

  const depsQuery = useQuery({
    queryKey: ["argyron", "sre", "dependencies"],
    queryFn: () => platformApi.listSreDependencies(),
    enabled: Boolean(ov.data?.aws_connected),
    retry: false,
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      await platformApi.syncSre();
      await qc.invalidateQueries({ queryKey: ["argyron", "sre"] });
      toast({
        tone: "success",
        title: "SRE telemetry sync queued",
        description: "CloudWatch alarms, metrics, and incident correlation initiated.",
      });
    } catch (err) {
      toast({
        tone: "error",
        title: "SRE sync failed",
        description:
          err instanceof PlatformApiError ? err.message : "Unable to start SRE telemetry sync.",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleIncidentStatus = async (
    id: string,
    status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED"
  ) => {
    try {
      const updated = await platformApi.updateSreIncidentStatus(id, status);
      await qc.invalidateQueries({ queryKey: ["argyron", "sre"] });
      setSelectedIncident((prev) => (prev?.id === id ? updated : prev));
      toast({
        tone: "success",
        title: `Incident updated to ${status}`,
      });
    } catch (err) {
      toast({
        tone: "error",
        title: "Incident update failed",
        description:
          err instanceof PlatformApiError ? err.message : "Unable to update incident.",
      });
    }
  };

  const data = ov.data;
  const incidents = incidentsQuery.data ?? [];
  const alarms = alarmsQuery.data ?? [];
  const deps = depsQuery.data ?? [];
  const metrics = React.useMemo(() => {
    const raw = (metricsQuery.data ?? data?.latest_metrics ?? []) as Array<{
      id: string;
      resource_id: string;
      region: string;
      namespace: string;
      metric_name: string;
      value: number;
      unit: string;
      collected_at: string;
    }>;
    const needle = metricSearch.trim().toLowerCase();
    if (!needle) return raw;
    return raw.filter(
      (m) =>
        m.resource_id.toLowerCase().includes(needle) ||
        m.metric_name.toLowerCase().includes(needle) ||
        m.namespace.toLowerCase().includes(needle)
    );
  }, [data?.latest_metrics, metricSearch, metricsQuery.data]);

  return (
    <>
      <DomainFoundationShell
        eyebrow="03 · SRE & Reliability"
        title="SRE & Reliability Intelligence"
        description="Unify service health, latency envelopes, logs, and dependency propagation to isolate probable failure origins fast."
        tabs={SRE_TABS}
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
              <span>Sync CloudWatch Telemetry</span>
            </Button>
          ) : null
        }
        kpis={[
          {
            label: "Service Health",
            value: data?.data_available
              ? data.active_alarms_count > 0
                ? "Degraded"
                : "Nominal"
              : "—",
            note: data?.data_available
              ? `${data.active_alarms_count} firing alarm(s)`
              : "Awaiting AWS connection.",
          },
          {
            label: "Active Incidents",
            value: data?.aws_connected ? String(data.open_incidents_count) : "—",
            note: data?.aws_connected ? "Correlated signals" : "No telemetry available.",
          },
          {
            label: "Average CPU",
            value:
              data?.aws_connected && data.avg_cpu_percent != null
                ? `${data.avg_cpu_percent}%`
                : "—",
            note: "Real CloudWatch datapoints",
          },
          {
            label: "Metric Datapoints",
            value: data?.aws_connected ? String(data.metrics_datapoints_count) : "0",
            note: data?.aws_connected ? `${data.dependency_count} dependencies` : "Collectors not provisioned",
          },
        ]}
        renderTabContent={(tab) => {
          if (tab.id === "health" && alarms.length > 0) {
            return (
              <div className="p-3">
                <DataTable
                  rows={alarms}
                  rowKey={(a) => a.id}
                  pageSize={10}
                  columns={[
                    {
                      key: "name",
                      header: "Alarm Name",
                      sortValue: (a) => a.alarm_name,
                      render: (a) => (
                        <div>
                          <div className="font-semibold text-white">{a.alarm_name}</div>
                          <div className="text-[11px] text-[#7e98c4]">{a.state_reason || "—"}</div>
                        </div>
                      ),
                    },
                    {
                      key: "metric",
                      header: "Metric",
                      render: (a) => (
                        <span className="font-mono text-[#a9cbff]">
                          {a.namespace || "AWS"} / {a.metric_name || "—"}
                        </span>
                      ),
                    },
                    {
                      key: "region",
                      header: "Region",
                      render: (a) => <span className="font-mono text-[#95a6c4]">{a.region}</span>,
                    },
                    {
                      key: "state",
                      header: "State",
                      sortValue: (a) => a.state_value,
                      render: (a) => (
                        <span
                          className={`font-mono ${
                            a.state_value === "ALARM"
                              ? "text-[#fb7185]"
                              : a.state_value === "INSUFFICIENT_DATA"
                                ? "text-[#fbbf24]"
                                : "text-[#6ee7b7]"
                          }`}
                        >
                          {a.state_value}
                        </span>
                      ),
                    },
                  ]}
                />
              </div>
            );
          }

          if (tab.id === "metrics" && (metrics.length > 0 || metricSearch)) {
            return (
              <div className="p-3">
                <DataTable
                  rows={metrics}
                  rowKey={(m) => m.id}
                  pageSize={10}
                  searchValue={metricSearch}
                  onSearchChange={setMetricSearch}
                  searchPlaceholder="Filter by resource ID or metric name..."
                  columns={[
                    {
                      key: "resource",
                      header: "Resource ID",
                      sortValue: (m) => m.resource_id,
                      render: (m) => <span className="font-mono text-white">{m.resource_id}</span>,
                    },
                    {
                      key: "metric",
                      header: "Namespace / Metric",
                      sortValue: (m) => m.metric_name,
                      render: (m) => (
                        <span className="font-mono text-[#a9cbff]">
                          {m.namespace} / {m.metric_name}
                        </span>
                      ),
                    },
                    {
                      key: "value",
                      header: "Observed Value",
                      sortValue: (m) => m.value,
                      render: (m) => (
                        <span className="font-mono text-[#00D9FF]">
                          {m.value.toFixed(2)} {m.unit}
                        </span>
                      ),
                    },
                    {
                      key: "ts",
                      header: "Collected At",
                      sortValue: (m) => m.collected_at,
                      render: (m) => (
                        <span className="font-mono text-[#7e98c4]">
                          {new Date(m.collected_at).toLocaleString()}
                        </span>
                      ),
                    },
                  ]}
                />
              </div>
            );
          }

          if (tab.id === "dependencies" && deps.length > 0) {
            return (
              <div className="p-3">
                <DataTable
                  rows={deps}
                  rowKey={(d) => d.id}
                  pageSize={10}
                  columns={[
                    {
                      key: "source",
                      header: "Caller Service",
                      sortValue: (d) => d.source_service,
                      render: (d) => (
                        <span className="font-semibold text-white">{d.source_service}</span>
                      ),
                    },
                    {
                      key: "target",
                      header: "Target Service",
                      sortValue: (d) => d.target_service,
                      render: (d) => (
                        <span className="font-semibold text-[#a9cbff]">{d.target_service}</span>
                      ),
                    },
                    {
                      key: "protocol",
                      header: "Protocol",
                      render: (d) => <span className="font-mono text-[#00D9FF]">{d.protocol}</span>,
                    },
                    {
                      key: "type",
                      header: "Relation",
                      render: (d) => (
                        <span className="font-mono text-[#95a6c4]">{d.dependency_type}</span>
                      ),
                    },
                  ]}
                />
              </div>
            );
          }

          if (incidents.length > 0) {
            return (
              <div className="p-3">
                <DataTable
                  rows={incidents}
                  rowKey={(inc) => inc.id}
                  pageSize={8}
                  onRowClick={(inc) => setSelectedIncident(inc)}
                  columns={[
                    {
                      key: "title",
                      header: "Incident",
                      sortValue: (inc) => inc.title,
                      render: (inc) => (
                        <div>
                          <div className="font-semibold text-white">{inc.title}</div>
                          <div className="text-[11px] text-[#7e98c4]">
                            Started {new Date(inc.started_at).toLocaleString()}
                          </div>
                        </div>
                      ),
                    },
                    {
                      key: "service",
                      header: "Affected Service",
                      sortValue: (inc) => inc.affected_service,
                      render: (inc) => (
                        <span className="font-mono text-[#a9cbff]">{inc.affected_service}</span>
                      ),
                    },
                    {
                      key: "severity",
                      header: "Severity",
                      render: (inc) => <span className="font-mono text-[#fb7185]">{inc.severity}</span>,
                    },
                    {
                      key: "status",
                      header: "Resolution State",
                      render: (inc) => (
                        <div
                          className="flex flex-wrap items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="font-mono text-[#00D9FF]">{inc.status}</span>
                          {inc.status !== "RESOLVED" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => void handleIncidentStatus(inc.id, "RESOLVED")}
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
          }

          return null;
        }}
      >
        {() => <DependencyPropagationPanel />}
      </DomainFoundationShell>

      <ModalDialog
        open={Boolean(selectedIncident)}
        onClose={() => setSelectedIncident(null)}
        title={selectedIncident?.title ?? "Incident Details"}
        description={
          selectedIncident
            ? `${selectedIncident.affected_service}${
                selectedIncident.affected_resource_id
                  ? ` · ${selectedIncident.affected_resource_id}`
                  : ""
              }`
            : undefined
        }
        className="max-w-xl"
      >
        {selectedIncident ? (
          <div className="space-y-4 text-xs text-[#a6bad9]">
            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3.5 space-y-2">
              <div className="flex justify-between font-mono text-[11px]">
                <span className="text-[#fb7185]">Severity: {selectedIncident.severity}</span>
                <span className="text-[#00D9FF]">State: {selectedIncident.status}</span>
              </div>
              <p className="leading-relaxed text-[#dbeafe]">
                {selectedIncident.root_cause_summary}
              </p>
            </div>

            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#040917] p-3">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                Correlation Evidence
              </div>
              <pre className="max-h-44 overflow-auto font-mono text-[11px] text-[#a9cbff]">
                {JSON.stringify(selectedIncident.correlation_evidence, null, 2)}
              </pre>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              {(["OPEN", "ACKNOWLEDGED", "RESOLVED"] as const).map((st) => (
                <Button
                  key={st}
                  type="button"
                  size="sm"
                  variant={selectedIncident.status === st ? "default" : "secondary"}
                  disabled={selectedIncident.status === st}
                  onClick={() => void handleIncidentStatus(selectedIncident.id, st)}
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
