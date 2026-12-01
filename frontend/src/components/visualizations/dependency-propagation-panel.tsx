"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { Activity, ArrowRight, GitBranch } from "lucide-react";
import { AwsServiceIcon, type AwsServiceKind } from "@/components/argyron/aws-icons";
import { DashboardPanel } from "@/components/dashboard/dashboard-primitives";
import { TELEMETRY_PROPAGATION_STAGES } from "@/lib/api/dashboard-data";
import {
  useSreDependencies,
  useSreOverview,
} from "@/lib/api/use-platform-data";
import { cn } from "@/lib/utils";

function guessAwsKind(label: string): AwsServiceKind {
  const lower = label.toLowerCase();
  if (lower.includes("rds") || lower.includes("db") || lower.includes("aurora")) return "aurora";
  if (lower.includes("elb") || lower.includes("alb")) return "alb";
  if (lower.includes("vpc")) return "vpc";
  if (lower.includes("iam")) return "iam";
  if (lower.includes("lambda") || lower.includes("ecs")) return "ecs";
  return "eks";
}

export function DependencyPropagationPanel() {
  const shouldReduceMotion = useReducedMotion();
  const sreOv = useSreOverview();
  const depsQuery = useSreDependencies();
  const liveDeps = React.useMemo(() => depsQuery.data ?? [], [depsQuery.data]);
  const hasReal = Boolean(sreOv.data?.aws_connected && liveDeps.length > 0);

  const stages = React.useMemo(() => {
    if (hasReal) {
      return liveDeps.slice(0, 5).map((d, idx) => ({
        id: d.id,
        tier: `HOP 0${idx + 1} · ${d.dependency_type.toUpperCase()}`,
        title: d.source_service,
        telemetrySignal: `${d.protocol.toUpperCase()} → ${d.target_service}`,
        upstream: d.source_resource_id,
        downstream: d.target_resource_id,
        awsKind: guessAwsKind(d.source_service),
        baselineNote: `Observed relationship: ${d.source_resource_id} (${d.source_service}) ${d.dependency_type} ${d.target_resource_id} (${d.target_service}).`,
        failureImpactNote: `Downstream propagation path reaches ${d.target_service} (${d.target_resource_id}) over ${d.protocol.toUpperCase()}.`,
      }));
    }
    return TELEMETRY_PROPAGATION_STAGES;
  }, [hasReal, liveDeps]);

  const [selectedId, setSelectedId] = React.useState("");
  const [mode, setMode] = React.useState<"baseline" | "impact">("baseline");

  const activeIndex = Math.max(
    0,
    stages.findIndex((s) => s.id === (selectedId || stages[Math.min(2, stages.length - 1)]?.id))
  );
  const activeStage = stages[activeIndex] ?? stages[0];

  return (
    <DashboardPanel delay={0.24}>
      <div className="flex flex-col justify-between gap-3 border-b border-[#84b3ff]/14 pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.15em] text-[#00D9FF]">
            <GitBranch className="h-3.5 w-3.5" />
            <span>
              Telemetry &amp; Service Topology{" "}
              {hasReal ? `· ${liveDeps.length} Live Edges` : ""}
            </span>
          </div>
          <h2 className="mt-1.5 font-display text-lg font-semibold text-white">
            Dependency &amp; Telemetry Propagation
          </h2>
          <p className="mt-0.5 text-xs text-[#93a7cb]">
            Inspect upstream callers, telemetry propagation channels, and
            downstream dependency impact pathways.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-[#84b3ff]/18 bg-[#050b1d]/90 p-1">
            <button
              type="button"
              onClick={() => setMode("baseline")}
              className={cn(
                "whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                mode === "baseline"
                  ? "bg-[#122552] text-white"
                  : "text-[#8fa5cb] hover:text-white"
              )}
            >
              Baseline Topology
            </button>
            <button
              type="button"
              onClick={() => setMode("impact")}
              className={cn(
                "whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                mode === "impact"
                  ? "bg-[#122552] text-white"
                  : "text-[#8fa5cb] hover:text-white"
              )}
            >
              Propagation Path Model
            </button>
          </div>
        </div>
      </div>

      {/* Horizontal Animated Dependency Chain */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {stages.map((stage, idx) => {
          const isSelected = stage.id === activeStage.id;
          const isDownstream = activeIndex >= 0 && idx > activeIndex;
          return (
            <div key={stage.id} className="relative flex items-center">
              <motion.button
                type="button"
                onClick={() => setSelectedId(stage.id)}
                whileHover={shouldReduceMotion ? undefined : { y: -2 }}
                className={cn(
                  "relative z-10 w-full rounded-xl border p-3 text-left transition cursor-pointer",
                  isSelected
                    ? "border-[#00D9FF]/65 bg-[#091b3f]/95 shadow-[0_0_24px_rgba(0,217,255,0.2)]"
                    : isDownstream && mode === "impact"
                      ? "border-[#60a5fa]/40 bg-[#081331]/90"
                      : "border-[#84b3ff]/16 bg-[#050b1d]/85 hover:border-[#84b3ff]/36"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <AwsServiceIcon
                    kind={stage.awsKind}
                    className="h-8 w-8 rounded-lg"
                  />
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      isSelected
                        ? "bg-[#00D9FF]"
                        : hasReal
                          ? "bg-[#34d399]"
                          : "bg-[#fbbf24]"
                    )}
                  />
                </div>
                <div className="mt-2.5 truncate font-mono text-[9.5px] uppercase tracking-[0.13em] text-[#7e98c4]">
                  {stage.tier}
                </div>
                <div className="mt-0.5 truncate text-xs font-semibold text-white">
                  {stage.title}
                </div>
                <div className="mt-1.5 truncate font-mono text-[10px] text-[#9eb5db]">
                  {stage.telemetrySignal}
                </div>
              </motion.button>

              {idx < stages.length - 1 ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none hidden lg:flex w-4 shrink-0 items-center justify-center"
                >
                  <div className="relative h-[2px] w-full bg-[#84b3ff]/25 overflow-hidden">
                    {!shouldReduceMotion ? (
                      <motion.span
                        className="absolute top-0 left-0 h-full w-2 bg-[#00D9FF]"
                        animate={{ x: ["-8px", "18px"] }}
                        transition={{
                          repeat: Infinity,
                          duration: 1.8,
                          delay: idx * 0.2,
                          ease: "linear",
                        }}
                      />
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* Stage Propagation Context Box */}
      <div className="mt-4 flex flex-col justify-between gap-3 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-4 text-xs sm:flex-row sm:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="h-3.5 w-3.5 text-[#00D9FF]" />
            <span className="font-semibold text-white">
              {activeStage.title}
            </span>
            <span className="text-[#6b84b0]">·</span>
            <span className="font-mono text-[10.5px] text-[#8db2ee]">
              Upstream: {activeStage.upstream} → Downstream:{" "}
              {activeStage.downstream}
            </span>
          </div>
          <p className="text-[11.5px] leading-relaxed text-[#9cb1d4]">
            {mode === "baseline"
              ? activeStage.baselineNote
              : activeStage.failureImpactNote}
          </p>
        </div>

        <Link
          href="/dashboard/reliability"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#84b3ff]/20 bg-[#081330] px-3 py-1.5 font-medium text-[#a9cbff] transition hover:border-[#00D9FF]/45 hover:text-white"
        >
          <span>SRE Explorer</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </DashboardPanel>
  );
}
