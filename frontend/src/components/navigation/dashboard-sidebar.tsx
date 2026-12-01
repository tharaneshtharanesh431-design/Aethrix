"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  X,
} from "lucide-react";
import { ArgyronLogoIcon } from "@/components/argyron/brand-mark";
import {
  DASHBOARD_NAV_ITEMS,
  NAV_SECTION_LABELS,
  type NavItemSpec,
} from "@/components/navigation/nav-config";
import {
  DEFAULT_WORKSPACES,
  useDashboardStore,
} from "@/stores/dashboard-store";
import { platformApi, PlatformApiError } from "@/lib/api/platform-api";
import {
  useAwsConnectionState,
  useCurrentOrganization,
  useInvalidatePlatformQueries,
  useOrganizations,
} from "@/lib/api/use-platform-data";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

const SECTIONS: NavItemSpec["section"][] = [
  "primary",
  "management",
  "administration",
];

function SidebarContent({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const shouldReduceMotion = useReducedMotion();
  const selectedWorkspaceId = useDashboardStore((s) => s.selectedWorkspaceId);
  const setSelectedWorkspaceId = useDashboardStore(
    (s) => s.setSelectedWorkspaceId
  );
  const toggleSidebar = useDashboardStore((s) => s.toggleSidebar);
  const setAwsConnectModalOpen = useDashboardStore(
    (s) => s.setAwsConnectModalOpen
  );

  const [wsOpen, setWsOpen] = React.useState(false);
  const [switchingOrgId, setSwitchingOrgId] = React.useState<string | null>(null);
  const [hoveredId, setHoveredId] = React.useState<string | null>(null);
  const orgQuery = useCurrentOrganization();
  const orgsQuery = useOrganizations();
  const invalidateAll = useInvalidatePlatformQueries();
  const { toast } = useToast();
  const { awsConnected, connectedAccounts } = useAwsConnectionState();
  const setActiveOrganizationId = useDashboardStore(
    (s) => s.setActiveOrganizationId
  );

  const orgOptions = orgsQuery.data?.organizations ?? [];
  const activeOrgName =
    orgQuery.data?.organization.name || "Primary Organization";

  const handleSwitchOrganization = async (orgId: string, orgName: string) => {
    setSwitchingOrgId(orgId);
    try {
      await platformApi.switchOrganization(orgId);
      setActiveOrganizationId(orgId);
      await invalidateAll();
      setWsOpen(false);
      toast({
        tone: "success",
        title: "Switched organization",
        description: `Active RLS tenant boundary set to ${orgName}.`,
      });
    } catch (err) {
      toast({
        tone: "error",
        title: "Organization switch failed",
        description:
          err instanceof PlatformApiError
            ? err.message
            : "Unable to switch organization.",
      });
    } finally {
      setSwitchingOrgId(null);
    }
  };

  const workspaceOptions = React.useMemo(() => {
    const backendWs = orgQuery.data?.workspaces ?? [];
    if (backendWs.length > 0) {
      return backendWs.map((w) => ({
        id: w.id,
        name: w.name,
        environment: w.environment,
        awsAccountLabel: awsConnected
          ? `AWS: ${connectedAccounts.length} Connected`
          : "AWS: Not Connected",
      }));
    }
    return DEFAULT_WORKSPACES;
  }, [awsConnected, connectedAccounts.length, orgQuery.data?.workspaces]);

  const currentWs =
    workspaceOptions.find((w) => w.id === selectedWorkspaceId) ??
    workspaceOptions[0];

  const groupedItems = React.useMemo(() => {
    return SECTIONS.map((section) => ({
      section,
      label: NAV_SECTION_LABELS[section],
      items: DASHBOARD_NAV_ITEMS.filter((item) => item.section === section),
    }));
  }, []);

  return (
    <div className="flex h-full flex-col justify-between bg-[linear-gradient(180deg,rgba(7,14,32,0.96)_0%,rgba(3,6,18,0.98)_100%)] text-[#f8fafc]">
      {/* Brand + Workspace Selector */}
      <div className="space-y-4 border-b border-[#84b3ff]/14 px-3.5 py-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/dashboard"
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-2.5 overflow-hidden rounded-lg px-1 py-0.5 transition hover:opacity-90",
              collapsed && "mx-auto px-0"
            )}
          >
            <ArgyronLogoIcon className="h-7 w-7 shrink-0" />
            {!collapsed ? (
              <div className="flex flex-col">
                <span className="font-display text-[15px] font-semibold uppercase tracking-[0.16em] text-white leading-none">
                  ARGYRON
                </span>
                <span className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#7e98c4]">
                  Cloud Intelligence
                </span>
              </div>
            ) : null}
          </Link>

          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden lg:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#84b3ff]/20 bg-[#08122b]/90 text-[#9ec5ff] transition hover:border-[#00D9FF]/45 hover:text-white cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronLeft className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {/* Workspace Switcher */}
        {!collapsed ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setWsOpen((v) => !v)}
              aria-expanded={wsOpen}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#84b3ff]/18 bg-[#050b1d]/90 px-3 py-2 text-left transition hover:border-[#84b3ff]/36 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">
                  {currentWs.name}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-[#839ec9]">
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      awsConnected ? "bg-[#34d399]" : "bg-[#fbbf24]"
                    )}
                  />
                  <span className="truncate">{currentWs.awsAccountLabel}</span>
                </div>
              </div>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 shrink-0 text-[#88a1ca] transition-transform",
                  wsOpen && "rotate-180"
                )}
              />
            </button>

            <AnimatePresence>
              {wsOpen ? (
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className="argyron-glass-panel absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-80 overflow-y-auto rounded-xl p-1.5 space-y-1.5"
                >
                  {orgOptions.length > 0 ? (
                    <div className="space-y-1 border-b border-[#84b3ff]/12 pb-1.5">
                      <div className="px-2 pt-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#7e98c4]">
                        Organizations ({orgOptions.length})
                      </div>
                      {orgOptions.map((item) => {
                        const isCurrentOrg =
                          item.organization.id === orgQuery.data?.organization.id;
                        return (
                          <button
                            key={item.organization.id}
                            type="button"
                            disabled={switchingOrgId === item.organization.id}
                            onClick={() => {
                              if (!isCurrentOrg) {
                                void handleSwitchOrganization(
                                  item.organization.id,
                                  item.organization.name
                                );
                              } else {
                                setWsOpen(false);
                              }
                            }}
                            className={cn(
                              "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition cursor-pointer",
                              isCurrentOrg
                                ? "bg-[#0e2047] text-white"
                                : "text-[#9cb1d4] hover:bg-[#0b1636] hover:text-white"
                            )}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-medium">
                                {item.organization.name}
                              </div>
                              <div className="truncate font-mono text-[10px] text-[#7e98c4]">
                                {item.role} · {item.workspaces.length} ws
                              </div>
                            </div>
                            {isCurrentOrg ? (
                              <Check className="h-3.5 w-3.5 shrink-0 text-[#00D9FF]" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  <div className="space-y-1">
                    <div className="px-2 pt-0.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#7e98c4]">
                      Workspaces ({activeOrgName})
                    </div>
                    {workspaceOptions.map((ws) => {
                      const selected = ws.id === selectedWorkspaceId;
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => {
                            setSelectedWorkspaceId(ws.id);
                            setWsOpen(false);
                          }}
                          className={cn(
                            "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition cursor-pointer",
                            selected
                              ? "bg-[#11224d] text-white"
                              : "text-[#9cb1d4] hover:bg-[#0b1636] hover:text-white"
                          )}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{ws.name}</div>
                            <div className="truncate font-mono text-[10px] text-[#7e98c4]">
                              {ws.environment}
                            </div>
                          </div>
                          {selected ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#00D9FF]" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}
      </div>

      {/* Navigation Groups */}
      <nav
        aria-label="ARGYRON Dashboard Navigation"
        className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4"
      >
        {groupedItems.map((group) => (
          <div key={group.section} className="space-y-1">
            {!collapsed ? (
              <div className="px-2.5 pb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6d86b2]">
                {group.label}
              </div>
            ) : (
              <div className="mx-3 my-2 h-px bg-[#84b3ff]/14" />
            )}

            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

              return (
                <div
                  key={item.id}
                  className="relative"
                  onMouseEnter={() => collapsed && setHoveredId(item.id)}
                  onMouseLeave={() => collapsed && setHoveredId(null)}
                >
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-label={item.label}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-all duration-200",
                      collapsed && "justify-center px-2 py-2.5",
                      isActive
                        ? "border border-[#84b3ff]/28 bg-[linear-gradient(90deg,rgba(20,44,98,0.86)_0%,rgba(10,22,52,0.72)_100%)] text-white shadow-[0_0_22px_rgba(94,151,255,0.2)]"
                        : "border border-transparent text-[#96acd1] hover:border-[#84b3ff]/16 hover:bg-[#0a1430]/80 hover:text-white"
                    )}
                  >
                    {isActive && !shouldReduceMotion ? (
                      <motion.span
                        layoutId="argyron-sidebar-active-pill"
                        className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-gradient-to-b from-[#00D9FF] to-[#5e97ff] shadow-[0_0_10px_#00D9FF]"
                        transition={{
                          type: "spring",
                          stiffness: 380,
                          damping: 32,
                        }}
                      />
                    ) : isActive ? (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-[#00D9FF]" />
                    ) : null}

                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-105",
                        isActive
                          ? "text-[#00D9FF]"
                          : "text-[#7ea4df] group-hover:text-[#bfe0ff]"
                      )}
                    />

                    {!collapsed ? (
                      <span className="flex-1 truncate">{item.label}</span>
                    ) : null}

                    {!collapsed && item.badge ? (
                      <span className="rounded-full border border-[#fbbf24]/30 bg-[#1f1606]/70 px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-[#fcd34d]">
                        {item.badge}
                      </span>
                    ) : null}
                  </Link>

                  {/* Collapsed Sidebar Tooltip */}
                  {collapsed && hoveredId === item.id ? (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg border border-[#84b3ff]/30 bg-[#08122b] px-2.5 py-1.5 text-xs font-medium text-white shadow-[0_8px_24px_rgba(0,0,0,0.75)]"
                    >
                      {item.label}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom AWS Quick CTA */}
      <div className="border-t border-[#84b3ff]/14 p-3">
        {collapsed ? (
          <button
            type="button"
            onClick={() => setAwsConnectModalOpen(true)}
            title={
              awsConnected
                ? `AWS Connected (${connectedAccounts.length})`
                : "AWS Connection Status: Not Connected"
            }
            aria-label={
              awsConnected
                ? `AWS Connected (${connectedAccounts.length})`
                : "AWS Connection Status: Not Connected"
            }
            className={cn(
              "mx-auto flex h-9 w-9 items-center justify-center rounded-xl border transition cursor-pointer",
              awsConnected
                ? "border-[#34d399]/30 bg-[#05231b]/70 text-[#34d399]"
                : "border-[#fbbf24]/28 bg-[#181207]/70 text-[#fbbf24] hover:border-[#fbbf24]/50"
            )}
          >
            <CloudOff className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setAwsConnectModalOpen(true)}
            className="w-full rounded-xl border border-[#84b3ff]/18 bg-[#050b1d]/90 p-3 text-left transition hover:border-[#00D9FF]/40 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  "font-mono text-[10px] uppercase tracking-[0.14em]",
                  awsConnected ? "text-[#34d399]" : "text-[#fbbf24]"
                )}
              >
                {awsConnected
                  ? `AWS Connected (${connectedAccounts.length})`
                  : "AWS Not Connected"}
              </span>
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  awsConnected ? "bg-[#34d399]" : "bg-[#fbbf24]"
                )}
              />
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[#8fa5cb]">
              {awsConnected
                ? "Click to add or manage read-only STS delegations."
                : "Connect AWS account to begin ingesting cloud telemetry."}
            </p>
          </button>
        )}
      </div>
    </div>
  );
}

export function DashboardSidebar() {
  const collapsed = useDashboardStore((s) => s.sidebarCollapsed);
  const mobileNavOpen = useDashboardStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useDashboardStore((s) => s.setMobileNavOpen);

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={cn(
          "hidden lg:block shrink-0 border-r border-[#84b3ff]/14 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          collapsed ? "w-[76px]" : "w-[264px]"
        )}
      >
        <div className="sticky top-0 h-screen">
          <SidebarContent collapsed={collapsed} />
        </div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileNavOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-[#02040c]/80 backdrop-blur-sm"
              onClick={() => setMobileNavOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 h-full w-[276px] border-r border-[#84b3ff]/20"
            >
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileNavOpen(false)}
                className="absolute right-3 top-3.5 z-20 flex h-8 w-8 items-center justify-center rounded-lg border border-[#84b3ff]/20 bg-[#08122b] text-[#a9cbff]"
              >
                <X className="h-4 w-4" />
              </button>
              <SidebarContent
                collapsed={false}
                onNavigate={() => setMobileNavOpen(false)}
              />
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
