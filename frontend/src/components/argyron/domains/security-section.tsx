"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  Lock,
} from "lucide-react";
import { AwsServiceIcon, type AwsServiceKind } from "@/components/argyron/aws-icons";
import { Reveal, SectionHeading } from "@/components/argyron/motion-primitives";
import { cn } from "@/lib/utils";

const SECURITY_CAPABILITIES = [
  {
    title: "Cloud Security Posture",
    detail: "Continuous visibility into IAM boundaries, encryption, and ingress exposure.",
  },
  {
    title: "Security Findings",
    detail: "Deduplicated posture signals anchored directly to discovered cloud assets.",
  },
  {
    title: "Risk Classification",
    detail: "Contextual prioritization combining configuration state and network reachability.",
  },
  {
    title: "Affected Resources",
    detail: "Trace linked roles, buckets, clusters, and downstream blast-radius paths.",
  },
  {
    title: "Evidence-Based Investigation",
    detail: "Inspect policy statements and configuration snapshots backing every finding.",
  },
  {
    title: "Remediation Guidance",
    detail: "Actionable review checklists engineered for human verification before change.",
  },
];

interface SecurityNode {
  id: string;
  label: string;
  awsKind: AwsServiceKind;
  boundary: "Perimeter" | "Identity" | "Compute" | "Data Vault";
  tier: "elevated" | "guarded" | "verified";
  x: number;
  y: number;
  evidence: string;
  guidance: string;
  blastChain: string[];
}

const SECURITY_NODES: SecurityNode[] = [
  {
    id: "alb",
    label: "Ingress Edge ALB",
    awsKind: "alb",
    boundary: "Perimeter",
    tier: "verified",
    x: 84,
    y: 148,
    evidence: "TLS 1.3 security policy enforced; WAF rate threshold active on public listener.",
    guidance: "Maintain listener posture and automated certificate renewal monitoring.",
    blastChain: ["alb", "eks"],
  },
  {
    id: "iam",
    label: "Pipeline Exec Role",
    awsKind: "iam",
    boundary: "Identity",
    tier: "elevated",
    x: 238,
    y: 72,
    evidence: "Wildcard object-read statement covers two artifact prefixes across shared store.",
    guidance: "Scope IAM policy Resource ARNs to workload-specific bucket prefixes after owner review.",
    blastChain: ["iam", "eks", "s3", "kms"],
  },
  {
    id: "eks",
    label: "EKS Worker Mesh",
    awsKind: "eks",
    boundary: "Compute",
    tier: "guarded",
    x: 248,
    y: 220,
    evidence: "Pod execution inherits Pipeline Exec Role; east-west security group permits telemetry port.",
    guidance: "Migrate pods to scoped IRSA service accounts and tighten collector CIDR rule.",
    blastChain: ["iam", "eks", "aurora", "s3"],
  },
  {
    id: "kms",
    label: "KMS Key Boundary",
    awsKind: "kms",
    boundary: "Identity",
    tier: "verified",
    x: 420,
    y: 72,
    evidence: "Annual CMK key rotation verified; decrypt grants restricted to production VPC endpoints.",
    guidance: "Preserve key policy boundary and verify condition keys during role split.",
    blastChain: ["iam", "kms", "s3"],
  },
  {
    id: "aurora",
    label: "Aurora Ledger",
    awsKind: "aurora",
    boundary: "Data Vault",
    tier: "verified",
    x: 432,
    y: 220,
    evidence: "Storage encryption active; private subnet isolation blocks external internet routing.",
    guidance: "No structural exposure found; continue periodic IAM DB-auth audit.",
    blastChain: ["eks", "aurora"],
  },
  {
    id: "s3",
    label: "S3 Archive Vault",
    awsKind: "s3",
    boundary: "Data Vault",
    tier: "guarded",
    x: 560,
    y: 148,
    evidence: "Public access blocked; inherits internal read path from Pipeline Exec Role.",
    guidance: "Verify prefix-scoped bucket policy alongside Pipeline Exec Role revision.",
    blastChain: ["iam", "kms", "s3"],
  },
];

const POSTURE_EDGES: Array<[string, string]> = [
  ["alb", "eks"],
  ["iam", "eks"],
  ["iam", "kms"],
  ["iam", "s3"],
  ["kms", "s3"],
  ["eks", "aurora"],
  ["eks", "s3"],
];

