"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  ChevronDown,
  Cpu,
  DollarSign,
  Layers,
  ShieldCheck,
} from "lucide-react";
import { markArrivalCompleted } from "@/components/argyron/arrival-sequence";
import { ArgyronLogoIcon, BrandMark } from "@/components/argyron/brand-mark";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface DomainPoint {
  id: string;
  code: string;
  label: string;
  shortLabel: string;
  roleTag: string;
  summary: string;
  peers: string[];
  icon: React.ComponentType<{ className?: string }>;
  cx: number;
  cy: number;
  labelDx: number;
  labelDy: number;
}

const DOMAIN_POINTS: DomainPoint[] = [
  {
    id: "finops",
    code: "01",
    label: "FinOps",
    shortLabel: "FinOps",
    roleTag: "COST & ATTRIBUTION",
    summary:
      "Attributes cross-AZ transfer and compute spend directly to live cloud clusters and workload scaling events.",
    peers: ["Digital Twin", "AI Operations"],
    icon: DollarSign,
    cx: 210,
    cy: 48,
    labelDx: 0,
    labelDy: -22,
  },
  {
    id: "security",
    code: "02",
    label: "Cloud Security",
    shortLabel: "Security",
    roleTag: "POSTURE & BOUNDARIES",
    summary:
      "Evaluates IAM permissions, KMS posture, and ingress boundaries with downstream blast-radius clarity.",
    peers: ["Digital Twin", "AI Operations"],
    icon: ShieldCheck,
    cx: 342,
    cy: 122,
    labelDx: 0,
    labelDy: 28,
  },
  {
    id: "sre",
    code: "03",
    label: "SRE & Reliability",
    shortLabel: "SRE",
    roleTag: "SPANS & LATENCY",
    summary:
      "Correlates service saturation, tail latency drift, and log anomalies across upstream dependency paths.",
    peers: ["FinOps", "Digital Twin"],
    icon: Activity,
    cx: 300,
    cy: 238,
    labelDx: 0,
    labelDy: 28,
  },
  {
    id: "twin",
    code: "04",
    label: "Digital Twin",
    shortLabel: "Digital Twin",
    roleTag: "2D / 3D TOPOLOGY",
    summary:
      "Maintains a spatial resource graph spanning AWS accounts, regions, VPCs, compute pools, and storage.",
    peers: ["FinOps", "Security", "SRE"],
    icon: Layers,
    cx: 120,
    cy: 238,
    labelDx: 0,
    labelDy: 28,
  },
  {
    id: "ai-ops",
    code: "05",
    label: "AI Operations",
    shortLabel: "AI Ops",
    roleTag: "CAUSAL ENGINE",
    summary:
      "Fuses verified cross-domain signals into evidence-backed root-cause hypotheses for human review.",
    peers: ["FinOps", "Security", "SRE", "Digital Twin"],
    icon: Cpu,
    cx: 78,
    cy: 122,
    labelDx: 0,
    labelDy: 28,
  },
];

const PEER_EDGES: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 0],
];

const AUTH_ROUTES = [
  { href: "/login", label: "Login" },
  { href: "/signup", label: "Sign Up" },
  { href: "/forgot-password", label: "Forgot Password" },
  { href: "/reset-password", label: "Reset Password" },
  { href: "/verify-email", label: "Email Verification" },
  { href: "/verify-mobile", label: "Mobile OTP" },
  { href: "/reset-password-success", label: "Reset Success" },
  { href: "/account-verification", label: "Account Verification" },
  { href: "/account-linking", label: "Account Linking" },
  { href: "/auth-failed", label: "Auth Failed" },
  { href: "/access-denied", label: "Access Denied" },
  { href: "/session-expired", label: "Session Expired" },
];

const CONSTELLATION_STARS = [
  { id: "cs1", left: "9%", top: "11%", size: 1.8, delay: 0.2 },
  { id: "cs2", left: "23%", top: "7%", size: 2.2, delay: 1.1 },
  { id: "cs3", left: "43%", top: "13%", size: 1.6, delay: 0.7 },
  { id: "cs4", left: "67%", top: "9%", size: 2.0, delay: 1.5 },
  { id: "cs5", left: "85%", top: "16%", size: 2.2, delay: 0.4 },
  { id: "cs6", left: "79%", top: "76%", size: 1.7, delay: 1.8 },
  { id: "cs7", left: "15%", top: "82%", size: 1.8, delay: 0.9 },
];

