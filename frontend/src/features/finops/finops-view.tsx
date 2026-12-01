"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { ModalDialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { FinancialTelemetryLens } from "@/components/visualizations/financial-telemetry-lens";
import {
  DomainFoundationShell,
  type DomainSectionTab,
} from "@/features/shared/domain-section-shell";
import {
  platformApi,
  PlatformApiError,
  type OptimizationRecommendationPublic,
} from "@/lib/api/platform-api";
import { useAwsConnectionState, useFinOpsOverview } from "@/lib/api/use-platform-data";

const FINOPS_TABS: DomainSectionTab[] = [
  {
    id: "overview",
    label: "Cost Overview",
    summary: "Unified monthly spend, amortized commitments, and account/region rollup.",
    columns: ["Dimension", "Spend (USD)", "Share %", "Window"],
    emptyMessage:
      "Awaiting AWS connection. Connect AWS account to begin ingesting Cost & Usage Reports (CUR).",
    plannedSources: ["AWS CUR", "AWS Budgets"],
  },
  {
    id: "explorer",
    label: "Cost Explorer",
    summary: "Granular service, AWS account, and regional expenditure slicing.",
    columns: ["Group Key", "Spend (USD)", "Portfolio Share", "Scope"],
    emptyMessage: "No telemetry available for service/account/region exploration yet.",
    plannedSources: ["Cost Explorer API", "Cost Allocation Tags"],
  },
  {
    id: "allocation",
    label: "Budgets & Allocation",
    summary: "Track configured AWS Budgets, spend thresholds, and tag-level allocation.",
    columns: ["Budget Name", "Limit (USD)", "Actual Spend", "Forecast"],
    emptyMessage: "Connect AWS account to inspect AWS Budgets and tag-based allocation.",
    plannedSources: ["AWS Budgets", "Cost Allocation Tags"],
  },
  {
    id: "forecasting",
    label: "Cost Forecasting",
    summary: "Rolling 30-day spend projections derived from historical daily spend.",
    columns: ["Date", "Projected Daily (USD)", "Range", "Method"],
    emptyMessage: "Historical billing windows required before generating forecasts.",
    plannedSources: ["CUR History", "Scikit-learn OLS Regression"],
  },
  {
    id: "anomalies",
    label: "Anomaly Detection",
    summary: "Automated variance attribution tied directly to rolling z-score deviation.",
    columns: ["Service / Region", "Date", "Actual vs Expected", "Severity"],
    emptyMessage: "Zero anomalies reported because no billing data has been ingested.",
    plannedSources: ["Cost Anomaly Detection", "Z-Score Engine"],
  },
  {
    id: "recommendations",
    label: "Optimization Recommendations",
    summary: "Human-reviewed right-sizing, idle cleanup, and storage tier guidance.",
    columns: ["Target Resource", "Category", "Est. Savings", "Status"],
    emptyMessage: "Awaiting live utilization metrics before issuing recommendations.",
    plannedSources: ["Compute Optimizer", "EBS / EC2 Discovery"],
  },
];