export function SecuritySection() {
  const shouldReduceMotion = useReducedMotion();
  const [filterTier, setFilterTier] = React.useState<
    "all" | "elevated" | "guarded" | "verified"
  >("all");
  const [selectedId, setSelectedId] = React.useState<string>("iam");

  const activeNode =
    SECURITY_NODES.find((node) => node.id === selectedId) ?? SECURITY_NODES[1];

  return (
    <section
      id="security"
      className="relative py-24 sm:py-28 border-t border-[#84b3ff]/8"
    >
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Left Column: Blast-Radius & IAM Boundary Explorer */}
          <div className="order-2 min-w-0 lg:order-1 lg:col-span-7">
            <Reveal variant="slide-left" delay={0.14}>
              <div className="argyron-glass-panel overflow-hidden rounded-2xl">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#84b3ff]/12 bg-[#050a19]/92 px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <AwsServiceIcon kind="iam" />
                    <div>
                      <div className="text-xs font-medium text-white">
                        Posture &amp; Blast-Radius Explorer
                      </div>
                      <div className="font-mono text-[10px] text-[#7e95bc]">
                        Illustrative Posture Model · Not Live AWS Findings
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#7eaaff]/18 bg-[#040918] p-0.5">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "elevated", label: "Elevated" },
                        { id: "guarded", label: "Guarded" },
                        { id: "verified", label: "Verified" },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilterTier(tab.id)}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer",
                          filterTier === tab.id
                            ? "bg-[#132550] text-white"
                            : "text-[#8ba2c7] hover:text-white"
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="argyron-grid-subtle bg-[#030714]/92 p-5 sm:p-6 space-y-4">
                  {/* Trust Boundary & Blast-Radius Topology Stage */}
                  <div className="relative h-[300px] w-full overflow-hidden rounded-xl border border-[#7eaaff]/14 bg-[#040919]/94">
                    {/* Subtle sweeping posture verification scanner */}
                    {!shouldReduceMotion ? (
                      <motion.div
                        aria-hidden="true"
                        animate={{ x: ["-25%", "125%"] }}
                        transition={{
                          duration: 6.2,
                          repeat: Infinity,
                          ease: "linear",
                        }}
                        className="pointer-events-none absolute inset-y-0 w-24"
                        style={{
                          background:
                            "linear-gradient(90deg, transparent 0%, rgba(122, 178, 255, 0.08) 55%, rgba(206, 230, 255, 0.16) 98%, transparent 100%)",
                        }}
                      />
                    ) : null}

                    <svg
                      viewBox="0 0 640 296"
                      className="relative z-10 h-full w-full"
                      preserveAspectRatio="xMidYMid meet"
                      role="img"
                      aria-label="Illustrative cloud security trust boundaries and blast-radius propagation graph"
                    >
                      {/* Trust Boundary Zone Columns */}
                      <rect x="16" y="16" width="136" height="264" rx="12" fill="rgba(12, 24, 56, 0.25)" stroke="rgba(126, 174, 255, 0.1)" />
                      <text x="84" y="34" textAnchor="middle" fill="#6d87b3" fontSize="9" fontFamily="JetBrains Mono, monospace">
                        PERIMETER
                      </text>

                      <rect x="164" y="16" width="302" height="264" rx="12" fill="rgba(12, 24, 56, 0.2)" stroke="rgba(126, 174, 255, 0.1)" />
                      <text x="315" y="34" textAnchor="middle" fill="#6d87b3" fontSize="9" fontFamily="JetBrains Mono, monospace">
                        IAM &amp; COMPUTE BOUNDARY
                      </text>

                      <rect x="478" y="16" width="146" height="264" rx="12" fill="rgba(12, 24, 56, 0.25)" stroke="rgba(126, 174, 255, 0.1)" />
                      <text x="551" y="34" textAnchor="middle" fill="#6d87b3" fontSize="9" fontFamily="JetBrains Mono, monospace">
                        DATA VAULT
                      </text>

                      {/* Blast-Radius Propagation Conduits */}
                      {POSTURE_EDGES.map(([aId, bId], idx) => {
                        const a = SECURITY_NODES.find((n) => n.id === aId)!;
                        const b = SECURITY_NODES.find((n) => n.id === bId)!;
                        const inChain =
                          activeNode.blastChain.includes(aId) &&
                          activeNode.blastChain.includes(bId);
                        const midX = (a.x + b.x) / 2;
                        const midY = (a.y + b.y) / 2 - 14;
                        const pathD = `M ${a.x} ${a.y} Q ${midX} ${midY} ${b.x} ${b.y}`;
                        const edgeStroke = inChain
                          ? activeNode.tier === "elevated"
                            ? "rgba(245, 184, 72, 0.62)"
                            : "rgba(154, 200, 255, 0.68)"
                          : "rgba(116, 158, 235, 0.14)";

                        return (
                          <g key={`${aId}-${bId}`}>
                            <path
                              d={pathD}
                              fill="none"
                              stroke={edgeStroke}
                              strokeWidth={inChain ? 1.75 : 1}
                              strokeDasharray={inChain ? undefined : "4 4"}
                            />
                            {inChain && !shouldReduceMotion ? (
                              <circle
                                r="2.8"
                                fill={
                                  activeNode.tier === "elevated"
                                    ? "#fde68a"
                                    : "#dbeafe"
                                }
                              >
                                <animateMotion
                                  dur={`${2 + (idx % 3) * 0.45}s`}
                                  repeatCount="indefinite"
                                  path={pathD}
                                />
                              </circle>
                            ) : null}
                          </g>
                        );
                      })}

                      {/* Faceted Security Resource Nodes */}
                      {SECURITY_NODES.map((node) => {
                        const isSelected = node.id === activeNode.id;
                        const inBlastChain = activeNode.blastChain.includes(node.id);
                        const dimmed =
                          filterTier !== "all" && node.tier !== filterTier;

                        const tierColor =
                          node.tier === "elevated"
                            ? "#eab308"
                            : node.tier === "guarded"
                            ? "#7cb3ff"
                            : "#4ade80";

                        return (
                          <g
                            key={node.id}
                            className="cursor-pointer"
                            opacity={dimmed ? 0.32 : 1}
                            onClick={() => setSelectedId(node.id)}
                          >
                            {inBlastChain ? (
                              <circle
                                cx={node.x}
                                cy={node.y}
                                r={isSelected ? 34 : 27}
                                fill="none"
                                stroke={
                                  activeNode.tier === "elevated"
                                    ? "rgba(234, 179, 8, 0.32)"
                                    : "rgba(147, 197, 253, 0.28)"
                                }
                                strokeDasharray="3 4"
                              />
                            ) : null}

                            <rect
                              x={node.x - 58}
                              y={node.y - 22}
                              width="116"
                              height="44"
                              rx="10"
                              fill={isSelected ? "#10214a" : "#071026"}
                              stroke={
                                isSelected
                                  ? tierColor
                                  : inBlastChain
                                  ? "rgba(154, 200, 255, 0.45)"
                                  : "rgba(116, 158, 235, 0.2)"
                              }
                              strokeWidth={isSelected ? 1.6 : 1}
                            />

                            <circle
                              cx={node.x - 44}
                              cy={node.y - 4}
                              r="3.5"
                              fill={tierColor}
                            />
                            <text
                              x={node.x - 35}
                              y={node.y - 1}
                              fill="#ffffff"
                              fontSize="10"
                              fontWeight="600"
                            >
                              {node.label}
                            </text>
                            <text
                              x={node.x - 35}
                              y={node.y + 13}
                              fill="#89a1c9"
                              fontSize="8.5"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {node.boundary.toUpperCase()}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {/* Quick Resource Selector Pills with Official AWS Icons */}
                  <div className="flex flex-wrap gap-2">
                    {SECURITY_NODES.map((node) => (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setSelectedId(node.id)}
                        className={cn(
                          "inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition cursor-pointer",
                          selectedId === node.id
                            ? "border-[#9bc5ff]/55 bg-[#112452] text-white"
                            : "border-[#7eaaff]/15 bg-[#060d21] text-[#8fa5cb] hover:text-white"
                        )}
                      >
                        <AwsServiceIcon
                          kind={node.awsKind}
                          withBadge={false}
                          className="h-3.5 w-3.5"
                        />
                        <span>{node.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Evidence-Backed Inspection & Remediation Guidance */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#7eaaff]/16 bg-[#060d21] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#95b8f5]">
                          <FileSearch className="h-3.5 w-3.5" />
                          Posture Evidence
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                            activeNode.tier === "elevated"
                              ? "border border-amber-300/28 bg-amber-400/12 text-amber-200"
                              : activeNode.tier === "guarded"
                              ? "border border-[#7eb0ff]/28 bg-[#5e97ff]/15 text-[#bfd8ff]"
                              : "border border-emerald-300/25 bg-emerald-400/12 text-emerald-200"
                          )}
                        >
                          {activeNode.tier === "elevated" ? (
                            <AlertTriangle className="h-2.5 w-2.5" />
                          ) : (
                            <CheckCircle2 className="h-2.5 w-2.5" />
                          )}
                          {activeNode.tier}
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-center gap-2">
                        <AwsServiceIcon kind={activeNode.awsKind} />
                        <div>
                          <div className="text-xs font-medium text-white">
                            {activeNode.label}
                          </div>
                          <div className="font-mono text-[10px] text-[#7d97c2]">
                            Blast-Radius Scope: {activeNode.blastChain.length}{" "}
                            resources
                          </div>
                        </div>
                      </div>
                      <p className="mt-2.5 text-xs leading-relaxed text-[#95a6c4]">
                        {activeNode.evidence}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#7eaaff]/16 bg-[#060d21] p-4 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#95b8f5]">
                          <Lock className="h-3.5 w-3.5" />
                          Human-Reviewed Remediation Guidance
                        </div>
                        <p className="mt-2.5 text-xs leading-relaxed text-[#c6d7f2]">
                          {activeNode.guidance}
                        </p>
                      </div>
                      <div className="mt-3 rounded-lg border border-[#7eaaff]/12 bg-[#040919] px-3 py-2 font-mono text-[10px] text-[#839ec9]">
                        Advisory posture guidance · Requires engineering review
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
                eyebrow="02 · Cloud Security Intelligence"
                title={
                  <>
                    Evidence-first{" "}
                    <span className="argyron-gradient-text">
                      posture visibility
                    </span>
                  </>
                }
                description="Evaluate cloud security findings inside real IAM and network trust boundaries—connecting configuration evidence to affected blast-radius paths without noisy alerts."
              />
            </Reveal>

            <Reveal variant="slide-right" delay={0.12}>
              <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {SECURITY_CAPABILITIES.map((cap) => (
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
