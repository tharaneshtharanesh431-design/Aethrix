"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CloudOff, RefreshCw, ShieldCheck, SlidersHorizontal } from "lucide-react";
import {
  AwsDisconnectedBanner,
  DomainSummaryCard,
} from "@/components/dashboard/dashboard-primitives";
import { ActivityTimelinePanel } from "@/components/intelligence/activity-timeline-panel";
import { AiInvestigatorPanel } from "@/components/intelligence/ai-investigator-panel";
import { DependencyPropagationPanel } from "@/components/visualizations/dependency-propagation-panel";
import { FinancialTelemetryLens } from "@/components/visualizations/financial-telemetry-lens";
import { SecurityBlastExplorer } from "@/components/visualizations/security-blast-explorer";
import { UnifiedInfraGraph } from "@/components/visualizations/unified-infra-graph";
import { Button } from "@/components/ui/button";
import { DOMAIN_SUMMARY_CARDS } from "@/lib/api/dashboard-data";
import {
  useAwsConnectionState,
  useCurrentOrganization,
  useFinOpsOverview,
  useInvalidatePlatformQueries,
  useInvestigatorStatus,
  useSecurityOverview,
  useSreOverview,
  useTwinTopology,
} from "@/lib/api/use-platform-data";
import { useAuthenticatedSession } from "@/lib/auth/session-context";
import {
  DEFAULT_WORKSPACES,
  useDashboardStore,
} from "@/stores/dashboard-store";
import type {
  DashboardRegionFilter,
  DashboardTimeframe,
  DomainSummarySpec,
} from "@/types/dashboard";

