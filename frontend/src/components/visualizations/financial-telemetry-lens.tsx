"use client";

import * as React from "react";
import type { EChartsCoreOption } from "echarts";
import { CloudOff, DollarSign, Sparkles } from "lucide-react";
import { EChartsBox } from "@/components/argyron/echarts-box";
import {
  AnimatedStatValue,
  DashboardPanel,
} from "@/components/dashboard/dashboard-primitives";
import { Button } from "@/components/ui/button";
import { useFinOpsForecast, useFinOpsOverview } from "@/lib/api/use-platform-data";
import { getSimulatedFinOpsPreview } from "@/lib/dev/simulated-telemetry";
import { useDashboardStore } from "@/stores/dashboard-store";
import { cn } from "@/lib/utils";

type FinOpsLensTab = "trend" | "services" | "forecast";

export function FinancialTelemetryLens() {
  const timeframe = useDashboardStore((s) => s.timeframe);
  const devSimulatedMode = useDashboardStore((s) => s.devSimulatedMode);
  const toggleDevSimulatedMode = useDashboardStore(
    (s) => s.toggleDevSimulatedMode
  );
  const setAwsConnectModalOpen = useDashboardStore(
    (s) => s.setAwsConnectModalOpen
  );

  const [tab, setTab] = React.useState<FinOpsLensTab>("trend");
  const isDev = process.env.NODE_ENV === "development";
  const showSimulated = isDev && devSimulatedMode;

  const days =
    timeframe === "24h" ? 1 : timeframe === "7d" ? 7 : timeframe === "90d" ? 90 : 30;
  const ov = useFinOpsOverview(days);
  const fc = useFinOpsForecast();

  const hasRealData = Boolean(ov.data?.data_available);
  const sim = React.useMemo(
    () => getSimulatedFinOpsPreview(timeframe),
    [timeframe]
  );

  const option: EChartsCoreOption = React.useMemo(() => {
    const commonAxisLabel = {
      color: "#7e98c4",
      fontSize: 11,
      fontFamily: "var(--font-mono)",
    };
    const commonSplitLine = {
      lineStyle: { color: "rgba(132, 179, 255, 0.1)", type: "dashed" as const },
    };

    if (hasRealData && ov.data) {
      if (tab === "services") {
        return {
          backgroundColor: "transparent",
          grid: { top: 24, right: 20, bottom: 28, left: 56 },
          tooltip: {
            trigger: "axis",
            backgroundColor: "rgba(6, 13, 30, 0.96)",
            borderColor: "rgba(0, 217, 255, 0.35)",
            textStyle: { color: "#F2F7FA", fontSize: 12 },
          },
          xAxis: {
            type: "category",
            data: ov.data.service_breakdown.slice(0, 8).map((s) => s.key),
            axisLine: { lineStyle: { color: "rgba(132, 179, 255, 0.2)" } },
            axisLabel: commonAxisLabel,
          },
          yAxis: {
            type: "value",
            axisLabel: { ...commonAxisLabel, formatter: "${value}" },
            splitLine: commonSplitLine,
          },
          series: [
            {
              name: "Service Spend (USD)",
              type: "bar",
              barWidth: "46%",
              data: ov.data.service_breakdown.slice(0, 8).map((s) => s.unblended_cost_usd),
              itemStyle: {
                borderRadius: [6, 6, 0, 0],
                color: {
                  type: "linear",
                  x: 0,
                  y: 0,
                  x2: 0,
                  y2: 1,
                  colorStops: [
                    { offset: 0, color: "#00D9FF" },
                    { offset: 1, color: "#3b82f6" },
                  ],
                },
              },
            },
          ],
        };
      }

      if (tab === "forecast" && fc.data?.available && fc.data.points.length > 0) {
        return {
          backgroundColor: "transparent",
          grid: { top: 28, right: 20, bottom: 28, left: 56 },
          tooltip: {
            trigger: "axis",
            backgroundColor: "rgba(6, 13, 30, 0.96)",
            borderColor: "rgba(0, 217, 255, 0.35)",
            textStyle: { color: "#F2F7FA", fontSize: 12 },
          },
          xAxis: {
            type: "category",
            data: fc.data.points.map((p) => p.date),
            axisLine: { lineStyle: { color: "rgba(132, 179, 255, 0.2)" } },
            axisLabel: commonAxisLabel,
          },
          yAxis: {
            type: "value",
            axisLabel: { ...commonAxisLabel, formatter: "${value}" },
            splitLine: commonSplitLine,
          },
          series: [
            {
              name: "30d Projected Spend (USD)",
              type: "line",
              smooth: true,
              data: fc.data.points.map((p) => p.projected_usd),
              itemStyle: { color: "#00D9FF" },
              lineStyle: { color: "#00D9FF", width: 2.5, type: "dashed" },
            },
          ],
        };
      }

      return {
        backgroundColor: "transparent",
        grid: { top: 28, right: 20, bottom: 28, left: 56 },
        tooltip: {
          trigger: "axis",
          backgroundColor: "rgba(6, 13, 30, 0.96)",
          borderColor: "rgba(0, 217, 255, 0.35)",
          textStyle: { color: "#F2F7FA", fontSize: 12 },
        },
        xAxis: {
          type: "category",
          data: ov.data.daily_trend.map((d) => d.date),
          axisLine: { lineStyle: { color: "rgba(132, 179, 255, 0.2)" } },
          axisLabel: commonAxisLabel,
        },
        yAxis: {
          type: "value",
          axisLabel: { ...commonAxisLabel, formatter: "${value}" },
          splitLine: commonSplitLine,
        },
        series: [
          {
            name: "Daily Spend (USD)",
            type: "line",
            smooth: true,
            data: ov.data.daily_trend.map((d) => d.unblended_cost_usd),
            itemStyle: { color: "#00D9FF" },
            lineStyle: { color: "#00D9FF", width: 2.5 },
            areaStyle: {
              color: {
                type: "linear",
                x: 0,
                y: 0,
                x2: 0,
                y2: 1,
                colorStops: [
                  { offset: 0, color: "rgba(0, 217, 255, 0.28)" },
                  { offset: 1, color: "rgba(0, 217, 255, 0.01)" },
                ],
              },
            },
          },
        ],
      };
    }

    if (!showSimulated) {
      return {
        backgroundColor: "transparent",
        grid: { top: 28, right: 20, bottom: 28, left: 42 },
        tooltip: {
          trigger: "axis",
          backgroundColor: "rgba(6, 13, 30, 0.96)",
          borderColor: "rgba(132, 179, 255, 0.25)",
          textStyle: { color: "#F2F7FA", fontSize: 12 },
          formatter: () =>
            "No telemetry available.<br/>Connect AWS account to ingest billing data.",
        },
        xAxis: {
          type: "category",
          data: sim.dates,
          axisLine: { lineStyle: { color: "rgba(132, 179, 255, 0.18)" } },
          axisLabel: commonAxisLabel,
        },
        yAxis: {
          type: "value",
          min: 0,
          max: 100,
          axisLabel: { ...commonAxisLabel, formatter: "—" },
          splitLine: commonSplitLine,
        },
        series: [
          {
            name: "Baseline",
            type: tab === "services" ? "bar" : "line",
            data: [null, null, null, null, null, null, null],
            lineStyle: { color: "rgba(94, 151, 255, 0.35)", type: "dashed" },
          },
        ],
      };
    }

    return {
      backgroundColor: "transparent",
      grid: { top: 28, right: 20, bottom: 28, left: 48 },
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(6, 13, 30, 0.96)",
        borderColor: "rgba(0, 217, 255, 0.35)",
        textStyle: { color: "#F2F7FA", fontSize: 12 },
      },
      xAxis: {
        type: "category",
        data: sim.dates,
        axisLine: { lineStyle: { color: "rgba(132, 179, 255, 0.2)" } },
        axisLabel: commonAxisLabel,
      },
      yAxis: {
        type: "value",
        axisLabel: { ...commonAxisLabel, formatter: "${value}" },
        splitLine: commonSplitLine,
      },
      series: [
        {
          name: "Daily Spend [SIMULATED]",
          type: tab === "services" ? "bar" : "line",
          smooth: true,
          data: sim.dailySpend,
          itemStyle: { color: "#00D9FF" },
          lineStyle: { color: "#00D9FF", width: 2.5 },
        },
      ],
    };
  }, [fc.data, hasRealData, ov.data, showSimulated, sim, tab]);

  const showOverlay = !hasRealData && !showSimulated;

  return (
    <DashboardPanel delay={0.16}>
      <div className="flex flex-col justify-between gap-3 border-b border-[#84b3ff]/14 pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.15em] text-[#00D9FF]">
              <DollarSign className="h-3.5 w-3.5" />
              <span>FinOps Intelligence</span>
            </span>
            {showSimulated && !hasRealData ? (
              <span className="rounded-full border border-[#00D9FF]/35 bg-[#06182c] px-2 py-0.5 font-mono text-[10px] text-[#00D9FF]">
                [MOCK DATA: SIMULATED]
              </span>
            ) : null}
          </div>
          <h2 className="mt-1.5 font-display text-lg font-semibold text-white">
            Financial Telemetry Lens
          </h2>
          <p className="mt-0.5 text-xs text-[#93a7cb]">
            Expenditure trajectories, service cost allocation, budget
            utilization, and anomaly signals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDev && !hasRealData ? (
            <button
              type="button"
              onClick={toggleDevSimulatedMode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#84b3ff]/20 bg-[#050b1d] px-2.5 py-1.5 font-mono text-[10px] text-[#9ec5ff] transition hover:border-[#00D9FF]/45 hover:text-white cursor-pointer"
            >
              <Sparkles className="h-3 w-3 text-[#00D9FF]" />
              <span>
                {showSimulated
                  ? "Exit [MOCK DATA: SIMULATED]"
                  : "Dev Chart Preview"}
              </span>
            </button>
          ) : null}

          <div className="flex items-center gap-1 rounded-xl border border-[#84b3ff]/18 bg-[#050b1d]/90 p-1">
            {(
              [
                { id: "trend", label: "Spend Trend" },
                { id: "services", label: "Services" },
                { id: "forecast", label: "Forecast" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  "whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                  tab === item.id
                    ? "bg-[#122552] text-white"
                    : "text-[#8fa5cb] hover:text-white"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {[
          {
            label: "Period Spend",
            value:
              hasRealData && (ov.data?.monthly_spend_usd ?? ov.data?.total_spend_usd) != null
                ? `$${(ov.data?.monthly_spend_usd ?? ov.data?.total_spend_usd ?? 0).toLocaleString()}`
                : showSimulated
                  ? sim.totalLabel
                  : "—",
          },
          {
            label: "Budget Utilization",
            value:
              hasRealData && ov.data?.budget_utilization_percent != null
                ? `${ov.data.budget_utilization_percent}%`
                : showSimulated
                  ? sim.utilizationLabel
                  : "—",
          },
          {
            label: "Spend Forecast",
            value:
              hasRealData && fc.data?.projected_total_usd != null
                ? `$${fc.data.projected_total_usd.toLocaleString()}`
                : showSimulated
                  ? sim.forecastLabel
                  : "—",
          },
          {
            label: "Cost Anomalies",
            value: hasRealData
              ? String(ov.data?.anomaly_count ?? 0)
              : showSimulated
                ? "0 [SIMULATED]"
                : "—",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-xl border border-[#84b3ff]/14 bg-[#050b1d]/85 px-3 py-2.5"
          >
            <div className="text-[11px] text-[#7e98c4]">{stat.label}</div>
            <div className="mt-1 font-display text-sm font-semibold text-[#F2F7FA]">
              <AnimatedStatValue value={stat.value} />
            </div>
          </div>
        ))}
      </div>

      {/* ECharts Canvas + Honest Disconnected Overlay */}
      <div className="relative mt-4 h-[250px] overflow-hidden rounded-xl border border-[#84b3ff]/16 bg-[#040917]/90 p-2">
        <EChartsBox
          option={option}
          ariaLabel="Financial Telemetry Lens chart"
          className="h-full w-full"
        />

        {showOverlay ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#030612]/58 px-6 text-center backdrop-blur-[2px]">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#fbbf24]/30 bg-[#1a1306]/85 text-[#fbbf24]">
              <CloudOff className="h-4 w-4" />
            </div>
            <div className="mt-3 font-display text-sm font-semibold text-white">
              No telemetry available.
            </div>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-[#9cb1d4]">
              Awaiting AWS connection. Connect AWS account to begin ingesting
              Cost &amp; Usage Reports, service distribution, and anomaly
              forecasts.
            </p>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setAwsConnectModalOpen(true)}
              className="mt-3 rounded-xl text-xs"
            >
              Connect AWS Account
            </Button>
          </div>
        ) : null}
      </div>
    </DashboardPanel>
  );
}
