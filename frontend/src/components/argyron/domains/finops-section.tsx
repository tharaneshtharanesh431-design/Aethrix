"use client";

import * as React from "react";
import type { EChartsCoreOption } from "echarts";
import { ArrowUpRight, BarChart3, Sparkles } from "lucide-react";
import { AwsServiceIcon, type AwsServiceKind } from "@/components/argyron/aws-icons";
import { EChartsBox } from "@/components/argyron/echarts-box";
import { Reveal, SectionHeading } from "@/components/argyron/motion-primitives";
import { cn } from "@/lib/utils";

const FINOPS_CAPABILITIES = [
  {
    title: "Cloud Cost Visibility",
    detail: "Unified expenditure breakdowns across accounts, regions, and services.",
  },
  {
    title: "Cost Allocation",
    detail: "Map shared compute, storage, and transfer spend to teams and workloads.",
  },
  {
    title: "Spending Trends",
    detail: "Track baseline velocity against infrastructure growth over rolling windows.",
  },
  {
    title: "Cost Forecasting",
    detail: "Model projected monthly run-rates with confidence bounds from usage signals.",
  },
  {
    title: "Anomaly Detection",
    detail: "Surface unexpected expenditure shifts linked directly to resource changes.",
  },
  {
    title: "Optimization Opportunities",
    detail: "Highlight idle capacity, right-sizing candidates, and commitment gaps.",
  },
];

type AccountScope = "all" | "prod-east" | "ai-east" | "dr-eu";

const ACCOUNT_SCOPES: Array<{
  id: AccountScope;
  label: string;
  region: string;
  baselineIndex: number[];
  forecastIndex: number[];
  upperBand: number[];
  lowerBand: number[];
  anomalyNote: string;
  optimizationNote: string;
}> = [
  {
    id: "all",
    label: "All Accounts",
    region: "Multi-Region",
    baselineIndex: [62, 65, 68, 70, 74, 96, 81, 80],
    forecastIndex: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 80, 82, 84, 85],
    upperBand: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 80, 87, 92, 95],
    lowerBand: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 80, 76, 76, 75],
    anomalyNote: "Cross-AZ transfer spike correlated with EKS worker scale-out",
    optimizationNote: "Zone-aware routing + standby node right-sizing opportunity",
  },
  {
    id: "prod-east",
    label: "prod-core",
    region: "us-east-1",
    baselineIndex: [58, 60, 61, 63, 66, 89, 73, 72],
    forecastIndex: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 72, 73, 74, 74],
    upperBand: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 72, 78, 81, 83],
    lowerBand: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 72, 68, 67, 66],
    anomalyNote: "Egress surge detected between EKS pods and primary Aurora read path",
    optimizationNote: "Pin replica reads to local AZ to trim inter-zone transfer",
  },
  {
    id: "ai-east",
    label: "ai-compute",
    region: "us-east-1",
    baselineIndex: [44, 49, 53, 56, 61, 79, 74, 76],
    forecastIndex: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 76, 79, 82, 84],
    upperBand: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 76, 85, 90, 94],
    lowerBand: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 76, 73, 74, 74],
    anomalyNote: "Batch embedding spike aligned with scheduled re-index job",
    optimizationNote: "Spot/Compute Savings Plan coverage candidate for batch workers",
  },
  {
    id: "dr-eu",
    label: "dr-standby",
    region: "eu-west-1",
    baselineIndex: [32, 31, 32, 31, 33, 34, 32, 31],
    forecastIndex: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 31, 31, 30, 30],
    upperBand: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 31, 34, 35, 35],
    lowerBand: [null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, null as unknown as number, 31, 28, 26, 25],
    anomalyNote: "Steady standby envelope; no unexpected spend deviations",
    optimizationNote: "Retain warm DR baseline while trimming idle min-replicas",
  },
];

