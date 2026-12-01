"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  Bot,
  CloudOff,
  DollarSign,
  Network,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAwsConnectionState } from "@/lib/api/use-platform-data";
import { useDashboardStore } from "@/stores/dashboard-store";
import type {
  DomainSummarySpec,
  IntelligenceDomainId,
} from "@/types/dashboard";
import { cn } from "@/lib/utils";

const DOMAIN_ICONS: Record<
  IntelligenceDomainId,
  React.ComponentType<{ className?: string }>
> = {
  finops: DollarSign,
  security: ShieldCheck,
  reliability: Activity,
  "digital-twin": Network,
  investigator: Bot,
};

export function DashboardPanel({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return (
      <section
        className={cn(
          "argyron-glass-panel relative overflow-hidden rounded-2xl p-5 sm:p-6",
          className
        )}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-px inset-x-10 h-px bg-gradient-to-r from-transparent via-[#9cc4ff]/50 to-transparent"
        />
        {children}
      </section>
    );
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "argyron-glass-panel relative overflow-hidden rounded-2xl p-5 sm:p-6",
        className
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-px inset-x-10 h-px bg-gradient-to-r from-transparent via-[#9cc4ff]/55 to-transparent"
      />
      {children}
    </motion.section>
  );
}

export function AnimatedStatValue({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <span className={className}>{value}</span>;
  }

  return (
    <AnimatePresence mode="wait">
      <motion.span
        key={value}
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.2 }}
        className={className}
      >
        {value}
      </motion.span>
    </AnimatePresence>
  );
}

