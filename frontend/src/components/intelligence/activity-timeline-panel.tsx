"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CloudOff,
  Search,
} from "lucide-react";
import { DashboardPanel } from "@/components/dashboard/dashboard-primitives";
import { ModalDialog } from "@/components/ui/dialog";
import { buildDashboardTimelineEvents } from "@/lib/api/dashboard-data";
import type { PlatformEventPublic } from "@/lib/api/platform-api";
import {
  useAwsConnectionState,
  useFinOpsOverview,
  useSecurityOverview,
  useSreOverview,
  useUnifiedEvents,
} from "@/lib/api/use-platform-data";
import { useAuthenticatedSession } from "@/lib/auth/session-context";
import { cn } from "@/lib/utils";

const DOMAINS = ["all", "auth", "aws", "inventory", "finops", "security", "sre", "twin", "ai", "system"] as const;
const SEVERITIES = ["all", "INFO", "WARNING", "ERROR", "CRITICAL"] as const;

export function ActivityTimelinePanel({
  showDomainFilters = false,
}: {
  showDomainFilters?: boolean;
}) {
  const shouldReduceMotion = useReducedMotion();
  const { sessionData } = useAuthenticatedSession();
  const [domainFilter, setDomainFilter] = React.useState<string>("all");
  const [severityFilter, setSeverityFilter] = React.useState<string>("all");
  const [searchText, setSearchText] = React.useState("");
  const [selectedEvent, setSelectedEvent] =
    React.useState<PlatformEventPublic | null>(null);

  const eventsQuery = useUnifiedEvents({
    domain: domainFilter === "all" ? undefined : domainFilter,
    severity: severityFilter === "all" ? undefined : severityFilter,
    limit: showDomainFilters ? 100 : 10,
  });
  const { awsConnected } = useAwsConnectionState();
  const finops = useFinOpsOverview();
  const security = useSecurityOverview();
  const sre = useSreOverview();

  const fallbackEvents = React.useMemo(
    () => buildDashboardTimelineEvents(sessionData),
    [sessionData]
  );

  const filteredLiveEvents = React.useMemo(() => {
    const rawLiveEvents = eventsQuery.data ?? [];
    const needle = searchText.trim().toLowerCase();
    if (!needle) return rawLiveEvents;
    return rawLiveEvents.filter(
      (ev) =>
        ev.title.toLowerCase().includes(needle) ||
        ev.event_type.toLowerCase().includes(needle) ||
        (ev.resource_id ?? "").toLowerCase().includes(needle)
    );
  }, [eventsQuery.data, searchText]);

  const items =
    filteredLiveEvents.length > 0
      ? filteredLiveEvents.slice(0, showDomainFilters ? 50 : 5).map((ev) => ({
          id: ev.id,
          title: ev.title,
          detail: `${ev.domain.toUpperCase()} · ${ev.event_type}${
            ev.resource_id ? ` · ${ev.resource_id}` : ""
          }`,
          timestamp: new Date(ev.occurred_at).toLocaleString(),
          verified: ev.severity !== "ERROR" && ev.severity !== "CRITICAL",
          warning:
            ev.severity === "WARNING" ||
            ev.severity === "ERROR" ||
            ev.severity === "CRITICAL",
          raw: ev,
        }))
      : searchText || domainFilter !== "all" || severityFilter !== "all"
        ? []
        : fallbackEvents.map((e) => ({ ...e, warning: false, raw: null }));

  return (
    <DashboardPanel delay={0.28}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#84b3ff]/14 pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.15em] text-[#00D9FF]">
            <CalendarClock className="h-3.5 w-3.5" />
            <span>Chronological Audit Stream</span>
          </div>
          <h2 className="mt-1.5 font-display text-lg font-semibold text-white">
            Intelligence Activity Timeline
          </h2>
        </div>

        <Link
          href="/dashboard/events"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#9ec5ff] transition hover:text-white"
        >
          <span>All Events</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {showDomainFilters ? (
        <div className="mt-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#7e98c4]" />
              <input
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search event title, event type, or resource ID..."
                className="h-9 w-full rounded-lg border border-[#84b3ff]/24 bg-[#07112b] pl-8 pr-3 text-xs text-white placeholder:text-[#5d7399] focus:border-[#00D9FF] focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter event severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="h-9 rounded-lg border border-[#84b3ff]/24 bg-[#07112b] px-2.5 font-mono text-xs text-white"
            >
              {SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {sev === "all" ? "All Severities" : sev}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DOMAINS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDomainFilter(d)}
                className={cn(
                  "rounded-lg border px-2.5 py-1 font-mono text-[10px] uppercase cursor-pointer",
                  domainFilter === d
                    ? "border-[#00D9FF]/50 bg-[#0b1f44] text-white"
                    : "border-[#84b3ff]/14 bg-[#050b1d] text-[#8fa5cb] hover:text-white"
                )}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-4 space-y-3">
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#84b3ff]/18 bg-[#050b1d]/80 px-4 py-6 text-center text-xs text-[#95a6c4]">
            No activity events matched the selected filters.
          </div>
        ) : (
          items.map((event, index) => (
            <motion.div
              key={event.id}
              initial={shouldReduceMotion ? false : { opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, delay: 0.03 * Math.min(index, 10) }}
              onClick={() => {
                if (event.raw) setSelectedEvent(event.raw);
              }}
              className={cn(
                "flex items-start gap-3 rounded-xl border border-[#84b3ff]/14 bg-[#050b1d]/85 p-3.5",
                event.raw && "cursor-pointer transition hover:border-[#00D9FF]/35"
              )}
            >
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#84b3ff]/20 bg-[#081330]">
                {event.warning ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-[#fbbf24]" />
                ) : event.verified ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#34d399]" />
                ) : (
                  <CloudOff className="h-3.5 w-3.5 text-[#fbbf24]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    {event.title}
                  </span>
                  <span className="font-mono text-[10px] text-[#7e98c4]">
                    {event.timestamp}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-[#95a6c4]">
                  {event.detail}
                </p>
              </div>
            </motion.div>
          ))
        )}

        <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
          {[
            {
              label: "Cost Anomalies",
              value: finops.data?.data_available
                ? String(finops.data.anomaly_count)
                : "—",
            },
            {
              label: "Security Alerts",
              value: security.data?.aws_connected
                ? String(security.data.open_findings_count)
                : "—",
            },
            {
              label: "Service Shifts",
              value:
                awsConnected && sre.data?.data_available
                  ? String(sre.data.open_incidents_count)
                  : "—",
            },
          ].map((slot) => (
            <div
              key={slot.label}
              className="rounded-lg border border-[#84b3ff]/12 bg-[#050a19] px-2.5 py-2 text-center"
            >
              <div className="text-[10px] text-[#7e98c4]">{slot.label}</div>
              <div className="mt-0.5 font-mono font-semibold text-[#F2F7FA]">
                {slot.value}
              </div>
            </div>
          ))}
        </div>
      </div>

      <ModalDialog
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent?.title ?? "Event Record"}
        description={
          selectedEvent
            ? `${selectedEvent.domain.toUpperCase()} · ${selectedEvent.event_type} · ${selectedEvent.source}`
            : undefined
        }
        className="max-w-xl"
      >
        {selectedEvent ? (
          <div className="space-y-3 text-xs text-[#a6bad9]">
            <div className="flex flex-wrap gap-3 font-mono text-[11px]">
              <span className="text-[#00D9FF]">Severity: {selectedEvent.severity}</span>
              <span className="text-[#95a6c4]">
                Occurred: {new Date(selectedEvent.occurred_at).toLocaleString()}
              </span>
            </div>
            {selectedEvent.resource_id ? (
              <div className="font-mono text-[11px] text-[#a9cbff]">
                Resource: {selectedEvent.resource_type} / {selectedEvent.resource_id}
              </div>
            ) : null}
            <pre className="max-h-56 overflow-auto rounded-xl border border-[#84b3ff]/16 bg-[#040917] p-3 font-mono text-[11px] text-[#a9cbff]">
              {JSON.stringify(selectedEvent.details, null, 2)}
            </pre>
          </div>
        ) : null}
      </ModalDialog>
    </DashboardPanel>
  );
}
