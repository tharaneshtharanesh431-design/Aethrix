"use client";

import * as React from "react";
import type { EChartsCoreOption } from "echarts";
import { Activity, Clock, Terminal } from "lucide-react";
import { AwsServiceIcon, type AwsServiceKind } from "@/components/argyron/aws-icons";
import { EChartsBox } from "@/components/argyron/echarts-box";
import { Reveal, SectionHeading } from "@/components/argyron/motion-primitives";
import { cn } from "@/lib/utils";

const SRE_CAPABILITIES = [
  {
    title: "Service Health",
    detail: "Unified availability and saturation perspective across distributed microservices.",
  },
  {
    title: "Metrics & Telemetry",
    detail: "Correlate latency histograms, throughput, and error signatures in context.",
  },
  {
    title: "Structured Logs",
    detail: "Align anomalous log bursts directly with service spans and deployment windows.",
  },
  {
    title: "Incident Timeline",
    detail: "Track propagation sequence from initial trigger to downstream impact.",
  },
  {
    title: "Service Dependencies",
    detail: "Visualize upstream callers and downstream bottlenecks across service meshes.",
  },
  {
    title: "Root-Cause Investigation",
    detail: "Isolate probable origin signals backed by correlated metrics and trace evidence.",
  },
];

interface SreServiceNode {
  id: string;
  name: string;
  awsKind: AwsServiceKind;
  layer: string;
  upstream: string;
  downstream: string;
  nominalNote: string;
  incidentNote: string;
  stateInIncident: "healthy" | "propagated" | "origin";
}

const SERVICES: SreServiceNode[] = [
  {
    id: "gateway",
    name: "Edge Ingress",
    awsKind: "alb",
    layer: "Perimeter",
    upstream: "External TLS Clients",
    downstream: "Identity Core",
    nominalNote: "Listener health steady; clean upstream routing balance.",
    incidentNote: "Elevated 504 edge timeouts reflecting downstream queue delay.",
    stateInIncident: "healthy",
  },
  {
    id: "auth",
    name: "Identity Core",
    awsKind: "iam",
    layer: "Policy",
    upstream: "Edge Ingress",
    downstream: "Telemetry API",
    nominalNote: "Token verification latency within nominal envelope.",
    incidentNote: "Auth cache hit rate remains nominal; not an incident driver.",
    stateInIncident: "healthy",
  },
  {
    id: "ingest",
    name: "Telemetry API",
    awsKind: "ecs",
    layer: "Stream",
    upstream: "Identity Core",
    downstream: "Query Engine",
    nominalNote: "OTLP ingestion queues balanced across worker tasks.",
    incidentNote: "Backpressure detected on downstream RPC call wait pool.",
    stateInIncident: "propagated",
  },
  {
    id: "worker",
    name: "Query Engine",
    awsKind: "eks",
    layer: "Compute",
    upstream: "Telemetry API",
    downstream: "Aurora Store",
    nominalNote: "Query worker pods processing traces cleanly.",
    incidentNote: "Thread pool saturation propagated directly from storage waits.",
    stateInIncident: "propagated",
  },
  {
    id: "ledger",
    name: "Aurora Store",
    awsKind: "aurora",
    layer: "Storage",
    upstream: "Query Engine",
    downstream: "EBS / S3 Archive",
    nominalNote: "Read-replica lag nominal across primary availability zones.",
    incidentNote: "Root-cause origin: read-replica lock wait spike on index scan.",
    stateInIncident: "origin",
  },
];

