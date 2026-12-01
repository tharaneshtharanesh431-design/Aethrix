"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Boxes, CalendarClock, CreditCard, Search } from "lucide-react";
import {
  DASHBOARD_NAV_ITEMS,
  EXTRA_ROUTE_METADATA,
} from "@/components/navigation/nav-config";
import { ModalDialog } from "@/components/ui/dialog";
import { platformApi } from "@/lib/api/platform-api";
import {
  useAwsConnectionState,
  useUnifiedEvents,
} from "@/lib/api/use-platform-data";
import { useDashboardStore } from "@/stores/dashboard-store";

export function GlobalSearchModal() {
  const router = useRouter();
  const open = useDashboardStore((s) => s.searchModalOpen);
  const setOpen = useDashboardStore((s) => s.setSearchModalOpen);
  const { awsConnected } = useAwsConnectionState();
  const [query, setQuery] = React.useState("");

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, setOpen]);

  const allNavItems = React.useMemo(
    () => [...DASHBOARD_NAV_ITEMS, ...EXTRA_ROUTE_METADATA.map((e) => e.spec)],
    []
  );

  const filteredItems = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return allNavItems;
    return allNavItems.filter(
      (item) =>
        item.label.toLowerCase().includes(needle) ||
        item.description.toLowerCase().includes(needle) ||
        item.section.toLowerCase().includes(needle) ||
        item.href.toLowerCase().includes(needle)
    );
  }, [allNavItems, query]);

  const inventorySearch = useQuery({
    queryKey: ["argyron", "search", "inventory", query.trim()],
    queryFn: () =>
      platformApi.listInventoryResources({
        search: query.trim() || undefined,
        limit: 5,
      }),
    enabled: open && awsConnected,
    staleTime: 15_000,
    retry: false,
  });

  const eventsQuery = useUnifiedEvents({ limit: 8 });
  const matchingEvents = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = eventsQuery.data ?? [];
    if (!needle) return list.slice(0, 3);
    return list
      .filter(
        (ev) =>
          ev.title.toLowerCase().includes(needle) ||
          ev.domain.toLowerCase().includes(needle) ||
          ev.event_type.toLowerCase().includes(needle)
      )
      .slice(0, 4);
  }, [eventsQuery.data, query]);

  const matchingResources = inventorySearch.data?.items ?? [];

  const go = (href: string) => {
    setOpen(false);
    setQuery("");
    router.push(href);
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => setOpen(false)}
      title="Search ARGYRON Workspace"
      description="Jump to intelligence domains, discovered AWS assets, governance events, or billing routes."
      className="max-w-xl"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7e98c4]" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter modules, security, FinOps, pricing, resources, events..."
            className="h-11 w-full rounded-xl border border-[#84b3ff]/24 bg-[#050b1d]/95 pl-10 pr-4 text-sm text-white placeholder:text-[#5d7399] focus:border-[#00D9FF]/60 focus:outline-none focus:ring-2 focus:ring-[#5e97ff]/25"
          />
        </div>

        <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
          {filteredItems.length > 0 ? (
            <div className="space-y-1">
              <div className="px-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                Workspace Routes
              </div>
              {filteredItems.map((item) => {
                const Icon = item.icon || CreditCard;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item.href)}
                    className="group flex w-full items-center justify-between gap-3 rounded-xl border border-transparent bg-[#060d20]/70 px-3.5 py-2 text-left transition hover:border-[#84b3ff]/28 hover:bg-[#0b1838]/90 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#84b3ff]/20 bg-[#081330] text-[#8ec0ff] group-hover:border-[#00D9FF]/45 group-hover:text-[#00D9FF]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">
                          {item.label}
                        </div>
                        <div className="truncate text-[11px] text-[#8ea5ce]">
                          {item.description}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#6b84b0] transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
                  </button>
                );
              })}
            </div>
          ) : null}

          {matchingResources.length > 0 ? (
            <div className="space-y-1">
              <div className="px-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#00D9FF]">
                Discovered AWS Resources
              </div>
              {matchingResources.map((res) => (
                <button
                  key={res.id}
                  type="button"
                  onClick={() => go(`/dashboard/inventory?resource=${encodeURIComponent(res.id)}`)}
                  className="group flex w-full items-center justify-between gap-3 rounded-xl border border-transparent bg-[#060d20]/70 px-3.5 py-2 text-left transition hover:border-[#00D9FF]/30 hover:bg-[#0b1838]/90 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Boxes className="h-4 w-4 shrink-0 text-[#00D9FF]" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white">
                        {res.resource_name}
                      </div>
                      <div className="truncate font-mono text-[10.5px] text-[#8ea5ce]">
                        {res.resource_type} · {res.region} · {res.resource_id}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#6b84b0]" />
                </button>
              ))}
            </div>
          ) : null}

          {matchingEvents.length > 0 ? (
            <div className="space-y-1">
              <div className="px-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                Recent Workspace Events
              </div>
              {matchingEvents.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => go("/dashboard/events")}
                  className="group flex w-full items-center justify-between gap-3 rounded-xl border border-transparent bg-[#060d20]/70 px-3.5 py-2 text-left transition hover:border-[#84b3ff]/28 hover:bg-[#0b1838]/90 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CalendarClock className="h-4 w-4 shrink-0 text-[#8ec0ff]" />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white">
                        {ev.title}
                      </div>
                      <div className="truncate font-mono text-[10.5px] text-[#8ea5ce]">
                        {ev.domain.toUpperCase()} · {ev.severity}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#6b84b0]" />
                </button>
              ))}
            </div>
          ) : null}

          {filteredItems.length === 0 &&
          matchingResources.length === 0 &&
          matchingEvents.length === 0 ? (
            <div className="rounded-xl border border-[#84b3ff]/14 bg-[#050b1d]/80 px-4 py-6 text-center text-xs text-[#8fa5cb]">
              No matching workspace modules or events.{" "}
              {awsConnected
                ? "Try a different AWS resource name or ID."
                : "Live AWS resources will appear here once an AWS account is connected."}
            </div>
          ) : null}
        </div>
      </div>
    </ModalDialog>
  );
}
