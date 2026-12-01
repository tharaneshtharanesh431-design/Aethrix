"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CloudOff } from "lucide-react";
import {
  AwsDisconnectedBanner,
  DashboardPanel,
  ModulePageHeader,
} from "@/components/dashboard/dashboard-primitives";
import { Button } from "@/components/ui/button";
import { useDashboardStore } from "@/stores/dashboard-store";
import { cn } from "@/lib/utils";

export interface DomainSectionTab {
  id: string;
  label: string;
  summary: string;
  columns: string[];
  emptyMessage: string;
  plannedSources: string[];
}

export function DomainFoundationShell({
  eyebrow,
  title,
  description,
  tabs,
  initialTabId,
  kpis,
  headerActions,
  renderTabContent,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  tabs: DomainSectionTab[];
  initialTabId?: string;
  kpis: Array<{ label: string; value: string; note: string }>;
  headerActions?: React.ReactNode;
  renderTabContent?: (activeTab: DomainSectionTab) => React.ReactNode | null;
  children?: (activeTab: DomainSectionTab) => React.ReactNode;
}) {
  const shouldReduceMotion = useReducedMotion();
  const setAwsConnectModalOpen = useDashboardStore(
    (s) => s.setAwsConnectModalOpen
  );
  const [activeTabId, setActiveTabId] = React.useState(
    () => initialTabId || tabs[0].id
  );

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <ModulePageHeader
        eyebrow={eyebrow}
        title={title}
        description={description}
      />

      <AwsDisconnectedBanner compact />

      {/* Domain KPI Row */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.04 * idx }}
            className="argyron-glass-panel rounded-2xl p-4"
          >
            <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#7e98c4]">
              {kpi.label}
            </div>
            <div className="mt-1.5 font-display text-2xl font-semibold text-[#F2F7FA]">
              {kpi.value}
            </div>
            <div className="mt-1 text-xs text-[#95a6c4]">{kpi.note}</div>
          </motion.div>
        ))}
      </div>

      {/* Sub-Section Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label={`${title} sections`}
          className="flex flex-wrap gap-1.5 rounded-2xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-1.5"
        >
          {tabs.map((tab) => {
            const active = tab.id === activeTab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTabId(tab.id)}
                className={cn(
                  "rounded-xl px-3.5 py-2 text-xs font-medium transition cursor-pointer",
                  active
                    ? "border border-[#00D9FF]/40 bg-[#10234d] text-white shadow-[0_0_16px_rgba(0,217,255,0.16)]"
                    : "border border-transparent text-[#8fa5cb] hover:bg-[#091534] hover:text-white"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        {headerActions}
      </div>

      {/* Optional Domain-Specific Interactive Canvas / Chart Slot */}
      {children ? children(activeTab) : null}

      {/* Section Detail & Structured Live Table or Honest Empty State */}
      <DashboardPanel delay={0.12}>
        <div className="flex flex-col justify-between gap-3 border-b border-[#84b3ff]/14 pb-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              {activeTab.label}
            </h2>
            <p className="mt-0.5 text-xs text-[#95a6c4]">{activeTab.summary}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activeTab.plannedSources.map((src) => (
              <span
                key={src}
                className="rounded-lg border border-[#84b3ff]/20 bg-[#081330] px-2.5 py-1 font-mono text-[10px] text-[#9ec5ff]"
              >
                {src}
              </span>
            ))}
          </div>
        </div>

        {/* Structured Table Foundation Header + Live Rows or Honest Empty State */}
        <div className="mt-4 overflow-hidden rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90">
          <div className="hidden grid-cols-4 gap-4 border-b border-[#84b3ff]/14 bg-[#07112b]/80 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4] sm:grid">
            {activeTab.columns.slice(0, 4).map((col) => (
              <span key={col}>{col}</span>
            ))}
          </div>
          {renderTabContent && renderTabContent(activeTab) ? (
            renderTabContent(activeTab)
          ) : (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <CloudOff className="h-6 w-6 text-[#fbbf24]" />
              <div className="mt-2.5 font-display text-sm font-semibold text-white">
                No telemetry available.
              </div>
              <p className="mt-1 max-w-lg text-xs leading-relaxed text-[#95a6c4]">
                {activeTab.emptyMessage}
              </p>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setAwsConnectModalOpen(true)}
                className="mt-4 rounded-xl text-xs"
              >
                Connect AWS Account
              </Button>
            </div>
          )}
        </div>
      </DashboardPanel>
    </div>
  );
}