export function FinOpsView() {
  const { awsConnected } = useAwsConnectionState();
  const ov = useFinOpsOverview(30);
  const qc = useQueryClient();
  const { toast } = useToast();
  const [syncing, setSyncing] = React.useState(false);
  const [breakdownScope, setBreakdownScope] = React.useState<"service" | "account" | "region">("service");
  const [recSearch, setRecSearch] = React.useState("");
  const [recStatusFilter, setRecStatusFilter] = React.useState("");
  const [selectedRec, setSelectedRec] =
    React.useState<OptimizationRecommendationPublic | null>(null);

  const anomaliesQuery = useQuery({
    queryKey: ["argyron", "finops", "anomalies"],
    queryFn: () => platformApi.listFinOpsAnomalies(),
    enabled: Boolean(ov.data?.data_available),
    retry: false,
  });

  const budgetsQuery = useQuery({
    queryKey: ["argyron", "finops", "budgets"],
    queryFn: () => platformApi.listFinOpsBudgets(),
    enabled: awsConnected || Boolean(ov.data?.data_available),
    retry: false,
  });

  const recsQuery = useQuery({
    queryKey: ["argyron", "finops", "recommendations"],
    queryFn: () => platformApi.listFinOpsRecommendations(),
    enabled: awsConnected || Boolean(ov.data?.data_available),
    retry: false,
  });

  const forecastQuery = useQuery({
    queryKey: ["argyron", "finops", "forecast"],
    queryFn: () => platformApi.getFinOpsForecast(),
    enabled: Boolean(ov.data?.data_available),
    retry: false,
  });

  const handleSync = async () => {
    setSyncing(true);
    try {
      await platformApi.syncFinOps();
      await qc.invalidateQueries({ queryKey: ["argyron", "finops"] });
      toast({
        tone: "success",
        title: "FinOps sync queued",
        description: "Cost Explorer, budgets, and optimization checks dispatched.",
      });
    } catch (err) {
      toast({
        tone: "error",
        title: "FinOps sync failed",
        description:
          err instanceof PlatformApiError ? err.message : "Unable to queue FinOps sync.",
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleRecStatus = async (
    id: string,
    status: "OPEN" | "REVIEWED" | "DISMISSED"
  ) => {
    try {
      const updated = await platformApi.updateFinOpsRecommendation(id, status);
      await qc.invalidateQueries({ queryKey: ["argyron", "finops"] });
      setSelectedRec((prev) => (prev?.id === id ? updated : prev));
      toast({
        tone: "success",
        title: `Recommendation marked ${status}`,
      });
    } catch (err) {
      toast({
        tone: "error",
        title: "Update failed",
        description:
          err instanceof PlatformApiError ? err.message : "Unable to update recommendation.",
      });
    }
  };

  const data = ov.data;
  const hasReal = Boolean(data?.data_available);
  const spendValue = data?.monthly_spend_usd ?? data?.total_spend_usd;

  const filteredRecs = React.useMemo(() => {
    const needle = recSearch.trim().toLowerCase();
    return (recsQuery.data ?? []).filter((r) => {
      if (recStatusFilter && r.status !== recStatusFilter) return false;
      if (!needle) return true;
      return (
        r.resource_ref.toLowerCase().includes(needle) ||
        r.finding.toLowerCase().includes(needle) ||
        r.category.toLowerCase().includes(needle)
      );
    });
  }, [recSearch, recStatusFilter, recsQuery.data]);

  const breakdownRows = React.useMemo(() => {
    if (!data) return [];
    if (breakdownScope === "account") return data.account_breakdown ?? [];
    if (breakdownScope === "region") return data.region_breakdown ?? [];
    return data.service_breakdown ?? [];
  }, [breakdownScope, data]);

  return (
    <>
      <DomainFoundationShell
        eyebrow="01 · FinOps Intelligence"
        title="FinOps Intelligence"
        description="Connect cloud financial spend directly to workload topology, regional data transfer, and human-reviewed optimization opportunities."
        tabs={FINOPS_TABS}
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
              <span>Sync Cost Explorer</span>
            </Button>
          ) : null
        }
        kpis={[
          {
            label: "Current Period Spend",
            value: hasReal && spendValue != null ? `$${spendValue.toLocaleString()}` : "—",
            note: hasReal ? "30d billing window" : "Awaiting AWS connection.",
          },
          {
            label: "Budget Utilization",
            value:
              hasReal && data?.budget_utilization_percent != null
                ? `${data.budget_utilization_percent}%`
                : "—",
            note: hasReal ? "AWS Budgets tracking" : "No telemetry available.",
          },
          {
            label: "Detected Cost Anomalies",
            value: hasReal ? String(data?.anomaly_count ?? 0) : "—",
            note: hasReal ? "Rolling z-score checks" : "Connect AWS account to begin.",
          },
          {
            label: "Pending Recommendations",
            value: awsConnected ? String(data?.open_recommendations_count ?? 0) : "—",
            note: "Human-reviewed queue",
          },
        ]}
        renderTabContent={(tab) => {
          if (tab.id === "allocation" && (budgetsQuery.data ?? []).length > 0) {
            return (
              <div className="p-3">
                <DataTable
                  rows={budgetsQuery.data ?? []}
                  rowKey={(b) => b.id}
                  pageSize={8}
                  columns={[
                    {
                      key: "name",
                      header: "Budget Name",
                      sortValue: (b) => b.budget_name,
                      render: (b) => (
                        <span className="font-semibold text-white">{b.budget_name}</span>
                      ),
                    },
                    {
                      key: "limit",
                      header: "Limit",
                      sortValue: (b) => b.limit_amount,
                      render: (b) => (
                        <span className="font-mono text-[#a9cbff]">
                          ${b.limit_amount.toFixed(2)} {b.currency}
                        </span>
                      ),
                    },
                    {
                      key: "actual",
                      header: "Actual Spend",
                      sortValue: (b) => b.actual_spend,
                      render: (b) => (
                        <span className="font-mono text-[#00D9FF]">
                          ${b.actual_spend.toFixed(2)}
                        </span>
                      ),
                    },
                    {
                      key: "forecast",
                      header: "Forecast",
                      render: (b) => (
                        <span className="font-mono text-[#6ee7b7]">
                          {b.forecasted_spend != null
                            ? `$${b.forecasted_spend.toFixed(2)}`
                            : "—"}
                        </span>
                      ),
                    },
                  ]}
                />
              </div>
            );
          }

          if (tab.id === "anomalies" && (anomaliesQuery.data ?? []).length > 0) {
            return (
              <div className="p-3">
                <DataTable
                  rows={anomaliesQuery.data ?? []}
                  rowKey={(a) => a.id}
                  pageSize={8}
                  columns={[
                    {
                      key: "service",
                      header: "Service / Region",
                      sortValue: (a) => a.service,
                      render: (a) => (
                        <span className="font-semibold text-white">
                          {a.service} · {a.region}
                        </span>
                      ),
                    },
                    {
                      key: "date",
                      header: "Date",
                      sortValue: (a) => a.anomaly_date,
                      render: (a) => (
                        <span className="font-mono text-[#a9cbff]">{a.anomaly_date}</span>
                      ),
                    },
                    {
                      key: "impact",
                      header: "Actual vs Expected",
                      sortValue: (a) => a.impact_usd,
                      render: (a) => (
                        <span className="font-mono text-[#fde68a]">
                          ${a.actual_cost.toFixed(2)} vs ${a.expected_cost.toFixed(2)} (+$
                          {a.impact_usd.toFixed(2)})
                        </span>
                      ),
                    },
                    {
                      key: "severity",
                      header: "Severity / Conf.",
                      render: (a) => (
                        <span className="font-mono text-[#fb7185]">
                          {a.severity} ({Math.round(a.confidence * 100)}%)
                        </span>
                      ),
                    },
                  ]}
                />
              </div>
            );
          }

          if (tab.id === "recommendations" && (recsQuery.data ?? []).length > 0) {
            return (
              <div className="p-3">
                <DataTable
                  rows={filteredRecs}
                  rowKey={(r) => r.id}
                  searchValue={recSearch}
                  onSearchChange={setRecSearch}
                  searchPlaceholder="Search resource or finding..."
                  onRowClick={(rec) => setSelectedRec(rec)}
                  filterSlot={
                    <select
                      value={recStatusFilter}
                      onChange={(e) => setRecStatusFilter(e.target.value)}
                      className="h-9 rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-2.5 font-mono text-xs text-white"
                    >
                      <option value="">All Statuses</option>
                      <option value="OPEN">OPEN</option>
                      <option value="REVIEWED">REVIEWED</option>
                      <option value="DISMISSED">DISMISSED</option>
                    </select>
                  }
                  columns={[
                    {
                      key: "finding",
                      header: "Target & Finding",
                      sortValue: (r) => r.resource_ref,
                      render: (r) => (
                        <div>
                          <div className="font-semibold text-white">{r.resource_ref}</div>
                          <div className="text-[11px] text-[#8ea5ce]">{r.finding}</div>
                        </div>
                      ),
                    },
                    {
                      key: "category",
                      header: "Category",
                      sortValue: (r) => r.category,
                      render: (r) => <span className="text-[#95a6c4]">{r.category}</span>,
                    },
                    {
                      key: "savings",
                      header: "Est. Savings",
                      sortValue: (r) => r.estimated_monthly_savings_usd ?? 0,
                      render: (r) => (
                        <span className="font-mono text-[#6ee7b7]">
                          {r.estimated_monthly_savings_usd != null
                            ? `~$${r.estimated_monthly_savings_usd.toFixed(2)}/mo`
                            : "Unestimated"}
                        </span>
                      ),
                    },
                    {
                      key: "status",
                      header: "Review",
                      render: (r) => (
                        <div
                          className="flex items-center gap-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span className="font-mono text-[#00D9FF]">{r.status}</span>
                          {r.status === "OPEN" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => void handleRecStatus(r.id, "REVIEWED")}
                              className="h-7 rounded-lg px-2 text-[10px]"
                            >
                              Mark Reviewed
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

          if (tab.id === "forecasting" && (forecastQuery.data?.points ?? []).length > 0) {
            return (
              <div className="p-3">
                <DataTable
                  rows={forecastQuery.data?.points ?? []}
                  rowKey={(pt) => pt.date}
                  pageSize={10}
                  columns={[
                    {
                      key: "date",
                      header: "Date",
                      sortValue: (pt) => pt.date,
                      render: (pt) => <span className="font-mono text-white">{pt.date}</span>,
                    },
                    {
                      key: "projected",
                      header: "Projected Spend",
                      sortValue: (pt) => pt.projected_usd,
                      render: (pt) => (
                        <span className="font-mono text-[#00D9FF]">
                          ${pt.projected_usd.toFixed(2)}
                        </span>
                      ),
                    },
                    {
                      key: "band",
                      header: "Lower – Upper Band",
                      render: (pt) => (
                        <span className="font-mono text-[#a9cbff]">
                          ${pt.lower_bound_usd.toFixed(2)} – ${pt.upper_bound_usd.toFixed(2)}
                        </span>
                      ),
                    },
                    {
                      key: "method",
                      header: "Method",
                      render: () => (
                        <span className="text-[#95a6c4]">{forecastQuery.data?.method}</span>
                      ),
                    },
                  ]}
                />
              </div>
            );
          }

          if (hasReal && breakdownRows.length > 0) {
            return (
              <div className="space-y-3 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#7e98c4]">
                    Cost Breakdown Dimension
                  </span>
                  <div className="flex gap-1 rounded-xl border border-[#84b3ff]/18 bg-[#050b1d] p-1">
                    {(["service", "account", "region"] as const).map((dim) => (
                      <button
                        key={dim}
                        type="button"
                        onClick={() => setBreakdownScope(dim)}
                        className={`rounded-lg px-2.5 py-1 font-mono text-[10.5px] uppercase cursor-pointer ${
                          breakdownScope === dim
                            ? "bg-[#122552] text-white"
                            : "text-[#8fa5cb] hover:text-white"
                        }`}
                      >
                        {dim}
                      </button>
                    ))}
                  </div>
                </div>
                <DataTable
                  rows={breakdownRows}
                  rowKey={(s) => s.key}
                  pageSize={10}
                  columns={[
                    {
                      key: "key",
                      header: "Dimension Key",
                      sortValue: (s) => s.key,
                      render: (s) => <span className="font-semibold text-white">{s.key}</span>,
                    },
                    {
                      key: "cost",
                      header: "Unblended Cost",
                      sortValue: (s) => s.unblended_cost_usd,
                      render: (s) => (
                        <span className="font-mono text-[#00D9FF]">
                          ${s.unblended_cost_usd.toLocaleString()}
                        </span>
                      ),
                    },
                    {
                      key: "share",
                      header: "Portfolio Share",
                      sortValue: (s) => s.share_percent,
                      render: (s) => (
                        <span className="font-mono text-[#a9cbff]">{s.share_percent}%</span>
                      ),
                    },
                    {
                      key: "source",
                      header: "Scope",
                      render: () => (
                        <span className="font-mono text-[#6ee7b7]">
                          {breakdownScope.toUpperCase()} CUR
                        </span>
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
        {() => <FinancialTelemetryLens />}
      </DomainFoundationShell>

      <ModalDialog
        open={Boolean(selectedRec)}
        onClose={() => setSelectedRec(null)}
        title="Optimization Recommendation Details"
        description={selectedRec?.resource_ref}
        className="max-w-xl"
      >
        {selectedRec ? (
          <div className="space-y-4 text-xs text-[#a6bad9]">
            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-white">{selectedRec.finding}</span>
                <span className="rounded-full border border-[#00D9FF]/30 bg-[#051a2e] px-2 py-0.5 font-mono text-[10px] text-[#00D9FF]">
                  {selectedRec.status}
                </span>
              </div>
              <p className="leading-relaxed text-[#c5dbff]">
                {selectedRec.recommendation}
              </p>
              <div className="flex flex-wrap gap-3 font-mono text-[11px]">
                <span className="text-[#6ee7b7]">
                  Est. Savings: ~${selectedRec.estimated_monthly_savings_usd.toFixed(2)}/mo
                </span>
                <span className="text-[#fbbf24]">Risk: {selectedRec.risk}</span>
                <span className="text-[#a9cbff]">
                  Confidence: {Math.round(selectedRec.confidence * 100)}%
                </span>
              </div>
              <p className="text-[11px] text-[#7e98c4]">{selectedRec.savings_disclaimer}</p>
            </div>

            <div className="rounded-xl border border-[#84b3ff]/16 bg-[#040917] p-3">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                Observed Evidence Payload
              </div>
              <pre className="max-h-48 overflow-auto font-mono text-[11px] text-[#a9cbff]">
                {JSON.stringify(selectedRec.evidence, null, 2)}
              </pre>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              {(["OPEN", "REVIEWED", "DISMISSED"] as const).map((st) => (
                <Button
                  key={st}
                  type="button"
                  size="sm"
                  variant={selectedRec.status === st ? "default" : "secondary"}
                  disabled={selectedRec.status === st}
                  onClick={() => void handleRecStatus(selectedRec.id, st)}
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