export function DomainSummaryCard({
  spec,
  index,
}: {
  spec: DomainSummarySpec;
  index: number;
}) {
  const shouldReduceMotion = useReducedMotion();
  const Icon = DOMAIN_ICONS[spec.id];

  const sparklinePath = React.useMemo(() => {
    const pts = spec.trendSeries;
    const width = 96;
    const height = 26;
    const max = Math.max(...pts);
    const min = Math.min(...pts);
    const range = Math.max(1, max - min);
    return pts
      .map((val, i) => {
        const x = (i / Math.max(1, pts.length - 1)) * width;
        const y = height - ((val - min) / range) * (height - 6) - 3;
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [spec.trendSeries]);

  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.42,
        delay: 0.05 * index,
        ease: [0.22, 1, 0.36, 1],
      }}
      whileHover={shouldReduceMotion ? undefined : { y: -2 }}
      className="h-full"
    >
      <Link
        href={spec.href}
        className="argyron-glass-panel group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl p-4 sm:p-5 transition-all"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-px inset-x-8 h-px bg-gradient-to-r from-transparent via-[#00D9FF]/45 to-transparent opacity-60 transition group-hover:opacity-100"
        />

        <div>
          {/* Top Row */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#84b3ff]/24 bg-[#081534] text-[#8ec0ff] transition-transform duration-300 group-hover:scale-105 group-hover:border-[#00D9FF]/50 group-hover:text-[#00D9FF]">
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                  {spec.code}
                </div>
                <h3 className="font-display text-sm font-semibold text-white">
                  {spec.title}
                </h3>
              </div>
            </div>

            <ArrowUpRight className="h-4 w-4 shrink-0 text-[#6e87b3] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#00D9FF]" />
          </div>

          {/* 2x2 Metrics Grid */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {spec.metrics.map((metric) => (
              <div
                key={metric.label}
                className="rounded-xl border border-[#84b3ff]/12 bg-[#050b1d]/85 px-2.5 py-2"
              >
                <div className="truncate text-[10.5px] text-[#7f97c2]">
                  {metric.label}
                </div>
                <div className="mt-0.5 font-display text-sm font-semibold text-[#F2F7FA]">
                  <AnimatedStatValue value={metric.value} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Baseline Sparkline + Honest Disconnected Status */}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#84b3ff]/12 pt-3">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#fbbf24]" />
            <span className="truncate text-[11px] text-[#a5b9db]">
              {spec.statusLabel}
            </span>
          </div>

          <svg
            viewBox="0 0 96 26"
            className="h-6 w-20 shrink-0 opacity-55 transition group-hover:opacity-90"
            aria-hidden="true"
          >
            <motion.path
              d={sparklinePath}
              fill="none"
              stroke="#5e97ff"
              strokeWidth="1.6"
              strokeDasharray="3 3"
              initial={shouldReduceMotion ? false : { pathLength: 0.2, opacity: 0.3 }}
              animate={{ pathLength: 1, opacity: 0.85 }}
              transition={{ duration: 0.9, delay: 0.08 * index }}
            />
          </svg>
        </div>
      </Link>
    </motion.div>
  );
}

export function AwsDisconnectedBanner({
  compact = false,
  note = "No telemetry available. Connect AWS account to begin ingesting real-time cloud topology, spend, security posture, and telemetry signals.",
}: {
  compact?: boolean;
  note?: string;
}) {
  const setAwsConnectModalOpen = useDashboardStore(
    (s) => s.setAwsConnectModalOpen
  );
  const { awsConnected } = useAwsConnectionState();

  if (awsConnected) {
    return null;
  }

  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-3 rounded-2xl border border-[#fbbf24]/24 bg-[linear-gradient(135deg,rgba(28,20,7,0.62)_0%,rgba(8,14,32,0.88)_100%)] p-4 sm:flex-row sm:items-center",
        compact && "p-3.5"
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#fbbf24]/30 bg-[#251a07]/85 text-[#fbbf24]">
          <CloudOff className="h-4 w-4" />
        </div>
        <div>
          <div className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#fde68a]">
            AWS CONNECTION STATUS: NOT CONNECTED
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-[#dfd0ad]">
            {note}
          </p>
        </div>
      </div>

      <Button
        type="button"
        size="sm"
        onClick={() => setAwsConnectModalOpen(true)}
        className="shrink-0 rounded-xl text-xs font-semibold"
      >
        Connect AWS Account
      </Button>
    </div>
  );
}

export function ModulePageHeader({
  eyebrow,
  title,
  description,
  backHref = "/dashboard",
}: {
  eyebrow: string;
  title: string;
  description: string;
  backHref?: string;
}) {
  const setAwsConnectModalOpen = useDashboardStore(
    (s) => s.setAwsConnectModalOpen
  );
  const { awsConnected, connectedAccounts } = useAwsConnectionState();

  return (
    <div className="flex flex-col justify-between gap-4 border-b border-[#84b3ff]/14 pb-5 lg:flex-row lg:items-end">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1 rounded-lg border border-[#84b3ff]/20 bg-[#07112b] px-2.5 py-1 text-[11px] font-medium text-[#9ec5ff] transition hover:border-[#00D9FF]/45 hover:text-white"
          >
            <ArrowLeft className="h-3 w-3" />
            <span>Overview</span>
          </Link>
          <Badge variant="mono">{eyebrow}</Badge>
        </div>
        <h1 className="mt-3 font-display text-2xl font-semibold tracking-[-0.025em] text-[#F2F7FA] sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#95a6c4]">
          {description}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {awsConnected ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-[#34d399]/35 bg-[#05231b]/80 px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#6ee7b7]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#34d399]" />
            <span>
              AWS CONNECTED ({connectedAccounts.length})
            </span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-2 rounded-full border border-[#fbbf24]/28 bg-[#181207]/70 px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#fde68a]">
            <CloudOff className="h-3.5 w-3.5 text-[#fbbf24]" />
            <span>AWS CONNECTION STATUS: NOT CONNECTED</span>
          </span>
        )}
        <Button
          type="button"
          size="sm"
          onClick={() => setAwsConnectModalOpen(true)}
          className="rounded-xl text-xs font-semibold"
        >
          {awsConnected ? "Add AWS Account" : "Connect AWS Account"}
        </Button>
      </div>
    </div>
  );
}