export default function DashboardOverviewPage() {
  const shouldReduceMotion = useReducedMotion();
  const { refreshSession } = useAuthenticatedSession();
  const selectedWorkspaceId = useDashboardStore((s) => s.selectedWorkspaceId);
  const timeframe = useDashboardStore((s) => s.timeframe);
  const setTimeframe = useDashboardStore((s) => s.setTimeframe);
  const regionFilter = useDashboardStore((s) => s.regionFilter);
  const setRegionFilter = useDashboardStore((s) => s.setRegionFilter);
  const setAwsConnectModalOpen = useDashboardStore(
    (s) => s.setAwsConnectModalOpen
  );

  const orgQuery = useCurrentOrganization();
  const { awsConnected, connectedAccounts } = useAwsConnectionState();
  const days = timeframe === "24h" ? 1 : timeframe === "7d" ? 7 : timeframe === "90d" ? 90 : 30;
  const finops = useFinOpsOverview(days);
  const security = useSecurityOverview();
  const sre = useSreOverview();
  const twin = useTwinTopology();
  const invStatus = useInvestigatorStatus();
  const invalidateAll = useInvalidatePlatformQueries();

  const [refreshing, setRefreshing] = React.useState(false);

  const workspace =
    orgQuery.data?.workspaces.find((w) => w.id === selectedWorkspaceId) ??
    orgQuery.data?.workspaces[0] ??
    DEFAULT_WORKSPACES.find((w) => w.id === selectedWorkspaceId) ??
    DEFAULT_WORKSPACES[0];

  const domainCards: DomainSummarySpec[] = React.useMemo(() => {
    return DOMAIN_SUMMARY_CARDS.map((base) => {
      if (base.id === "finops" && finops.data?.data_available) {
        const f = finops.data;
        const spend = f.monthly_spend_usd ?? f.total_spend_usd;
        return {
          ...base,
          statusLabel: "Synced (30d window)",
          metrics: [
            {
              label: "Cloud Expenditure",
              value:
                spend !== null
                  ? `$${spend.toLocaleString()}`
                  : "—",
            },
            {
              label: "Est. Savings",
              value:
                f.estimated_monthly_savings_usd !== null
                  ? `$${f.estimated_monthly_savings_usd.toLocaleString()}`
                  : "—",
            },
            {
              label: "Budget Utilization",
              value:
                f.budget_utilization_percent !== null
                  ? `${f.budget_utilization_percent}%`
                  : "—",
            },
            { label: "Cost Anomalies", value: String(f.anomaly_count) },
          ],
          trendSeries:
            f.daily_trend.length >= 2
              ? f.daily_trend.slice(-7).map((d) => d.unblended_cost_usd)
              : base.trendSeries,
        };
      }
      if (base.id === "security" && security.data?.aws_connected) {
        const s = security.data;
        return {
          ...base,
          statusLabel: `${s.open_findings_count} open finding(s)`,
          metrics: [
            {
              label: "Security Posture",
              value: s.posture_score !== null ? `${s.posture_score}/100` : "—",
            },
            { label: "Critical Findings", value: String(s.critical_count) },
            { label: "High-Risk Resources", value: String(s.high_count) },
            {
              label: "Assessment State",
              value: s.assessed_resources_count > 0 ? "Active" : "Queued",
            },
          ],
        };
      }
      if (base.id === "reliability" && sre.data?.aws_connected) {
        const r = sre.data;
        return {
          ...base,
          statusLabel: r.data_available
            ? `${r.active_alarms_count} firing alarm(s)`
            : "Collector ready",
          metrics: [
            {
              label: "Service Health",
              value:
                r.active_alarms_count > 0
                  ? "Degraded"
                  : r.data_available
                    ? "Nominal"
                    : "—",
            },
            { label: "Active Incidents", value: String(r.open_incidents_count) },
            {
              label: "Avg CPU",
              value: r.avg_cpu_percent !== null ? `${r.avg_cpu_percent}%` : "—",
            },
            { label: "Alarms Tracked", value: String(r.alarm_count) },
          ],
        };
      }
      if (base.id === "digital-twin" && twin.data?.data_available) {
        const t = twin.data;
        return {
          ...base,
          statusLabel: `Snapshot v${t.snapshot?.version ?? 1}`,
          metrics: [
            { label: "Discovered Resources", value: String(t.nodes.length) },
            {
              label: "Connected Services",
              value: String(
                new Set(t.nodes.map((n) => n.resource_type)).size
              ),
            },
            { label: "Dependency Links", value: String(t.edges.length) },
            {
              label: "Topology Health",
              value: t.nodes.some((n) => n.status === "CRITICAL")
                ? "Attention"
                : "Verified",
            },
          ],
        };
      }
      if (base.id === "investigator" && (awsConnected || (invStatus.data?.evidence_count ?? 0) > 0)) {
        const st = invStatus.data;
        return {
          ...base,
          statusLabel: st?.configured
            ? `Gemini (${st.model})`
            : "API Key Unconfigured",
          metrics: [
            {
              label: "Indexed Evidence",
              value: String(st?.evidence_count ?? 0),
            },
            {
              label: "Detected Anomalies",
              value: String(finops.data?.anomaly_count ?? 0),
            },
            {
              label: "AI Provider",
              value: st?.configured ? "Ready" : "Unconfigured",
            },
            {
              label: "Open Actions",
              value: String(finops.data?.open_recommendations_count ?? 0),
            },
          ],
        };
      }
      return base;
    });
  }, [awsConnected, finops.data, invStatus.data, security.data, sre.data, twin.data]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshSession(), invalidateAll()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      {/* Dashboard Header */}
      <motion.header
        initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col justify-between gap-4 border-b border-[#84b3ff]/14 pb-5 xl:flex-row xl:items-end"
      >
        <div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#8db2ee]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00D9FF] shadow-[0_0_8px_#00D9FF]" />
            <span>{workspace.name}</span>
            <span className="text-[#4a628d]">·</span>
            {awsConnected ? (
              <span className="text-[#6ee7b7] inline-flex items-center gap-1">
                <ShieldCheck className="h-3 w-3 text-[#34d399]" />
                AWS CONNECTION STATUS: CONNECTED ({connectedAccounts.length})
              </span>
            ) : (
              <span className="text-[#fde68a] inline-flex items-center gap-1">
                <CloudOff className="h-3 w-3 text-[#fbbf24]" />
                AWS CONNECTION STATUS: NOT CONNECTED
              </span>
            )}
          </div>

          <h1 className="mt-2 font-display text-2xl font-semibold tracking-[-0.025em] text-[#F2F7FA] sm:text-3xl">
            Cloud Intelligence Overview
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#95a6c4]">
            Understand your infrastructure. Discover what matters. Act with
            confidence.
          </p>
        </div>

        {/* Filters & Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#84b3ff]/18 bg-[#050b1d]/90 px-2.5 py-1.5 text-xs">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#7ea4df]" />
            <select
              aria-label="Select timeframe filter"
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as DashboardTimeframe)}
              className="bg-transparent font-mono text-xs text-white focus:outline-none cursor-pointer"
            >
              <option value="24h" className="bg-[#050a18]">
                Last 24h
              </option>
              <option value="7d" className="bg-[#050a18]">
                Last 7d
              </option>
              <option value="30d" className="bg-[#050a18]">
                Last 30d
              </option>
              <option value="90d" className="bg-[#050a18]">
                Last 90d
              </option>
            </select>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#84b3ff]/18 bg-[#050b1d]/90 px-2.5 py-1.5 text-xs">
            <select
              aria-label="Filter by AWS region"
              value={regionFilter}
              onChange={(e) =>
                setRegionFilter(e.target.value as DashboardRegionFilter)
              }
              className="bg-transparent font-mono text-xs text-white focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-[#050a18]">
                All Regions
              </option>
              <option value="us-east-1" className="bg-[#050a18]">
                us-east-1
              </option>
              <option value="eu-west-1" className="bg-[#050a18]">
                eu-west-1
              </option>
              <option value="ap-south-1" className="bg-[#050a18]">
                ap-south-1
              </option>
            </select>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={refreshing}
            onClick={handleRefresh}
            className="h-9 rounded-xl text-xs"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setAwsConnectModalOpen(true)}
            className="h-9 rounded-xl text-xs font-semibold"
          >
            Connect AWS Account
          </Button>
        </div>
      </motion.header>

      <AwsDisconnectedBanner compact />

      {/* A. Five Primary Intelligence Summary Cards */}
      <section aria-label="Intelligence Summary Cards">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {domainCards.map((card, index) => (
            <DomainSummaryCard key={card.id} spec={card} index={index} />
          ))}
        </div>
      </section>

      {/* B. Unified Infrastructure Graph */}
      <UnifiedInfraGraph />

      {/* C & D. Financial Telemetry Lens + Security Posture & Blast-Radius Explorer */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <FinancialTelemetryLens />
        <SecurityBlastExplorer />
      </div>

      {/* E. Dependency & Telemetry Propagation */}
      <DependencyPropagationPanel />

      {/* F & G. Intelligence Activity Timeline + AI Investigator Insights */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <ActivityTimelinePanel />
        <AiInvestigatorPanel />
      </div>
    </div>
  );
}
