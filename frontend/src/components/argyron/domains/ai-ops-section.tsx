"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  CheckSquare,
  FileCheck2,
  History,
  Play,
  Pause,
} from "lucide-react";
import { AwsServiceIcon, type AwsServiceKind } from "@/components/argyron/aws-icons";
import { ArgyronLogoIcon } from "@/components/argyron/brand-mark";
import { Reveal, SectionHeading } from "@/components/argyron/motion-primitives";
import { cn } from "@/lib/utils";

const AI_OPS_CAPABILITIES = [
  {
    title: "AI Investigator",
    detail: "Synthesizes cross-domain cloud telemetry into structured operational briefings.",
  },
  {
    title: "Cross-Domain Correlation",
    detail: "Links FinOps, Security, SRE, and Digital Twin signals into one causal graph.",
  },
  {
    title: "Context-Aware Investigation",
    detail: "Grounds reasoning in actual account topology and historical change windows.",
  },
  {
    title: "Unified Operational Intelligence",
    detail: "Eliminates isolated tool handoffs with shared evidence references.",
  },
  {
    title: "Investigation History",
    detail: "Preserves past findings, evidence chains, and team review decisions.",
  },
  {
    title: "Human-Reviewed Recommendations",
    detail: "Advisory next steps require explicit engineering approval—never auto-applied.",
  },
];

const REASONING_STAGES = [
  { id: 1, label: "01. Signal Ingestion", short: "Ingest" },
  { id: 2, label: "02. Topology Link", short: "Correlate" },
  { id: 3, label: "03. Root-Cause Hypothesis", short: "Hypothesize" },
  { id: 4, label: "04. Human Review", short: "Recommend" },
] as const;

interface InvestigationCase {
  id: string;
  code: string;
  title: string;
  activeDomains: string[];
  evidenceFacts: Array<{
    id: string;
    domain: string;
    awsKind: AwsServiceKind;
    fact: string;
  }>;
  hypothesis: string;
  steps: string[];
  humanRecommendation: string;
}

const INVESTIGATIONS: InvestigationCase[] = [
  {
    id: "inv-204",
    code: "INV-204",
    title: "Cross-AZ Egress Surge & Inference Latency Correlation",
    activeDomains: ["finops", "sre", "twin"],
    evidenceFacts: [
      {
        id: "ev-twin",
        domain: "Digital Twin · Amazon EKS",
        awsKind: "eks",
        fact: "EKS worker pool scaled across secondary AZs following deployment window.",
      },
      {
        id: "ev-sre",
        domain: "SRE Telemetry · OpenTelemetry",
        awsKind: "otel",
        fact: "Query Engine p95 latency rose concurrently with cross-zone Aurora read spans.",
      },
      {
        id: "ev-finops",
        domain: "FinOps · Cost & Usage",
        awsKind: "cost",
        fact: "Inter-AZ data transfer ratio increased proportionally within the same window.",
      },
    ],
    hypothesis:
      "Elevated tail latency and cross-AZ expenditure share one topological cause: newly scaled EKS pods routing read traffic across zones to the primary Aurora cluster.",
    steps: [
      "Verify zone-aware topology hints on EKS service endpoints",
      "Inspect Aurora read-replica placement across active AZs",
    ],
    humanRecommendation:
      "Validate zone-aware routing policies in staging and obtain SRE + FinOps owner sign-off before updating production manifests.",
  },
  {
    id: "inv-198",
    code: "INV-198",
    title: "IAM Scope Expansion Adjacent to Telemetry Archive",
    activeDomains: ["security", "twin"],
    evidenceFacts: [
      {
        id: "ev-sec",
        domain: "Cloud Security · AWS IAM",
        awsKind: "iam",
        fact: "Pipeline execution role grants wildcard read access across two S3 artifact prefixes.",
      },
      {
        id: "ev-s3",
        domain: "Digital Twin · Amazon S3",
        awsKind: "s3",
        fact: "Role attaches simultaneously to Inference Worker Pool and Telemetry Archive Store.",
      },
    ],
    hypothesis:
      "Public bucket access remains blocked, but shared IAM bindings expand internal blast radius between compute pods and archive datasets.",
    steps: [
      "Audit IAM policy resource ARNs used by each compute workload",
      "Cross-check KMS decrypt condition keys on archive prefixes",
    ],
    humanRecommendation:
      "Draft prefix-scoped IRSA role policies and submit for security lead review during the scheduled governance window.",
  },
  {
    id: "inv-187",
    code: "INV-187",
    title: "Standby Capacity vs Failover Readiness Audit",
    activeDomains: ["finops", "sre", "twin"],
    evidenceFacts: [
      {
        id: "ev-fin",
        domain: "FinOps · Cost & Usage",
        awsKind: "cost",
        fact: "eu-west-1 compute cluster shows low baseline CPU utilization over 14 days.",
      },
      {
        id: "ev-vpc",
        domain: "SRE & Digital Twin · Amazon VPC",
        awsKind: "vpc",
        fact: "eu-west-1 Standby VPC maintains active failover compliance target.",
      },
    ],
    hypothesis:
      "Sustained low utilization reflects intentional warm-standby disaster recovery capacity rather than orphaned cloud resources.",
    steps: [
      "Confirm RTO/RPO failover minimum node requirements with platform SRE",
      "Compare warm-standby cost against scheduled pre-warmed scaling options",
    ],
    humanRecommendation:
      "Preserve warm DR baseline while evaluating adjusted minimum node counts with platform reliability leads.",
  },
];

