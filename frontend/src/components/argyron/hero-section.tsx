"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { HeroHorizonAtmosphere } from "@/components/argyron/atmosphere";
import { AwsServiceIcon, type AwsServiceKind } from "@/components/argyron/aws-icons";
import { ArgyronLogoIcon } from "@/components/argyron/brand-mark";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface HeroSectionProps {
  revealed?: boolean;
  onGetStarted?: () => void;
  onExplorePlatform: () => void;
}

interface TelemetryDomainNode {
  id: string;
  sectionId: string;
  name: string;
  shortName: string;
  roleTag: string;
  signalLabel: string;
  insight: string;
  correlatedWith: string[];
  sourceKind: AwsServiceKind;
  sourceLabel: string;
  cx: number;
  cy: number;
  sourceX: number;
  sourceY: number;
}

const DOMAIN_NODES: TelemetryDomainNode[] = [
  {
    id: "finops",
    sectionId: "finops",
    name: "FinOps Intelligence",
    shortName: "FinOps Intelligence",
    roleTag: "COST & ATTRIBUTION",
    signalLabel: "Billing & Utilization Correlation",
    insight:
      "Attributes compute, storage, and cross-AZ spend directly to live workload clusters and scaling events.",
    correlatedWith: ["Infrastructure Digital Twin", "SRE & Reliability"],
    sourceKind: "cost",
    sourceLabel: "AWS Cost & Usage",
    cx: 225,
    cy: 112,
    sourceX: 62,
    sourceY: 66,
  },
  {
    id: "security",
    sectionId: "security",
    name: "Cloud Security Intelligence",
    shortName: "Cloud Security",
    roleTag: "POSTURE & BOUNDARIES",
    signalLabel: "IAM & Exposure Blast-Radius",
    insight:
      "Links IAM permissions, KMS posture, and ingress boundaries to affected downstream cloud workloads.",
    correlatedWith: ["Infrastructure Digital Twin", "AI Operations"],
    sourceKind: "iam",
    sourceLabel: "IAM & KMS Posture",
    cx: 675,
    cy: 112,
    sourceX: 838,
    sourceY: 66,
  },
  {
    id: "sre",
    sectionId: "sre",
    name: "SRE & Reliability Intelligence",
    shortName: "SRE & Reliability",
    roleTag: "SPANS & DEPENDENCIES",
    signalLabel: "Health, Logs & Latency Traces",
    insight:
      "Correlates service saturation, tail latency drift, and log bursts across upstream and downstream paths.",
    correlatedWith: ["FinOps Intelligence", "Infrastructure Digital Twin"],
    sourceKind: "otel",
    sourceLabel: "OpenTelemetry",
    cx: 225,
    cy: 274,
    sourceX: 62,
    sourceY: 320,
  },
  {
    id: "twin",
    sectionId: "digital-twin",
    name: "Infrastructure Digital Twin",
    shortName: "Infrastructure Twin",
    roleTag: "2D / 3D RESOURCE GRAPH",
    signalLabel: "AWS Account & VPC Topology",
    insight:
      "Maintains a spatial graph of accounts, regions, VPCs, compute clusters, and live health overlays.",
    correlatedWith: ["FinOps Intelligence", "Cloud Security", "SRE & Reliability"],
    sourceKind: "org",
    sourceLabel: "AWS Orgs & VPC",
    cx: 675,
    cy: 274,
    sourceX: 838,
    sourceY: 320,
  },
  {
    id: "ai",
    sectionId: "ai-ops",
    name: "AI Operations — Central Intelligence Engine",
    shortName: "AI Operations",
    roleTag: "CENTRAL CORRELATION ENGINE",
    signalLabel: "Cross-Domain AI Investigator",
    insight:
      "Fuses verified signals from all four operational domains into contextual root-cause hypotheses for human review.",
    correlatedWith: ["FinOps", "Cloud Security", "SRE", "Digital Twin"],
    sourceKind: "cloudwatch",
    sourceLabel: "Telemetry Core",
    cx: 450,
    cy: 192,
    sourceX: 450,
    sourceY: 192,
  },
];