export function SreSection() {
  const [scenario, setScenario] = React.useState<"nominal" | "incident">(
    "nominal"
  );
  const [selectedServiceId, setSelectedServiceId] = React.useState<string>("ledger");

  const isIncident = scenario === "incident";
  const selectedService =
    SERVICES.find((s) => s.id === selectedServiceId) ?? SERVICES[4];

  const latencyChartOption = React.useMemo<EChartsCoreOption>(() => {
    const timestamps = ["10:00", "10:04", "10:08", "10:12", "10:16", "10:20", "10:24", "10:28"];
    const p50 = isIncident ? [18, 19, 18, 21, 34, 38, 36, 33] : [18, 19, 17, 18, 19, 18, 18, 17];
    const p95 = isIncident ? [34, 35, 36, 44, 96, 118, 108, 92] : [34, 35, 33, 35, 36, 34, 35, 34];

    return {
      backgroundColor: "transparent",
      grid: { left: 42, right: 16, top: 24, bottom: 26 },
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(6, 13, 32, 0.96)",
        borderColor: "rgba(136, 184, 255, 0.35)",
        textStyle: { color: "#f8fafc", fontSize: 11.5 },
      },
      xAxis: {
        type: "category",
        data: timestamps,
        axisLine: { lineStyle: { color: "rgba(130, 174, 255, 0.18)" } },
        axisLabel: { color: "#7a94bf", fontSize: 10 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 140,
        splitLine: { lineStyle: { color: "rgba(130, 174, 255, 0.08)", type: "dashed" } },
        axisLabel: { color: "#7a94bf", fontSize: 10, formatter: "{value}ms" },
      },
      series: [
        {
          name: "p95 Latency Envelope",
          type: "line",
          smooth: true,
          data: p95,
          lineStyle: {
            color: isIncident ? "#fbbf24" : "#93c5fd",
            width: 2.2,
          },
          itemStyle: { color: isIncident ? "#fbbf24" : "#93c5fd" },
          areaStyle: {
            color: {
              type: "linear",
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                {
                  offset: 0,
                  color: isIncident
                    ? "rgba(251, 191, 36, 0.28)"
                    : "rgba(147, 197, 253, 0.24)",
                },
                { offset: 1, color: "rgba(15, 23, 42, 0)" },
              ],
            },
          },
        },
        {
          name: "p50 Baseline",
          type: "line",
          smooth: true,
          data: p50,
          lineStyle: { color: "#60a5fa", width: 1.6, type: "dashed" },
          itemStyle: { color: "#60a5fa" },
        },
      ],
    };
  }, [isIncident]);

  return (
    <section
      id="sre"
      className="relative py-24 sm:py-28 border-t border-[#84b3ff]/8"
    >
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Left Column: Narrative + 6 Capabilities */}
          <div className="min-w-0 lg:col-span-5">
            <Reveal variant="slide-left">
              <SectionHeading
                eyebrow="03 · SRE & Reliability Intelligence"
                title={
                  <>
                    Trace incident propagation{" "}
                    <span className="argyron-gradient-text">to its source</span>
                  </>
                }
                description="Bring service health, percentile metrics, logs, and dependency propagation together—isolating upstream and downstream impact for calm, evidence-backed root-cause investigation."
              />
            </Reveal>

            <Reveal variant="slide-left" delay={0.12}>
              <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {SRE_CAPABILITIES.map((cap) => (
                  <div
                    key={cap.title}
                    className="rounded-xl border border-[#7eaaff]/12 bg-[#060c1f]/75 px-4 py-3 transition-colors hover:border-[#8cb9ff]/30 hover:bg-[#0a1432]/85"
                  >
                    <div className="text-[13.5px] font-medium text-white">
                      {cap.title}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#8ca0c2]">
                      {cap.detail}
                    </p>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>

          {/* Right Column: Interactive Observability & Propagation Workbench */}
          <div className="min-w-0 lg:col-span-7">
            <Reveal variant="slide-right" delay={0.14}>
              <div className="argyron-glass-panel overflow-hidden rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#84b3ff]/12 bg-[#050a19]/92 px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <AwsServiceIcon kind="otel" />
                    <div>
                      <div className="text-xs font-medium text-white">
                        Dependency &amp; Telemetry Propagation
                      </div>
                      <div className="font-mono text-[10px] text-[#7e95bc]">
                        Illustrative Observability Trace · Select Any Service Node
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center rounded-lg border border-[#7eaaff]/18 bg-[#040918] p-0.5">
                    <button
                      type="button"
                      onClick={() => setScenario("nominal")}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer",
                        !isIncident
                          ? "bg-[#132550] text-white"
                          : "text-[#8ba2c7] hover:text-white"
                      )}
                    >
                      Nominal Baseline
                    </button>
                    <button
                      type="button"
                      onClick={() => setScenario("incident")}
                      className={cn(
                        "rounded-md px-3 py-1 text-xs font-medium transition cursor-pointer",
                        isIncident
                          ? "bg-amber-500/20 text-amber-100 border border-amber-300/30"
                          : "text-[#8ba2c7] hover:text-white"
                      )}
                    >
                      Simulate Dependency Drift
                    </button>
                  </div>
                </div>

                <div className="argyron-grid-subtle bg-[#030714]/92 p-5 sm:p-6 space-y-4">
                  {/* Interactive Dependency Hop Selector Strip */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    {SERVICES.map((svc, idx) => {
                      const isOrigin = isIncident && svc.stateInIncident === "origin";
                      const isPropagated =
                        isIncident && svc.stateInIncident === "propagated";
                      const isSelected = selectedServiceId === svc.id;

                      return (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => setSelectedServiceId(svc.id)}
                          className={cn(
                            "relative flex flex-col items-start rounded-xl border p-3 text-left transition cursor-pointer",
                            isOrigin
                              ? "border-amber-400/75 bg-[#261c0b]"
                              : isPropagated
                              ? "border-amber-300/40 bg-[#17192c]"
                              : isSelected
                              ? "border-[#9bc5ff]/65 bg-[#10224e]"
                              : "border-[#7eaaff]/18 bg-[#060f26] hover:border-[#7eaaff]/40"
                          )}
                        >
                          <div className="flex w-full items-center justify-between">
                            <AwsServiceIcon
                              kind={svc.awsKind}
                              withBadge={false}
                              className="h-4 w-4"
                            />
                            <span
                              className={cn(
                                "h-2 w-2 rounded-full",
                                isOrigin
                                  ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                                  : isPropagated
                                  ? "bg-amber-200"
                                  : "bg-[#7cb3ff]"
                              )}
                            />
                          </div>
                          <div className="mt-2 text-xs font-semibold text-white">
                            {svc.name}
                          </div>
                          <div className="mt-0.5 font-mono text-[9.5px] uppercase text-[#88a1cb]">
                            {isOrigin
                              ? "ORIGIN"
                              : isPropagated
                              ? "PROPAGATED"
                              : `HOP 0${idx + 1}`}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Real Apache ECharts Percentile Latency Panel */}
                  <div className="rounded-xl border border-[#7eaaff]/14 bg-[#040919]/92 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#95b8f5]">
                        <Activity className="h-3.5 w-3.5" />
                        Service Latency Envelope (p50 / p95)
                      </span>
                      <span
                        className={cn(
                          "font-mono text-[10.5px]",
                          isIncident ? "text-amber-200" : "text-[#8db2ee]"
                        )}
                      >
                        {isIncident ? "Tail Variance Elevated" : "Steady Envelope"}
                      </span>
                    </div>
                    <div className="h-[165px] w-full">
                      <EChartsBox
                        option={latencyChartOption}
                        ariaLabel="Illustrative service p50 and p95 latency telemetry chart"
                      />
                    </div>
                  </div>

                  {/* Selected Service Dependency Detail + Incident Timeline / Logs */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#7eaaff]/14 bg-[#060d21] p-4">
                      <div className="flex items-center gap-2">
                        <AwsServiceIcon kind={selectedService.awsKind} />
                        <div>
                          <div className="text-xs font-semibold text-white">
                            {selectedService.name}
                          </div>
                          <div className="font-mono text-[10px] text-[#7f98c4]">
                            {selectedService.upstream} → {selectedService.downstream}
                          </div>
                        </div>
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-[#b9cce9]">
                        {isIncident
                          ? selectedService.incidentNote
                          : selectedService.nominalNote}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#7eaaff]/14 bg-[#060d21] p-4">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#8faede]">
                          <Terminal className="h-3.5 w-3.5 text-[#9bc3ff]" />
                          Timeline &amp; Log Correlation
                        </span>
                        <Clock className="h-3.5 w-3.5 text-[#7591bf]" />
                      </div>
                      <div className="mt-2.5 space-y-2 font-mono text-[10.5px] leading-relaxed">
                        {isIncident ? (
                          <>
                            <div className="rounded border border-amber-300/25 bg-amber-400/10 px-2.5 py-1.5 text-amber-100">
                              [T+00s · Aurora Store] Read-replica lock wait saturated
                            </div>
                            <div className="rounded bg-[#0a1636] px-2.5 py-1.5 text-[#b7cef4]">
                              [T+14s · Query Engine] Upstream timeout propagated to API
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="rounded bg-[#0a1636] px-2.5 py-1.5 text-[#c0d6fa]">
                              [All Hops] Distributed OpenTelemetry spans within target SLO
                            </div>
                            <div className="rounded bg-[#0a1636] px-2.5 py-1.5 text-[#8ea5cc]">
                              [Sync] 5-node dependency path verified in topology index
                            </div>
                          </>
                        )}
                      </div>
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