const SOURCE_STREAMS: Array<{
  id: string;
  label: string;
  awsKind: AwsServiceKind;
  y: number;
}> = [
  { id: "finops", label: "FinOps", awsKind: "cost", y: 40 },
  { id: "security", label: "Security", awsKind: "iam", y: 96 },
  { id: "sre", label: "SRE", awsKind: "otel", y: 152 },
  { id: "twin", label: "Digital Twin", awsKind: "org", y: 208 },
];

export function AiOpsSection() {
  const shouldReduceMotion = useReducedMotion();
  const [activeCaseId, setActiveCaseId] = React.useState<string>("inv-204");
  const [stageIdx, setStageIdx] = React.useState<number>(3);
  const [autoAdvance, setAutoAdvance] = React.useState<boolean>(true);
  const [selectedEvidenceId, setSelectedEvidenceId] = React.useState<string>("ev-twin");

  const activeCase =
    INVESTIGATIONS.find((item) => item.id === activeCaseId) ?? INVESTIGATIONS[0];

  React.useEffect(() => {
    if (!autoAdvance || shouldReduceMotion) return;
    const timer = window.setInterval(() => {
      setStageIdx((prev) => (prev + 1) % REASONING_STAGES.length);
    }, 2800);
    return () => window.clearInterval(timer);
  }, [autoAdvance, shouldReduceMotion]);

  const handleSelectCase = (id: string) => {
    setActiveCaseId(id);
    const nextCase = INVESTIGATIONS.find((c) => c.id === id);
    if (nextCase?.evidenceFacts[0]) {
      setSelectedEvidenceId(nextCase.evidenceFacts[0].id);
    }
  };

  return (
    <section
      id="ai-ops"
      className="relative py-24 sm:py-28 border-t border-[#84b3ff]/8"
    >
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="grid items-start gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Left Column: Unified AI Investigator Workbench */}
          <div className="order-2 min-w-0 lg:order-1 lg:col-span-7">
            <Reveal variant="slide-left" delay={0.14}>
              <div className="argyron-glass-panel overflow-hidden rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#84b3ff]/12 bg-[#050a19]/92 px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <ArgyronLogoIcon className="h-5 w-5" />
                    <div>
                      <div className="text-xs font-medium text-white">
                        Unified AI Investigator
                      </div>
                      <div className="font-mono text-[10px] text-[#7e95bc]">
                        Illustrative Demonstration · Verified Evidence vs AI Synthesis
                      </div>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#8ec0ff]/25 bg-[#0a1738] px-2.5 py-0.5 font-mono text-[10px] text-[#a9ccff]">
                    <CheckSquare className="h-3 w-3" />
                    Human-Reviewed · Read-Only
                  </span>
                </div>

                {/* Investigation History + Stage Stepper */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#7eaaff]/10 bg-[#040919] px-5 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#7c95be] mr-1">
                      <History className="h-3.5 w-3.5" />
                      History:
                    </span>
                    {INVESTIGATIONS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectCase(item.id)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-xs font-mono transition cursor-pointer",
                          activeCaseId === item.id
                            ? "border-[#9bc5ff]/55 bg-[#122654] text-white"
                            : "border-[#7eaaff]/15 bg-[#071026] text-[#8ba3c9] hover:text-white"
                        )}
                      >
                        {item.code}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setAutoAdvance((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#7eaaff]/18 bg-[#071026] px-2.5 py-1 font-mono text-[10.5px] text-[#a9c7f8] transition hover:text-white cursor-pointer"
                  >
                    {autoAdvance ? (
                      <>
                        <Pause className="h-3 w-3" />
                        Auto-Flow
                      </>
                    ) : (
                      <>
                        <Play className="h-3 w-3" />
                        Step Mode
                      </>
                    )}
                  </button>
                </div>

                {/* 4-Stage Reasoning Progression Bar */}
                <div className="grid grid-cols-2 gap-1.5 border-b border-[#7eaaff]/10 bg-[#030817] px-5 py-2.5 sm:grid-cols-4">
                  {REASONING_STAGES.map((st, idx) => {
                    const isCurrent = stageIdx === idx;
                    const isCompleted = idx < stageIdx;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          setAutoAdvance(false);
                          setStageIdx(idx);
                        }}
                        className={cn(
                          "rounded-lg border px-2.5 py-1.5 text-left font-mono text-[10px] transition cursor-pointer",
                          isCurrent
                            ? "border-[#9ec4ff]/60 bg-[#122758] text-white"
                            : isCompleted
                            ? "border-[#7eaaff]/25 bg-[#091533] text-[#a9c8f7]"
                            : "border-white/8 bg-[#050b1c] text-[#6d86b0] hover:text-[#a8c2eb]"
                        )}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>

                <div className="argyron-grid-subtle bg-[#030714]/92 p-5 sm:p-6 space-y-5">
                  {/* Dynamic Correlation Graph */}
                  <div className="rounded-xl border border-[#7eaaff]/14 bg-[#040919]/92 p-3">
                    <svg
                      viewBox="0 0 640 245"
                      className="h-[205px] sm:h-[225px] w-full"
                      preserveAspectRatio="xMidYMid meet"
                      role="img"
                      aria-label="Illustrative cross-domain convergence from FinOps, Security, SRE, and Digital Twin into ARGYRON AI Investigator"
                    >
                      {SOURCE_STREAMS.map((src, idx) => {
                        const isActive = activeCase.activeDomains.includes(src.id);
                        const path = `M 164 ${src.y} C 260 ${src.y}, 280 124, 360 124`;
                        return (
                          <g key={src.id}>
                            <path
                              d={path}
                              fill="none"
                              stroke={
                                isActive
                                  ? "rgba(154, 200, 255, 0.68)"
                                  : "rgba(116, 158, 235, 0.14)"
                              }
                              strokeWidth={isActive ? 2 : 1}
                            />
                            {isActive && !shouldReduceMotion ? (
                              <circle r="3.1" fill="#f0f7ff">
                                <animateMotion
                                  dur={`${1.9 + idx * 0.3}s`}
                                  repeatCount="indefinite"
                                  path={path}
                                />
                              </circle>
                            ) : null}

                            <rect
                              x="20"
                              y={src.y - 18}
                              width="144"
                              height="36"
                              rx="9"
                              fill={isActive ? "#0e1f48" : "#070f24"}
                              stroke={
                                isActive
                                  ? "rgba(166, 206, 255, 0.58)"
                                  : "rgba(116, 158, 235, 0.18)"
                              }
                            />
                            <circle
                              cx="37"
                              cy={src.y}
                              r="3.5"
                              fill={isActive ? "#b8d8ff" : "#5a76a6"}
                            />
                            <text
                              x="50"
                              y={src.y + 4}
                              fill={isActive ? "#ffffff" : "#88a0c7"}
                              fontSize="11.5"
                              fontWeight="500"
                            >
                              {src.label}
                            </text>
                          </g>
                        );
                      })}

                      {/* Central AI Investigator Core */}
                      <motion.rect
                        x="360"
                        y="64"
                        width="255"
                        height="120"
                        rx="14"
                        fill="#0a1636"
                        stroke="rgba(166, 206, 255, 0.62)"
                        strokeWidth="1.5"
                        animate={
                          shouldReduceMotion
                            ? undefined
                            : { strokeOpacity: [0.45, 0.9, 0.45] }
                        }
                        transition={{ duration: 3.2, repeat: Infinity }}
                      />
                      <text
                        x="382"
                        y="95"
                        fill="#9ec4ff"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        CORRELATION CORE · {activeCase.code}
                      </text>
                      <text
                        x="382"
                        y="118"
                        fill="#ffffff"
                        fontSize="13.5"
                        fontWeight="600"
                      >
                        ARGYRON AI Investigator
                      </text>
                      <text x="382" y="139" fill="#a8c3ee" fontSize="10.5">
                        Stage: {REASONING_STAGES[stageIdx].label}
                      </text>
                      <text
                        x="382"
                        y="162"
                        fill="#7ea6e8"
                        fontSize="9.5"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {activeCase.activeDomains.length} SOURCES · NO AUTO-MUTATION
                      </text>
                    </svg>
                  </div>

                  {/* Interactive Evidence Inspection vs AI Hypothesis & Human Steps */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#84b3ff]/22 bg-[#060f26] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#9ec4ff]">
                          <FileCheck2 className="h-3.5 w-3.5" />
                          Connected Evidence
                        </span>
                        <span className="rounded bg-[#0d1f47] px-2 py-0.5 font-mono text-[9.5px] text-[#cde2ff]">
                          GROUNDED FACTS
                        </span>
                      </div>

                      <div className="mt-3 space-y-2">
                        {activeCase.evidenceFacts.map((item) => {
                          const isSelected = selectedEvidenceId === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSelectedEvidenceId(item.id)}
                              className={cn(
                                "w-full rounded-lg border p-2.5 text-left text-xs transition cursor-pointer",
                                isSelected
                                  ? "border-[#9bc5ff]/55 bg-[#0e1f48]"
                                  : "border-[#7eaaff]/12 bg-[#040a1b] hover:border-[#7eaaff]/30"
                              )}
                            >
                              <div className="flex items-center gap-2">
                                <AwsServiceIcon
                                  kind={item.awsKind}
                                  withBadge={false}
                                  className="h-3.5 w-3.5"
                                />
                                <span className="font-mono text-[10px] uppercase tracking-wider text-[#88b2f5]">
                                  {item.domain}
                                </span>
                              </div>
                              <p className="mt-1.5 leading-relaxed text-[#cfdcf2]">
                                {item.fact}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#9ec4ff]/28 bg-gradient-to-b from-[#0b1838] to-[#060d21] p-4 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#dbeafe]">
                            <ArgyronLogoIcon className="h-3.5 w-3.5" />
                            Root-Cause Hypothesis
                          </span>
                          <span className="rounded border border-[#9ec4ff]/30 bg-[#142a5c] px-2 py-0.5 font-mono text-[9.5px] text-white">
                            AI SYNTHESIS
                          </span>
                        </div>

                        <p className="mt-2.5 text-xs leading-relaxed text-[#dbe7fc]">
                          {activeCase.hypothesis}
                        </p>

                        <div className="mt-3 space-y-1.5">
                          <div className="font-mono text-[9.5px] uppercase tracking-wider text-[#87a9df]">
                            Recommended Verification Steps
                          </div>
                          {activeCase.steps.map((step) => (
                            <div
                              key={step}
                              className="flex items-start gap-2 text-[11.5px] text-[#bfd2f0]"
                            >
                              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#8ec0ff]" />
                              <span>{step}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="mt-4 rounded-lg border border-[#8ec0ff]/20 bg-[#050b1c]/90 p-3">
                        <div className="font-mono text-[10px] uppercase tracking-wider text-[#99c0ff]">
                          Human-Reviewed Recommendation
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#a8bddf]">
                          {activeCase.humanRecommendation}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>

          {/* Right Column: Narrative + 6 Capabilities */}
          <div className="order-1 min-w-0 lg:order-2 lg:col-span-5">
            <Reveal variant="slide-right">
              <SectionHeading
                eyebrow="05 · AI Operations Intelligence"
                title={
                  <>
                    Unified reasoning with{" "}
                    <span className="argyron-gradient-text">
                      verifiable boundaries
                    </span>
                  </>
                }
                description="ARGYRON’s AI Investigator correlates signals across FinOps, Security, SRE, and your Digital Twin—explicitly separating verified telemetry evidence from generated hypotheses while keeping human engineers in full control."
              />
            </Reveal>

            <Reveal variant="slide-right" delay={0.12}>
              <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {AI_OPS_CAPABILITIES.map((cap) => (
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
        </div>
      </div>
    </section>
  );
}