const CORE_FILAMENTS: Array<{
  from: string;
  to: string;
  bend: number;
  isPrimary?: boolean;
}> = [
  { from: "finops", to: "ai", bend: -26, isPrimary: true },
  { from: "security", to: "ai", bend: -26, isPrimary: true },
  { from: "sre", to: "ai", bend: 26, isPrimary: true },
  { from: "twin", to: "ai", bend: 26, isPrimary: true },
  { from: "finops", to: "security", bend: -36 },
  { from: "sre", to: "twin", bend: 36 },
  { from: "finops", to: "sre", bend: -32 },
  { from: "security", to: "twin", bend: 32 },
];

export function HeroSection({
  revealed = true,
  onExplorePlatform,
}: HeroSectionProps) {
  const shouldReduceMotion = useReducedMotion();
  const [activeId, setActiveId] = React.useState<string>("ai");
  const [autoCycle, setAutoCycle] = React.useState(true);

  React.useEffect(() => {
    if (!autoCycle || shouldReduceMotion) return;
    const order = ["ai", "finops", "security", "sre", "twin"];
    const timer = window.setInterval(() => {
      setActiveId((prev) => {
        const idx = order.indexOf(prev);
        return order[(idx + 1) % order.length];
      });
    }, 3400);
    return () => window.clearInterval(timer);
  }, [autoCycle, shouldReduceMotion]);

  const activeNode =
    DOMAIN_NODES.find((node) => node.id === activeId) ?? DOMAIN_NODES[4];

  const getNodeById = (id: string) =>
    DOMAIN_NODES.find((node) => node.id === id)!;

  return (
    <section
      id="top"
      className="relative overflow-hidden pt-[162px] pb-20 sm:pt-[200px] sm:pb-24"
    >
      <HeroHorizonAtmosphere />

      <div className="relative z-10 mx-auto max-w-[1200px] px-5 sm:px-8">
        {/* Centered Hero Composition */}
        <div className="mx-auto flex max-w-[780px] flex-col items-center text-center">
          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
            animate={
              revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }
            }
            transition={{
              duration: 0.55,
              delay: revealed ? 0.12 : 0,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <Badge variant="glass" className="px-4 py-1.5 text-[12.5px]">
              <ArgyronLogoIcon className="h-3.5 w-3.5" />
              <span>Unified Cloud Intelligence</span>
            </Badge>
          </motion.div>

          <motion.h1
            initial={
              shouldReduceMotion
                ? false
                : { opacity: 0, y: 20, letterSpacing: "-0.015em" }
            }
            animate={
              revealed
                ? { opacity: 1, y: 0, letterSpacing: "-0.035em" }
                : { opacity: 0, y: 20, letterSpacing: "-0.015em" }
            }
            transition={{
              duration: 0.72,
              delay: revealed ? 0.22 : 0,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="mt-7 font-display text-[clamp(2.05rem,6.4vw,4.15rem)] font-semibold leading-[1.07] tracking-[-0.035em] text-white"
          >
            <span className="block">
              Tomorrow is{" "}
              <span className="argyron-gradient-text">Already</span>
            </span>
            <span className="block">
              in{" "}
              <span className="argyron-gradient-text">Your Telemetry</span>
            </span>
          </motion.h1>

          <motion.p
            initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
            animate={
              revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }
            }
            transition={{
              duration: 0.65,
              delay: revealed ? 0.34 : 0,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="mt-6 max-w-[540px] text-[15px] leading-[1.68] text-[#95a6c4] sm:text-[16px]"
          >
            ARGYRON connects financial, security, reliability, infrastructure,
            and AI operational intelligence into one unified view—turning
            distributed cloud telemetry into structured, evidence-backed clarity.
          </motion.p>

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 14 }}
            animate={
              revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }
            }
            transition={{
              duration: 0.65,
              delay: revealed ? 0.44 : 0,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3.5"
          >
            <Link
              href="/signup"
              className={cn(
                buttonVariants({ size: "lg", variant: "default" }),
                "h-11 rounded-[10px] px-6 text-[14px]"
              )}
            >
              Get Started
            </Link>
            <Button
              size="lg"
              variant="secondary"
              onClick={onExplorePlatform}
              className="h-11 rounded-[10px] px-6 text-[14px]"
            >
              Explore Platform
            </Button>
          </motion.div>
        </div>

        {/* Lower Framed Showcase Window: Multi-Layered Unified Telemetry Graph */}
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 26 }}
          animate={
            revealed ? { opacity: 1, y: 0 } : { opacity: 0, y: 26 }
          }
          transition={{
            duration: 0.85,
            delay: revealed ? 0.56 : 0,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="relative mx-auto mt-14 max-w-[1080px] sm:mt-16"
        >
          <div
            className="pointer-events-none absolute -top-px inset-x-12 h-px overflow-hidden bg-gradient-to-r from-transparent via-[#a9cbff]/65 to-transparent"
            aria-hidden="true"
          >
            {!shouldReduceMotion ? (
              <div className="animate-argyron-sheen h-full w-32 bg-gradient-to-r from-transparent via-white/90 to-transparent" />
            ) : null}
          </div>

          <div className="argyron-glass-panel overflow-hidden rounded-2xl">
            {/* Showcase Window Chrome Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#84b3ff]/12 bg-[#040918]/88 px-5 py-3.5">
              <div className="flex items-center gap-3">
                <ArgyronLogoIcon className="h-4.5 w-4.5" />
                <span className="font-display text-xs font-semibold tracking-[0.14em] text-white uppercase">
                  ARGYRON
                </span>
                <span className="text-[#4f6387]">/</span>
                <span className="text-xs text-[#9cb1d4]">
                  Unified Correlation Fabric
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="whitespace-nowrap rounded-full border border-[#7eaaff]/18 bg-[#09142e] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#8db2ee]">
                  <span className="sm:hidden">Illustrative Model</span>
                  <span className="hidden sm:inline">Illustrative Architecture View</span>
                </span>
                <button
                  type="button"
                  onClick={() => setAutoCycle((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#7eaaff]/18 bg-[#081229] px-2.5 py-1 text-[11px] text-[#bdd4fa] transition hover:border-[#8cb9ff]/40 hover:text-white cursor-pointer"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-1.5 w-1.5 rounded-full transition-colors",
                      autoCycle
                        ? "bg-[#7cb3ff] shadow-[0_0_8px_rgba(124,179,255,0.9)] animate-pulse motion-reduce:animate-none"
                        : "bg-[#64748b]"
                    )}
                  />
                  {autoCycle ? "Live Signal Flow" : "Manual Inspect"}
                </button>
              </div>
            </div>

            {/* Redesigned Multi-Layer Enterprise Telemetry Visualization */}
            <div className="relative bg-[#040816]/95 p-4 sm:p-6">
              <div className="argyron-grid-subtle relative overflow-hidden rounded-xl border border-[#7eaaff]/14 bg-[#030714]/95">
                {/* Ambient Central Cobalt Bloom */}
                <div
                  className="pointer-events-none absolute left-1/2 top-1/2 h-[300px] w-[480px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[78px]"
                  style={{
                    background:
                      "radial-gradient(circle, rgba(75, 131, 242, 0.28) 0%, rgba(16, 38, 96, 0.1) 58%, transparent 82%)",
                  }}
                />

                {/* Outer Telemetry Sources Strip on Mobile / Integrated SVG Layer on Desktop */}
                <div className="relative h-[370px] w-full sm:h-[400px]">
                  <svg
                    viewBox="0 0 900 385"
                    className="h-full w-full"
                    preserveAspectRatio="xMidYMid meet"
                    role="img"
                    aria-label="Multi-layered ARGYRON enterprise correlation topology uniting FinOps, Cloud Security, SRE, Infrastructure Digital Twin, and AI Operations"
                  >
                    <defs>
                      <radialGradient id="core-aura" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#9cc7ff" stopOpacity="0.34" />
                        <stop offset="55%" stopColor="#3b82f6" stopOpacity="0.12" />
                        <stop offset="100%" stopColor="#030714" stopOpacity="0" />
                      </radialGradient>
                      <linearGradient id="facet-fill" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#0d1b3e" />
                        <stop offset="100%" stopColor="#060d22" />
                      </linearGradient>
                      <linearGradient id="facet-fill-active" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#173068" />
                        <stop offset="100%" stopColor="#0b1838" />
                      </linearGradient>
                    </defs>

                    {/* Concentric Spatial Telemetry Strata */}
                    <ellipse
                      cx="450"
                      cy="192"
                      rx="315"
                      ry="148"
                      fill="none"
                      stroke="rgba(126, 174, 255, 0.08)"
                    />
                    <ellipse
                      cx="450"
                      cy="192"
                      rx="215"
                      ry="104"
                      fill="none"
                      stroke="rgba(126, 174, 255, 0.11)"
                      strokeDasharray="3 7"
                    />
                    <circle
                      cx="450"
                      cy="192"
                      r="116"
                      fill="url(#core-aura)"
                    />
                    <motion.circle
                      cx="450"
                      cy="192"
                      r="84"
                      fill="none"
                      stroke="rgba(164, 206, 255, 0.24)"
                      strokeDasharray="6 6"
                      animate={shouldReduceMotion ? undefined : { rotate: 360 }}
                      transition={{ duration: 48, repeat: Infinity, ease: "linear" }}
                      style={{ transformOrigin: "450px 192px" }}
                    />
                    <motion.circle
                      cx="450"
                      cy="192"
                      r="102"
                      fill="none"
                      stroke="rgba(130, 180, 255, 0.14)"
                      strokeDasharray="2 10"
                      animate={shouldReduceMotion ? undefined : { rotate: -360 }}
                      transition={{ duration: 72, repeat: Infinity, ease: "linear" }}
                      style={{ transformOrigin: "450px 192px" }}
                    />

                    {/* Outer Ingestion Channels (AWS & OpenTelemetry -> Domain Nodes) */}
                    {DOMAIN_NODES.filter((n) => n.id !== "ai").map((node, idx) => {
                      const isActive = activeId === node.id || activeId === "ai";
                      const pathD = `M ${node.sourceX} ${node.sourceY} Q ${(node.sourceX + node.cx) / 2} ${node.sourceY} ${node.cx} ${node.cy}`;
                      return (
                        <g key={`ingest-${node.id}`}>
                          <path
                            d={pathD}
                            fill="none"
                            stroke={
                              isActive
                                ? "rgba(134, 184, 255, 0.34)"
                                : "rgba(110, 152, 235, 0.12)"
                            }
                            strokeWidth="1.2"
                            strokeDasharray="3 4"
                          />
                          {!shouldReduceMotion && isActive ? (
                            <circle r="2.2" fill="#93c5fd">
                              <animateMotion
                                dur={`${2.8 + idx * 0.35}s`}
                                repeatCount="indefinite"
                                path={pathD}
                              />
                            </circle>
                          ) : null}

                          {/* Telemetry Source Anchor Node */}
                          <circle
                            cx={node.sourceX}
                            cy={node.sourceY}
                            r="14"
                            fill="#060e24"
                            stroke="rgba(130, 178, 255, 0.28)"
                          />
                          <circle
                            cx={node.sourceX}
                            cy={node.sourceY}
                            r="4"
                            fill="#7cb3ff"
                          />
                          <text
                            x={node.sourceX}
                            y={node.sourceY < 190 ? node.sourceY - 22 : node.sourceY + 28}
                            textAnchor="middle"
                            fill="#7e97c2"
                            fontSize="9.5"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {node.sourceLabel}
                          </text>
                        </g>
                      );
                    })}

                    {/* Inter-Domain & Central Engine Curved Correlation Filaments */}
                    {CORE_FILAMENTS.map((edge, idx) => {
                      const from = getNodeById(edge.from);
                      const to = getNodeById(edge.to);
                      const isHighlighted =
                        activeId === edge.from ||
                        activeId === edge.to ||
                        (activeId === "ai" && edge.isPrimary);

                      const midX = (from.cx + to.cx) / 2;
                      const midY = (from.cy + to.cy) / 2 + edge.bend;
                      const pathD = `M ${from.cx} ${from.cy} Q ${midX} ${midY} ${to.cx} ${to.cy}`;

                      return (
                        <g key={`${edge.from}-${edge.to}`}>
                          <path
                            d={pathD}
                            fill="none"
                            stroke={
                              isHighlighted
                                ? "rgba(156, 202, 255, 0.62)"
                                : "rgba(110, 152, 235, 0.14)"
                            }
                            strokeWidth={isHighlighted ? 1.85 : 1}
                          />
                          {!shouldReduceMotion && isHighlighted ? (
                            <circle r="3.1" fill="#ffffff">
                              <animateMotion
                                dur={`${2.1 + (idx % 3) * 0.45}s`}
                                repeatCount="indefinite"
                                path={pathD}
                              />
                            </circle>
                          ) : null}
                        </g>
                      );
                    })}

                    {/* Outer Four Architectural Hex-Faceted Domain Modules */}
                    {DOMAIN_NODES.filter((n) => n.id !== "ai").map((node) => {
                      const isActive = activeId === node.id;
                      const isConnected = activeId === "ai" || isActive;
                      // Precision chamfered polygon (no generic rectangle)
                      const polyPoints = `${node.cx - 78},${node.cy - 22} ${node.cx + 68},${node.cy - 22} ${node.cx + 84},${node.cy - 6} ${node.cx + 84},${node.cy + 22} ${node.cx - 68},${node.cy + 22} ${node.cx - 84},${node.cy + 6}`;

                      return (
                        <g
                          key={node.id}
                          className="cursor-pointer"
                          onMouseEnter={() => {
                            setAutoCycle(false);
                            setActiveId(node.id);
                          }}
                          onClick={() => {
                            setAutoCycle(false);
                            setActiveId(node.id);
                          }}
                        >
                          {isActive ? (
                            <polygon
                              points={`${node.cx - 84},${node.cy - 27} ${node.cx + 73},${node.cy - 27} ${node.cx + 90},${node.cy - 10} ${node.cx + 90},${node.cy + 27} ${node.cx - 73},${node.cy + 27} ${node.cx - 90},${node.cy + 10}`}
                              fill="rgba(116, 168, 255, 0.12)"
                              stroke="rgba(166, 206, 255, 0.42)"
                              strokeWidth="1"
                            />
                          ) : null}

                          <polygon
                            points={polyPoints}
                            fill={
                              isActive
                                ? "url(#facet-fill-active)"
                                : "url(#facet-fill)"
                            }
                            stroke={
                              isActive
                                ? "rgba(186, 218, 255, 0.85)"
                                : isConnected
                                ? "rgba(130, 178, 255, 0.36)"
                                : "rgba(116, 158, 235, 0.2)"
                            }
                            strokeWidth={isActive ? 1.5 : 1}
                          />

                          {/* Orbital Micro-Indicator Ring */}
                          <circle
                            cx={node.cx - 61}
                            cy={node.cy}
                            r="10"
                            fill="#091534"
                            stroke="rgba(148, 192, 255, 0.35)"
                          />
                          <circle
                            cx={node.cx - 61}
                            cy={node.cy}
                            r="3.5"
                            fill={isActive ? "#ffffff" : "#7cb3ff"}
                          />

                          <text
                            x={node.cx - 43}
                            y={node.cy - 3}
                            fill="#ffffff"
                            fontSize="12"
                            fontWeight="600"
                            fontFamily="Plus Jakarta Sans, Inter, sans-serif"
                          >
                            {node.shortName}
                          </text>
                          <text
                            x={node.cx - 43}
                            y={node.cy + 12}
                            fill="#88a4d2"
                            fontSize="8.8"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {node.roleTag}
                          </text>
                        </g>
                      );
                    })}

                    {/* Central Correlation Engine: AI Operations */}
                    {(() => {
                      const aiNode = getNodeById("ai");
                      const isActive = activeId === "ai";
                      return (
                        <g
                          className="cursor-pointer"
                          onMouseEnter={() => {
                            setAutoCycle(false);
                            setActiveId("ai");
                          }}
                          onClick={() => {
                            setAutoCycle(false);
                            setActiveId("ai");
                          }}
                        >
                          {/* Outer Octagonal Engine Housing */}
                          <polygon
                            points="450,126 504,148 526,192 504,236 450,258 396,236 374,192 396,148"
                            fill={isActive ? "#102350" : "#0a1636"}
                            stroke={
                              isActive
                                ? "rgba(210, 232, 255, 0.88)"
                                : "rgba(145, 190, 255, 0.45)"
                            }
                            strokeWidth={isActive ? 1.75 : 1.25}
                          />
                          {/* Inner Precision Aperture */}
                          <circle
                            cx="450"
                            cy="192"
                            r="42"
                            fill="#060f28"
                            stroke="rgba(164, 206, 255, 0.32)"
                          />
                          {/* ARGYRON Core Optical "A" Glyph */}
                          <path
                            d="M450 166L463 196H456.8L450 180L443.2 196H437L450 166Z"
                            fill="#eff6ff"
                          />
                          <circle cx="450" cy="184" r="2.5" fill="#7cb3ff" />
                          <text
                            x="450"
                            y="214"
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize="11"
                            fontWeight="600"
                            fontFamily="Plus Jakarta Sans, Inter, sans-serif"
                          >
                            AI Operations
                          </text>
                          <text
                            x="450"
                            y="227"
                            textAnchor="middle"
                            fill="#93b8f5"
                            fontSize="8.2"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {aiNode.roleTag.split(" ").slice(0, 2).join(" ")}
                          </text>
                        </g>
                      );
                    })()}
                  </svg>
                </div>

                {/* Bottom Active Domain Inspector Bar with Official Source Emblem */}
                <div className="flex flex-col gap-3 border-t border-[#7eaaff]/12 bg-[#050b1d]/94 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeNode.id}
                      initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                      className="flex items-start gap-3"
                    >
                      <AwsServiceIcon kind={activeNode.sourceKind} className="mt-0.5" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-sm font-semibold text-white">
                            {activeNode.name}
                          </span>
                          <span className="rounded bg-[#0d1d44] px-2 py-0.5 font-mono text-[10px] text-[#9ec2ff]">
                            {activeNode.signalLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[#95a6c4]">
                          {activeNode.insight}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#7a96c4]">
                          <span>Correlates with:</span>
                          {activeNode.correlatedWith.map((peer) => (
                            <span
                              key={peer}
                              className="rounded border border-[#7eaaff]/15 bg-[#08122b] px-1.5 py-0.5 text-[#a9c8f7]"
                            >
                              {peer}
                            </span>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  </AnimatePresence>

                  <button
                    type="button"
                    onClick={() => {
                      const target = document.getElementById(
                        activeNode.sectionId
                      );
                      target?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#8cb9ff]/25 bg-[#0b1736] px-3.5 py-2 text-xs font-medium text-[#dceaff] transition hover:border-[#a8ccff]/50 hover:bg-[#12224d] hover:text-white cursor-pointer"
                    )}
                  >
                    Inspect Domain
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