const WORKLOAD_ROWS: Array<{
  id: string;
  workload: string;
  serviceKind: AwsServiceKind;
  serviceName: string;
  account: string;
  sharePct: number;
  driver: string;
}> = [
  {
    id: "core",
    workload: "Core Platform",
    serviceKind: "eks",
    serviceName: "Amazon EKS",
    account: "prod-core · us-east-1",
    sharePct: 44,
    driver: "Worker pools & ingress scaling",
  },
  {
    id: "inference",
    workload: "AI Operations Engine",
    serviceKind: "aurora",
    serviceName: "Amazon Aurora & Vector",
    account: "ai-compute · us-east-1",
    sharePct: 29,
    driver: "Embedding & correlation queries",
  },
  {
    id: "archive",
    workload: "Telemetry Vault",
    serviceKind: "s3",
    serviceName: "Amazon S3",
    account: "dr-standby · eu-west-1",
    sharePct: 16,
    driver: "Cross-region retention snapshots",
  },
  {
    id: "network",
    workload: "VPC Inter-AZ Fabric",
    serviceKind: "vpc",
    serviceName: "Amazon VPC",
    account: "prod-core · us-east-1",
    sharePct: 11,
    driver: "Cross-zone service traffic",
  },
];

export function FinOpsSection() {
  const [viewMode, setViewMode] = React.useState<"allocation" | "forecast">(
    "allocation"
  );
  const [accountScope, setAccountScope] = React.useState<AccountScope>("all");
  const [selectedWorkload, setSelectedWorkload] = React.useState<string>("core");

  const activeScope =
    ACCOUNT_SCOPES.find((s) => s.id === accountScope) ?? ACCOUNT_SCOPES[0];

  const sankeyOption = React.useMemo<EChartsCoreOption>(() => {
    const scale =
      accountScope === "all"
        ? 1
        : accountScope === "prod-east"
        ? 0.65
        : accountScope === "ai-east"
        ? 0.52
        : 0.32;

    return {
      backgroundColor: "transparent",
      tooltip: {
        trigger: "item",
        backgroundColor: "rgba(6, 13, 32, 0.96)",
        borderColor: "rgba(136, 184, 255, 0.35)",
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (params: unknown) => {
          const p = params as {
            data?: { source?: string; target?: string; value?: number };
            name?: string;
            value?: number;
          };
          if (p.data?.source && p.data?.target) {
            return `${p.data.source} → ${p.data.target}<br/>Relative Share Weight: <b>${p.data.value} idx</b>`;
          }
          return `${p.name ?? ""}<br/>Normalized Cost Index: <b>${p.value ?? ""}</b>`;
        },
      },
      series: [
        {
          type: "sankey",
          left: 14,
          right: 118,
          top: 16,
          bottom: 16,
          nodeWidth: 14,
          nodeGap: 14,
          emphasis: { focus: "adjacency" },
          lineStyle: {
            color: "gradient",
            curveness: 0.48,
            opacity: 0.38,
          },
          label: {
            color: "#dbeafe",
            fontSize: 11,
            fontFamily: "Inter, sans-serif",
          },
          itemStyle: {
            borderWidth: 1,
            borderColor: "rgba(164, 204, 255, 0.4)",
          },
          data: [
            { name: "Amazon EKS", itemStyle: { color: "#60a5fa" } },
            { name: "Amazon Aurora", itemStyle: { color: "#3b82f6" } },
            { name: "Amazon S3", itemStyle: { color: "#38bdf8" } },
            { name: "VPC Transfer", itemStyle: { color: "#818cf8" } },
            { name: "us-east-1", itemStyle: { color: "#93c5fd" } },
            { name: "eu-west-1", itemStyle: { color: "#64748b" } },
            { name: "Core Platform", itemStyle: { color: "#bfdbfe" } },
            { name: "AI Operations", itemStyle: { color: "#7cb3ff" } },
            { name: "Shared Infra", itemStyle: { color: "#4f86f7" } },
          ],
          links: [
            { source: "Amazon EKS", target: "us-east-1", value: Math.round(40 * scale) },
            { source: "Amazon EKS", target: "eu-west-1", value: Math.round(12 * scale) },
            { source: "Amazon Aurora", target: "us-east-1", value: Math.round(28 * scale) },
            { source: "Amazon S3", target: "eu-west-1", value: Math.round(16 * scale) },
            { source: "VPC Transfer", target: "us-east-1", value: Math.round(14 * scale) },
            { source: "us-east-1", target: "Core Platform", value: Math.round(44 * scale) },
            { source: "us-east-1", target: "AI Operations", value: Math.round(29 * scale) },
            { source: "us-east-1", target: "Shared Infra", value: Math.round(9 * scale) },
            { source: "eu-west-1", target: "Shared Infra", value: Math.round(18 * scale) },
            { source: "eu-west-1", target: "Core Platform", value: Math.round(10 * scale) },
          ],
        },
      ],
    };
  }, [accountScope]);

  const forecastOption = React.useMemo<EChartsCoreOption>(() => {
    const periods = [
      "W-6",
      "W-5",
      "W-4",
      "W-3",
      "W-2",
      "W-1",
      "Curr",
      "Now",
      "F+1",
      "F+2",
      "F+3",
    ];
    return {
      backgroundColor: "transparent",
      grid: { left: 40, right: 20, top: 34, bottom: 28 },
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(6, 13, 32, 0.96)",
        borderColor: "rgba(136, 184, 255, 0.35)",
        textStyle: { color: "#f8fafc", fontSize: 12 },
      },
      xAxis: {
        type: "category",
        data: periods,
        axisLine: { lineStyle: { color: "rgba(130, 174, 255, 0.2)" } },
        axisLabel: { color: "#7c96c2", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        min: 20,
        max: 110,
        splitLine: { lineStyle: { color: "rgba(130, 174, 255, 0.08)", type: "dashed" } },
        axisLabel: { color: "#7c96c2", fontSize: 10, formatter: "{value} idx" },
      },
      series: [
        {
          name: "Observed Spend Index",
          type: "line",
          smooth: true,
          symbolSize: 7,
          data: activeScope.baselineIndex,
          lineStyle: { color: "#dbeafe", width: 2.5 },
          itemStyle: { color: "#ffffff", borderColor: "#60a5fa", borderWidth: 2 },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: "rgba(96, 165, 250, 0.32)" },
                { offset: 1, color: "rgba(96, 165, 250, 0.01)" },
              ],
            },
          },
          markPoint:
            accountScope !== "dr-eu"
              ? {
                  symbolSize: 44,
                  itemStyle: {
                    color: "#1e3a8a",
                    borderColor: "#93c5fd",
                    borderWidth: 1.5,
                  },
                  label: { color: "#ffffff", fontSize: 9.5 },
                  data: [{ name: "Anomaly", coord: [5, activeScope.baselineIndex[5]], value: "Spike" }],
                }
              : undefined,
        },
        {
          name: "Forecast Trajectory",
          type: "line",
          smooth: true,
          data: activeScope.forecastIndex,
          lineStyle: { color: "#60a5fa", width: 2, type: "dashed" },
          itemStyle: { color: "#93c5fd" },
        },
        {
          name: "Upper Confidence Bound",
          type: "line",
          smooth: true,
          symbol: "none",
          data: activeScope.upperBand,
          lineStyle: { color: "rgba(147, 197, 253, 0.25)", width: 1 },
        },
        {
          name: "Lower Confidence Bound",
          type: "line",
          smooth: true,
          symbol: "none",
          data: activeScope.lowerBand,
          lineStyle: { color: "rgba(147, 197, 253, 0.25)", width: 1 },
        },
      ],
    };
  }, [activeScope, accountScope]);

  return (
    <section
      id="finops"
      className="relative py-24 sm:py-28 border-t border-[#84b3ff]/8"
    >
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Left Column: Narrative + Capabilities */}
          <div className="min-w-0 lg:col-span-5">
            <Reveal variant="slide-left">
              <SectionHeading
                eyebrow="01 · FinOps Intelligence"
                title={
                  <>
                    Turn cloud spend into{" "}
                    <span className="argyron-gradient-text">
                      architectural clarity
                    </span>
                  </>
                }
                description="ARGYRON connects billing telemetry directly to underlying cloud topology so engineering and finance teams understand not only what shifted, but which accounts, regions, and workloads drove it."
              />
            </Reveal>

            <Reveal variant="slide-left" delay={0.12}>
              <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {FINOPS_CAPABILITIES.map((cap) => (
                  <div
                    key={cap.title}
                    className="group rounded-xl border border-[#7eaaff]/12 bg-[#060c1f]/75 px-4 py-3 transition-colors hover:border-[#8cb9ff]/30 hover:bg-[#0a1432]/85"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-medium text-white">
                        {cap.title}
                      </span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#6f97d9] opacity-0 transition group-hover:opacity-100" />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#8ca0c2]">
                      {cap.detail}
                    </p>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>

          {/* Right Column: Institutional Apache ECharts Financial Telemetry Lens */}
          <div className="min-w-0 lg:col-span-7">
            <Reveal variant="slide-right" delay={0.14}>
              <div className="argyron-glass-panel overflow-hidden rounded-2xl">
                {/* Header & View Mode Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#84b3ff]/12 bg-[#050a19]/92 px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <AwsServiceIcon kind="cost" />
                    <div>
                      <div className="text-xs font-medium text-white">
                        Financial Telemetry Lens
                      </div>
                      <div className="font-mono text-[10px] text-[#7e95bc]">
                        Illustrative FinOps Model · Normalized Cost Index
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center rounded-lg border border-[#7eaaff]/18 bg-[#040918] p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewMode("allocation")}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer",
                        viewMode === "allocation"
                          ? "bg-[#132550] text-white shadow-[0_0_14px_rgba(94,151,255,0.28)]"
                          : "text-[#8ba2c7] hover:text-white"
                      )}
                    >
                      Cost Allocation Flow
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("forecast")}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer",
                        viewMode === "forecast"
                          ? "bg-[#132550] text-white shadow-[0_0_14px_rgba(94,151,255,0.28)]"
                          : "text-[#8ba2c7] hover:text-white"
                      )}
                    >
                      Forecast & Anomaly
                    </button>
                  </div>
                </div>

                {/* Account & Region Scope Filter Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#7eaaff]/10 bg-[#040918] px-5 py-2.5">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#7a94bf]">
                    Account / Region Scope:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ACCOUNT_SCOPES.map((scope) => (
                      <button
                        key={scope.id}
                        type="button"
                        onClick={() => setAccountScope(scope.id)}
                        className={cn(
                          "rounded-md border px-2.5 py-1 text-[11px] font-mono transition cursor-pointer",
                          accountScope === scope.id
                            ? "border-[#9bc5ff]/55 bg-[#122552] text-white"
                            : "border-[#7eaaff]/15 bg-[#071026] text-[#8ba3c9] hover:text-white"
                        )}
                      >
                        {scope.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Main ECharts Canvas */}
                <div className="argyron-grid-subtle bg-[#030714]/92 p-5 sm:p-6 space-y-4">
                  <div className="relative h-[270px] w-full rounded-xl border border-[#7eaaff]/14 bg-[#040919]/92 p-2">
                    <EChartsBox
                      option={
                        viewMode === "allocation" ? sankeyOption : forecastOption
                      }
                      ariaLabel={
                        viewMode === "allocation"
                          ? "Illustrative AWS service to region and workload cost allocation Sankey diagram"
                          : "Illustrative spending trend, anomaly spike, and forecast confidence band"
                      }
                    />
                  </div>

                  {/* Interactive Workload Cost Attribution Rows */}
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {WORKLOAD_ROWS.map((row) => {
                      const isSelected = selectedWorkload === row.id;
                      return (
                        <button
                          key={row.id}
                          type="button"
                          onClick={() => setSelectedWorkload(row.id)}
                          className={cn(
                            "flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition cursor-pointer",
                            isSelected
                              ? "border-[#9bc5ff]/55 bg-[#0d1c42]"
                              : "border-[#7eaaff]/14 bg-[#060d21] hover:border-[#7eaaff]/32"
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AwsServiceIcon kind={row.serviceKind} />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-medium text-white">
                                {row.workload}
                              </div>
                              <div className="truncate font-mono text-[10px] text-[#869fc7]">
                                {row.serviceName} · {row.account}
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 rounded bg-[#0c1a3c] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#bfd8ff]">
                            {row.sharePct}%
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Anomaly & Optimization Insight Strip */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#7eaaff]/14 bg-[#060d21] px-4 py-3">
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#8db2ee]">
                        <BarChart3 className="h-3.5 w-3.5 text-[#9bc3ff]" />
                        Anomaly Indicator · {activeScope.region}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#c6d7f2]">
                        {activeScope.anomalyNote}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#7eaaff]/14 bg-[#060d21] px-4 py-3">
                      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#8db2ee]">
                        <Sparkles className="h-3.5 w-3.5 text-[#9bc3ff]" />
                        Optimization Opportunity
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#c6d7f2]">
                        {activeScope.optimizationNote}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
