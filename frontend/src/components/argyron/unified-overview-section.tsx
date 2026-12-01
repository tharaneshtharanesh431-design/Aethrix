"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  Compass,
  DollarSign,
  Layers,
  ShieldCheck,
} from "lucide-react";
import { Reveal, SectionHeading } from "@/components/argyron/motion-primitives";
import { cn } from "@/lib/utils";

interface SolutionLens {
  id: string;
  role: string;
  headline: string;
  summary: string;
  connectedDomains: string[];
  outcomes: string[];
  icon: React.ComponentType<{ className?: string }>;
}

const SOLUTION_LENSES: SolutionLens[] = [
  {
    id: "finops-teams",
    role: "FinOps & Cloud Economics",
    headline: "Connect cloud expenditure directly to live engineering topology.",
    summary:
      "Move beyond disconnected billing spreadsheets by linking spend shifts to the exact clusters, regions, and reliability events that generated them.",
    connectedDomains: ["FinOps Intelligence", "Infrastructure Digital Twin", "AI Operations"],
    outcomes: [
      "Trace cross-AZ transfer and compute spikes to topology changes",
      "Evaluate standby capacity against actual reliability failover policies",
      "Prioritize right-sizing candidates with workload dependency context",
    ],
    icon: DollarSign,
  },
  {
    id: "security-teams",
    role: "Cloud Security & Governance",
    headline: "Evaluate security posture with true blast-radius awareness.",
    summary:
      "Prioritize findings based on verified IAM boundaries, network reachability, and shared resource relationships across accounts.",
    connectedDomains: ["Cloud Security Intelligence", "Infrastructure Digital Twin", "AI Operations"],
    outcomes: [
      "Inspect exact IAM policies and encryption evidence behind findings",
      "Map affected downstream services before recommending boundary edits",
      "Maintain human-reviewed governance without automated policy surprises",
    ],
    icon: ShieldCheck,
  },
  {
    id: "sre-teams",
    role: "SRE & Platform Engineering",
    headline: "Compress root-cause investigation across metrics, logs, and dependencies.",
    summary:
      "Replace cross-tool tab switching with a shared dependency graph uniting service health, telemetry traces, and infrastructure state.",
    connectedDomains: ["SRE & Reliability", "Infrastructure Digital Twin", "AI Operations"],
    outcomes: [
      "Trace degradation propagation from storage or compute bottlenecks",
      "Correlate deployment or scaling changes with latency tail shifts",
      "Preserve institutional investigation history for recurring patterns",
    ],
    icon: Activity,
  },
  {
    id: "architecture-leaders",
    role: "Cloud Architecture & Leadership",
    headline: "One coherent view across every domain of cloud operations.",
    summary:
      "Give platform, security, reliability, and FinOps teams a single source of topological and telemetry truth.",
    connectedDomains: [
      "FinOps",
      "Cloud Security",
      "SRE & Reliability",
      "Digital Twin",
      "AI Operations",
    ],
    outcomes: [
      "Eliminate blind spots between cost, security, and availability decisions",
      "Standardize account and region hierarchy visibility across AWS estates",
      "Establish auditable AI investigation workflows anchored in verified facts",
    ],
    icon: Compass,
  },
];

export function UnifiedOverviewSection() {
  const shouldReduceMotion = useReducedMotion();
  const [selectedLensId, setSelectedLensId] = React.useState<string>("finops-teams");

  const activeLens =
    SOLUTION_LENSES.find((lens) => lens.id === selectedLensId) ??
    SOLUTION_LENSES[0];
  const ActiveIcon = activeLens.icon;

  return (
    <section
      id="platform"
      className="relative py-24 sm:py-28 border-t border-[#84b3ff]/10"
    >
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <Reveal variant="horizon">
          <SectionHeading
            align="center"
            eyebrow="Unified Cloud Intelligence"
            title={
              <>
                One shared graph instead of{" "}
                <span className="argyron-gradient-text">five isolated tools</span>
              </>
            }
            description="Point solutions examine cost, security, reliability, and infrastructure in separate silos. ARGYRON normalizes telemetry around a single resource and dependency model so every insight carries full context."
          />
        </Reveal>

        {/* Solutions Interactive Team Lens */}
        <div id="solutions" className="mt-14 scroll-mt-24">
          <Reveal variant="depth" delay={0.12}>
            <div className="argyron-glass-panel overflow-hidden rounded-2xl p-5 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#84b3ff]/12 pb-5">
                <div>
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.15em] text-[#8db2ee]">
                    Solutions By Operational Team
                  </div>
                  <h3 className="mt-1 font-display text-lg font-semibold text-white">
                    Tailored operational clarity from one unified core
                  </h3>
                </div>

                <div className="flex flex-wrap gap-2">
                  {SOLUTION_LENSES.map((lens) => {
                    const isSelected = selectedLensId === lens.id;
                    return (
                      <button
                        key={lens.id}
                        type="button"
                        onClick={() => setSelectedLensId(lens.id)}
                        className={cn(
                          "relative rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                          isSelected
                            ? "border-[#9bc5ff]/55 text-white"
                            : "border-[#7eaaff]/16 bg-[#070f24] text-[#8fa5cb] hover:text-white"
                        )}
                      >
                        {isSelected && !shouldReduceMotion ? (
                          <motion.span
                            layoutId="solution-lens-active-bg"
                            transition={{
                              type: "spring",
                              stiffness: 380,
                              damping: 32,
                            }}
                            className="absolute inset-0 rounded-[7px] bg-[#132552] shadow-[0_0_16px_rgba(94,151,255,0.28)]"
                          />
                        ) : isSelected ? (
                          <span className="absolute inset-0 rounded-[7px] bg-[#132552] shadow-[0_0_16px_rgba(94,151,255,0.28)]" />
                        ) : null}
                        <span className="relative z-10">{lens.role}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeLens.id}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-6 grid gap-8 lg:grid-cols-12 lg:items-center"
                >
                  <div className="lg:col-span-7">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#8cb9ff]/28 bg-[#0c1b3f] text-[#b4d4ff]">
                      <ActiveIcon className="h-5 w-5" />
                    </div>
                    <h4 className="mt-4 font-display text-2xl font-semibold tracking-tight text-white">
                      {activeLens.headline}
                    </h4>
                    <p className="mt-3 text-sm leading-relaxed text-[#95a6c4]">
                      {activeLens.summary}
                    </p>

                    <div className="mt-5 flex flex-wrap gap-2">
                      {activeLens.connectedDomains.map((domain) => (
                        <span
                          key={domain}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#84b3ff]/20 bg-[#091533] px-3 py-1 text-xs text-[#c7ddff]"
                        >
                          <Layers className="h-3 w-3 text-[#8bb9ff]" />
                          {domain}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-5">
                    <div className="rounded-xl border border-[#7eaaff]/15 bg-[#050b1d]/90 p-5 space-y-3">
                      <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#8cb3f0]">
                        Operational Outcomes
                      </div>
                      <ul className="space-y-3">
                        {activeLens.outcomes.map((outcome) => (
                          <li
                            key={outcome}
                            className="flex items-start gap-2.5 text-xs leading-relaxed text-[#d2e0f7]"
                          >
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8ec0ff]" />
                            <span>{outcome}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