function FiveDomainConstellation() {
  const shouldReduceMotion = useReducedMotion();
  const [activeId, setActiveId] = React.useState<string>("ai-ops");
  const [paused, setPaused] = React.useState(false);

  React.useEffect(() => {
    if (paused || shouldReduceMotion) return;
    const ids = DOMAIN_POINTS.map((d) => d.id);
    const timer = window.setInterval(() => {
      setActiveId((prev) => {
        const idx = ids.indexOf(prev);
        return ids[(idx + 1) % ids.length];
      });
    }, 3400);
    return () => window.clearInterval(timer);
  }, [paused, shouldReduceMotion]);

  const activeDomain =
    DOMAIN_POINTS.find((d) => d.id === activeId) ?? DOMAIN_POINTS[4];

  return (
    <div className="argyron-glass-panel relative overflow-hidden rounded-2xl p-4 sm:p-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 -top-px h-px bg-gradient-to-r from-transparent via-[#a9cbff]/55 to-transparent"
      />

      {/* Visualizer Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#84b3ff]/12 pb-3">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2 items-center justify-center">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#7cb3ff] opacity-60 motion-reduce:hidden" />
            <span className="relative h-1.5 w-1.5 rounded-full bg-[#7cb3ff] shadow-[0_0_8px_rgba(124,179,255,0.9)]" />
          </span>
          <span className="font-mono text-[10.5px] uppercase tracking-[0.15em] text-[#8db2ee]">
            Five Unified Intelligence Domains
          </span>
        </div>
        <span className="rounded-full border border-[#84b3ff]/18 bg-[#07112b] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#829ecc]">
          Illustrative Topology
        </span>
      </div>

      {/* Layered Spatial Domain Graph */}
      <div className="argyron-grid-subtle relative mt-3 overflow-hidden rounded-xl border border-[#84b3ff]/12 bg-[#040917]/85 px-2 py-2">
        <div className="relative mx-auto h-[214px] w-full max-w-[420px]">
          <svg
            viewBox="0 0 420 286"
            className="h-full w-full"
            role="img"
            aria-label="ARGYRON five cloud intelligence domains telemetry visualization"
          >
            <defs>
              <radialGradient id="auth-core-aura" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#9cc7ff" stopOpacity="0.38" />
                <stop offset="52%" stopColor="#3b82f6" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#040917" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="auth-active-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#bae6fd" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Concentric Depth Halo & Rotating Orbital Reticles */}
            <circle cx="210" cy="148" r="124" fill="url(#auth-core-aura)" />
            <circle
              cx={activeDomain.cx}
              cy={activeDomain.cy}
              r="38"
              fill="url(#auth-active-glow)"
            />
            <ellipse
              cx="210"
              cy="148"
              rx="154"
              ry="108"
              fill="none"
              stroke="rgba(130, 178, 255, 0.11)"
              strokeDasharray="3 6"
            />
            <motion.circle
              cx="210"
              cy="148"
              r="72"
              fill="none"
              stroke="rgba(164, 206, 255, 0.24)"
              strokeDasharray="5 5"
              animate={shouldReduceMotion ? undefined : { rotate: 360 }}
              transition={{ duration: 42, repeat: Infinity, ease: "linear" }}
              style={{ transformOrigin: "210px 148px" }}
            />
            <motion.circle
              cx="210"
              cy="148"
              r="88"
              fill="none"
              stroke="rgba(130, 178, 255, 0.14)"
              strokeDasharray="2 9"
              animate={shouldReduceMotion ? undefined : { rotate: -360 }}
              transition={{ duration: 64, repeat: Infinity, ease: "linear" }}
              style={{ transformOrigin: "210px 148px" }}
            />

            {/* Peer Mesh Perimeter Curves */}
            {PEER_EDGES.map(([aIdx, bIdx]) => {
              const a = DOMAIN_POINTS[aIdx];
              const b = DOMAIN_POINTS[bIdx];
              const isEdgeActive =
                a.id === activeId || b.id === activeId;
              const midX = (a.cx + b.cx) / 2;
              const midY = (a.cy + b.cy) / 2;
              const ctrlX = midX + (midX - 210) * 0.12;
              const ctrlY = midY + (midY - 148) * 0.12;
              return (
                <path
                  key={`peer-${a.id}-${b.id}`}
                  d={`M ${a.cx} ${a.cy} Q ${ctrlX} ${ctrlY} ${b.cx} ${b.cy}`}
                  fill="none"
                  stroke={
                    isEdgeActive
                      ? "rgba(148, 194, 255, 0.34)"
                      : "rgba(116, 160, 240, 0.12)"
                  }
                  strokeWidth={isEdgeActive ? 1.2 : 0.9}
                  strokeDasharray="3 4"
                />
              );
            })}

            {/* Radial Curved Signal Conduits to Sovereign Core */}
            {DOMAIN_POINTS.map((node, index) => {
              const isActive = node.id === activeId;
              const ctrlX = (node.cx + 210) / 2 + (index % 2 === 0 ? -12 : 12);
              const ctrlY = (node.cy + 148) / 2 - 10;
              const d = `M ${node.cx} ${node.cy} Q ${ctrlX} ${ctrlY} 210 148`;
              return (
                <g key={`spoke-${node.id}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke={
                      isActive
                        ? "rgba(176, 214, 255, 0.8)"
                        : "rgba(116, 160, 240, 0.18)"
                    }
                    strokeWidth={isActive ? 1.75 : 1}
                  />
                  {!shouldReduceMotion && isActive ? (
                    <circle r="2.8" fill="#ffffff">
                      <animateMotion
                        dur={`${1.85 + index * 0.15}s`}
                        repeatCount="indefinite"
                        path={d}
                      />
                    </circle>
                  ) : null}
                </g>
              );
            })}

            {/* Central ARGYRON Optical Correlation Core */}
            <g>
              <polygon
                points="210,115 236,130 236,166 210,181 184,166 184,130"
                fill="#07122e"
                stroke="rgba(186, 218, 255, 0.62)"
                strokeWidth="1.3"
              />
              <circle
                cx="210"
                cy="148"
                r="20"
                fill="#040b1d"
                stroke="rgba(148, 194, 255, 0.28)"
              />
              <path
                d="M210 135L219 156H214.8L210 144.8L205.2 156H201L210 135Z"
                fill="#eff6ff"
              />
              <circle cx="210" cy="147.5" r="1.9" fill="#7cb3ff" />
            </g>

            {/* Architectural Hex-Faceted Domain Nodes */}
            {DOMAIN_POINTS.map((node) => {
              const isActive = node.id === activeId;
              const hex = `${node.cx},${node.cy - 16} ${node.cx + 14},${node.cy - 8} ${node.cx + 14},${node.cy + 8} ${node.cx},${node.cy + 16} ${node.cx - 14},${node.cy + 8} ${node.cx - 14},${node.cy - 8}`;
              const outerHex = `${node.cx},${node.cy - 22} ${node.cx + 19},${node.cy - 11} ${node.cx + 19},${node.cy + 11} ${node.cx},${node.cy + 22} ${node.cx - 19},${node.cy + 11} ${node.cx - 19},${node.cy - 11}`;
              return (
                <g
                  key={node.id}
                  className="cursor-pointer"
                  onMouseEnter={() => {
                    setPaused(true);
                    setActiveId(node.id);
                  }}
                  onClick={() => {
                    setPaused(true);
                    setActiveId(node.id);
                  }}
                >
                  {isActive ? (
                    <polygon
                      points={outerHex}
                      fill="rgba(94, 151, 255, 0.14)"
                      stroke="rgba(176, 214, 255, 0.56)"
                      strokeWidth="1"
                    />
                  ) : null}
                  <polygon
                    points={hex}
                    fill={isActive ? "#152d68" : "#08122b"}
                    stroke={
                      isActive
                        ? "rgba(220, 238, 255, 0.92)"
                        : "rgba(130, 178, 255, 0.34)"
                    }
                    strokeWidth={isActive ? 1.5 : 1}
                  />
                  <text
                    x={node.cx}
                    y={node.cy + 3.5}
                    textAnchor="middle"
                    fill={isActive ? "#ffffff" : "#9ec2ff"}
                    fontSize="9.5"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {node.code}
                  </text>
                  <text
                    x={node.cx + node.labelDx}
                    y={node.cy + node.labelDy}
                    textAnchor="middle"
                    fill={isActive ? "#eff6ff" : "#89a4d2"}
                    fontSize="9.5"
                    fontWeight={isActive ? "600" : "500"}
                    fontFamily="Plus Jakarta Sans, Inter, sans-serif"
                  >
                    {node.shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Interactive Domain Pill Selector */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {DOMAIN_POINTS.map((item) => {
          const Icon = item.icon;
          const selected = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setPaused(true);
                setActiveId(item.id);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer",
                selected
                  ? "border-[#9bc5ff]/55 bg-[#122452] text-white shadow-[0_0_14px_rgba(94,151,255,0.22)]"
                  : "border-[#7eaaff]/16 bg-[#060e24] text-[#8da5ce] hover:border-[#84b3ff]/36 hover:text-white"
              )}
            >
              <Icon className="h-3 w-3 text-[#8ec0ff]" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Smooth Active Domain Readout */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeDomain.id}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="mt-3 border-t border-[#84b3ff]/10 pt-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#e8f1ff]">
              {activeDomain.code} · {activeDomain.label}
            </span>
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#7ea3dc]">
              {activeDomain.roleTag}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#9cb0d4]">
            {activeDomain.summary}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[9.5px] text-[#7690bd]">
            <span>Linked peers:</span>
            {activeDomain.peers.map((peer) => (
              <span
                key={peer}
                className="rounded border border-[#7eaaff]/16 bg-[#08122b] px-1.5 py-0.5 text-[#a9c8f7]"
              >
                {peer}
              </span>
            ))}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const shouldReduceMotion = useReducedMotion();
  const [flowsOpen, setFlowsOpen] = React.useState(false);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#030612] text-[#f8fafc]">
      {/* Cosmic Background Atmosphere matching ARGYRON Landing Page */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden select-none"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 68% 54% at 22% 18%, rgba(28, 74, 174, 0.34) 0%, rgba(10, 26, 72, 0.2) 44%, rgba(3, 6, 18, 0) 76%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 52% 48% at 82% 80%, rgba(56, 118, 232, 0.16) 0%, rgba(3, 6, 18, 0) 74%)",
          }}
        />
        <div className="argyron-vertical-ribs absolute inset-0 opacity-75" />

        {!shouldReduceMotion
          ? CONSTELLATION_STARS.map((star) => (
              <motion.span
                key={star.id}
                animate={{ opacity: [0.2, 0.85, 0.2] }}
                transition={{
                  duration: 3.8,
                  delay: star.delay,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="absolute rounded-full bg-[#cfe2ff]"
                style={{
                  left: star.left,
                  top: star.top,
                  width: star.size,
                  height: star.size,
                  boxShadow: "0 0 8px rgba(176, 212, 255, 0.72)",
                }}
              />
            ))
          : null}
      </div>

      {/* Balanced Two-Column Split Frame */}
      <div className="relative z-10 mx-auto grid min-h-screen max-w-[1440px] lg:grid-cols-12">
        {/* Mobile/Tablet Brand Bar so Authentication Interface sits cleanly above the fold */}
        <div className="flex items-center justify-between gap-3 border-b border-[#84b3ff]/12 px-5 py-4 sm:px-8 lg:hidden">
          <Link
            href="/"
            onClick={markArrivalCompleted}
            aria-label="ARGYRON Home"
            className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7cb3ff]/60"
          >
            <BrandMark size="sm" showTagline />
          </Link>

          <Link
            href="/"
            onClick={markArrivalCompleted}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#84b3ff]/20 bg-[#070f25]/80 px-3 py-1.5 text-xs font-medium text-[#bed4f8] transition hover:border-[#9ec4ff]/45 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Platform Home</span>
          </Link>
        </div>

        {/* LEFT SECTION — Persistent Sticky Brand Experience with Balanced Vertical Rhythm */}
        <aside className="order-2 relative flex flex-col border-t border-[#84b3ff]/12 px-5 py-8 sm:px-10 sm:py-9 lg:order-1 lg:col-span-6 lg:sticky lg:top-0 lg:min-h-screen lg:border-t-0 lg:border-r lg:border-[#84b3ff]/14 lg:px-12 lg:py-9">
          <div className="hidden items-center justify-between gap-4 lg:flex">
            <Link
              href="/"
              onClick={markArrivalCompleted}
              aria-label="ARGYRON Home"
              className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7cb3ff]/60"
            >
              <BrandMark size="md" showTagline />
            </Link>

            <Link
              href="/"
              onClick={markArrivalCompleted}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#84b3ff]/20 bg-[#070f25]/80 px-3 py-1.5 text-xs font-medium text-[#bed4f8] transition hover:border-[#9ec4ff]/45 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Platform Home</span>
            </Link>
          </div>

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="mt-2 space-y-5 lg:mt-8"
          >
            <Badge variant="glass" className="px-3.5 py-1 text-[11.5px]">
              <ArgyronLogoIcon className="h-3.5 w-3.5" />
              <span>Your Personal Cloud Intelligence Fabric</span>
            </Badge>

            <div>
              <h2 className="font-display text-2xl font-semibold leading-[1.1] tracking-[-0.03em] text-white sm:text-3xl lg:text-[2.4rem]">
                Tomorrow is{" "}
                <span className="argyron-gradient-text">Already</span>{" "}
                <span className="sm:block">
                  in{" "}
                  <span className="argyron-gradient-text">Your Telemetry</span>
                </span>
              </h2>

              <p className="mt-3 max-w-lg text-[13.5px] leading-[1.65] text-[#95a6c4] sm:text-sm">
                ARGYRON unifies cloud financial attribution, security posture
                boundaries, SRE reliability signals, infrastructure digital
                twins, and evidence-backed AI operations inside one coherent
                control plane.
              </p>
            </div>

            <FiveDomainConstellation />
          </motion.div>

          <div className="mt-auto hidden items-center justify-between gap-4 border-t border-[#84b3ff]/10 pt-5 text-xs text-[#7388ad] lg:flex">
            <span>ARGYRON · Intelligence Beyond The Visible</span>
            <span className="font-mono text-[10.5px] text-[#7e99c6]">
              READ-ONLY TELEMETRY · HUMAN GOVERNANCE
            </span>
          </div>
        </aside>

        {/* RIGHT SECTION — Authentication Interface */}
        <main className="order-1 flex flex-col justify-between px-5 py-7 sm:px-10 sm:py-9 lg:order-2 lg:col-span-6 lg:px-12 lg:py-9">
          <div className="mx-auto my-auto w-full max-w-[520px] py-2 lg:py-4">
            <motion.div
              key={pathname}
              initial={
                shouldReduceMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 10, scale: 0.992 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{
                duration: shouldReduceMotion ? 0.2 : 0.36,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              {children}
            </motion.div>
          </div>

          {/* Auth Flow Directory & Integration Context Strip */}
          <div className="mx-auto mt-6 w-full max-w-[520px] border-t border-[#84b3ff]/10 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#7388ad]">
              <span>© 2026 ARGYRON. All rights reserved.</span>
              <button
                type="button"
                onClick={() => setFlowsOpen((prev) => !prev)}
                aria-expanded={flowsOpen}
                className="inline-flex items-center gap-1 font-medium text-[#92b4ea] transition hover:text-white cursor-pointer"
              >
                <span>Auth Flows (12)</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-200",
                    flowsOpen && "rotate-180"
                  )}
                />
              </button>
            </div>

            {flowsOpen ? (
              <nav
                aria-label="Authentication Pages Directory"
                className="mt-3 flex flex-wrap gap-1.5 rounded-xl border border-[#84b3ff]/15 bg-[#060d22]/90 p-3"
              >
                {AUTH_ROUTES.map((route) => {
                  const isActive = pathname === route.href;
                  return (
                    <Link
                      key={route.href}
                      href={route.href}
                      className={cn(
                        "rounded-md border px-2 py-1 text-[11px] font-medium transition",
                        isActive
                          ? "border-[#9bc5ff]/55 bg-[#122452] text-white"
                          : "border-[#7eaaff]/14 bg-[#070f24] text-[#8fa6cf] hover:border-[#8cb9ff]/40 hover:text-white"
                      )}
                    >
                      {route.label}
                    </Link>
                  );
                })}
              </nav>
            ) : null}
          </div>
        </main>
      </div>
    </div>
  );
}

export function AuthCard({
  eyebrow,
  title,
  description,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="argyron-glass-panel relative overflow-hidden rounded-2xl p-6 sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-px inset-x-10 h-px bg-gradient-to-r from-transparent via-[#a9cbff]/65 to-transparent"
      />

      <div className="flex items-center gap-2">
        <span className="h-1.5 w-1.5 rounded-full bg-[#7cb3ff] shadow-[0_0_8px_rgba(124,179,255,0.9)]" />
        <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#8db2ee]">
          {eyebrow}
        </span>
      </div>

      <h1 className="mt-3 font-display text-2xl font-semibold tracking-[-0.025em] text-white sm:text-[1.75rem]">
        {title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-[#95a6c4]">
        {description}
      </p>

      <div className="mt-6 space-y-5">{children}</div>

      {footer ? (
        <div className="mt-6 border-t border-[#84b3ff]/12 pt-5 text-center text-xs text-[#95a6c4]">
          {footer}
        </div>
      ) : null}
    </div>
  );
}
