"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Building2,
  ChevronDown,
  ChevronRight,
  CloudOff,
  CreditCard,
  HelpCircle,
  KeyRound,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  User,
} from "lucide-react";
import { buildDashboardTimelineEvents } from "@/lib/api/dashboard-data";
import {
  useAwsConnectionState,
  useCurrentOrganization,
  useUnifiedEvents,
} from "@/lib/api/use-platform-data";
import { useAuthenticatedSession } from "@/lib/auth/session-context";
import { findNavItemByPath } from "@/components/navigation/nav-config";
import {
  DEFAULT_WORKSPACES,
  useDashboardStore,
} from "@/stores/dashboard-store";
import { cn } from "@/lib/utils";

export function DashboardTopbar() {
  const pathname = usePathname();
  const { sessionData, signingOut, signOut } = useAuthenticatedSession();
  const setMobileNavOpen = useDashboardStore((s) => s.setMobileNavOpen);
  const selectedWorkspaceId = useDashboardStore((s) => s.selectedWorkspaceId);
  const setSearchModalOpen = useDashboardStore((s) => s.setSearchModalOpen);
  const setAwsConnectModalOpen = useDashboardStore(
    (s) => s.setAwsConnectModalOpen
  );
  const notificationsOpen = useDashboardStore((s) => s.notificationsOpen);
  const setNotificationsOpen = useDashboardStore(
    (s) => s.setNotificationsOpen
  );
  const setHelpModalOpen = useDashboardStore((s) => s.setHelpModalOpen);

  const [userMenuOpen, setUserMenuOpen] = React.useState(false);
  const userMenuRef = React.useRef<HTMLDivElement>(null);
  const notifRef = React.useRef<HTMLDivElement>(null);

  const activeNav = findNavItemByPath(pathname);
  const orgQuery = useCurrentOrganization();
  const eventsQuery = useUnifiedEvents({ limit: 6 });
  const { awsConnected } = useAwsConnectionState();
  const activeOrgName = orgQuery.data?.organization.name;
  const activeWorkspace =
    orgQuery.data?.workspaces.find((w) => w.id === selectedWorkspaceId) ??
    orgQuery.data?.workspaces[0] ??
    DEFAULT_WORKSPACES.find((w) => w.id === selectedWorkspaceId) ??
    DEFAULT_WORKSPACES[0];
  const notifications = React.useMemo(() => {
    const live = eventsQuery.data ?? [];
    if (live.length > 0) {
      return live.slice(0, 5).map((ev) => ({
        id: ev.id,
        title: ev.title,
        detail: `${ev.domain.toUpperCase()} · ${ev.event_type}`,
        timestamp: new Date(ev.occurred_at).toLocaleTimeString(),
      }));
    }
    return buildDashboardTimelineEvents(sessionData);
  }, [eventsQuery.data, sessionData]);

  React.useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [setNotificationsOpen]);

  const initials = sessionData.user.username.slice(0, 2).toUpperCase();

  return (
    <header className="sticky top-0 z-30 border-b border-[#84b3ff]/14 bg-[#030612]/82 backdrop-blur-xl">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: Mobile drawer trigger + Breadcrumb & Workspace */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setMobileNavOpen(true)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#84b3ff]/20 bg-[#08122b] text-[#a9cbff] lg:hidden cursor-pointer"
          >
            <Menu className="h-4 w-4" />
          </button>

          <nav
            aria-label="Breadcrumb"
            className="flex min-w-0 items-center gap-1.5 text-xs"
          >
            <Link
              href="/dashboard"
              className="hidden sm:inline font-mono text-[11px] uppercase tracking-[0.14em] text-[#7e98c4] transition hover:text-white"
            >
              ARGYRON
            </Link>
            {activeOrgName ? (
              <>
                <ChevronRight className="hidden xl:inline h-3.5 w-3.5 text-[#49618f]" />
                <span className="hidden xl:inline max-w-[140px] truncate text-[#7e98c4]">
                  {activeOrgName}
                </span>
              </>
            ) : null}
            <ChevronRight className="hidden sm:inline h-3.5 w-3.5 text-[#49618f]" />
            <span className="hidden md:inline max-w-[160px] truncate text-[#9ab1d8]">
              {activeWorkspace.name}
            </span>
            <ChevronRight className="hidden md:inline h-3.5 w-3.5 text-[#49618f]" />
            <span className="truncate font-semibold text-white">
              {activeNav.label}
            </span>
          </nav>
        </div>

        {/* Right: AWS Status, Search, Notifications, Help, Profile Menu */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {/* AWS Status Pill */}
          <button
            type="button"
            onClick={() => setAwsConnectModalOpen(true)}
            className={cn(
              "hidden md:inline-flex items-center gap-2 rounded-full border px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] transition cursor-pointer",
              awsConnected
                ? "border-[#34d399]/35 bg-[#05231b]/75 text-[#6ee7b7] hover:border-[#34d399]/60 hover:text-white"
                : "border-[#fbbf24]/28 bg-[#181207]/75 text-[#fde68a] hover:border-[#fbbf24]/55 hover:text-white"
            )}
          >
            {awsConnected ? (
              <ShieldCheck className="h-3.5 w-3.5 text-[#34d399]" />
            ) : (
              <CloudOff className="h-3.5 w-3.5 text-[#fbbf24]" />
            )}
            <span>
              AWS CONNECTION STATUS:{" "}
              {awsConnected ? "CONNECTED" : "NOT CONNECTED"}
            </span>
          </button>

          {/* Search Entry */}
          <button
            type="button"
            onClick={() => setSearchModalOpen(true)}
            aria-label="Global workspace search"
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-[#84b3ff]/18 bg-[#070f24]/90 px-2.5 sm:px-3 text-xs text-[#9eb5db] transition hover:border-[#84b3ff]/38 hover:text-white cursor-pointer"
          >
            <Search className="h-3.5 w-3.5 text-[#8ec0ff]" />
            <span className="hidden sm:inline">Search</span>
            <kbd className="hidden lg:inline-flex rounded border border-[#84b3ff]/20 bg-[#050a18] px-1.5 py-0.5 font-mono text-[10px] text-[#7e98c4]">
              ⌘K
            </kbd>
          </button>

          {/* Notifications Popover */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              aria-label="Notifications"
              aria-expanded={notificationsOpen}
              onClick={() => setNotificationsOpen(!notificationsOpen)}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#84b3ff]/18 bg-[#070f24]/90 text-[#9eb5db] transition hover:border-[#84b3ff]/38 hover:text-white cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#00D9FF]" />
            </button>

            <AnimatePresence>
              {notificationsOpen ? (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  className="argyron-glass-panel absolute right-0 top-[calc(100%+8px)] z-40 w-80 rounded-2xl p-4"
                >
                  <div className="flex items-center justify-between border-b border-[#84b3ff]/14 pb-2.5">
                    <span className="font-display text-xs font-semibold text-white">
                      Workspace Signals
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#00D9FF]">
                      {(eventsQuery.data?.length ?? 0) > 0 ? "Live Audit" : "Session"}
                    </span>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {notifications.map((evt) => (
                      <div
                        key={evt.id}
                        className="rounded-xl border border-[#84b3ff]/14 bg-[#050b1d]/85 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-white">
                            {evt.title}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-[#7e98c4]">
                            {evt.timestamp}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#92a7cc]">
                          {evt.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 border-t border-[#84b3ff]/12 pt-2 text-right">
                    <Link
                      href="/dashboard/events"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] font-medium text-[#9ec5ff] hover:text-white"
                    >
                      Open Activity &amp; Events →
                    </Link>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          {/* Help / Documentation Entry */}
          <button
            type="button"
            aria-label="Help and documentation"
            onClick={() => setHelpModalOpen(true)}
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#84b3ff]/18 bg-[#070f24]/90 text-[#9eb5db] transition hover:border-[#84b3ff]/38 hover:text-white cursor-pointer"
          >
            <HelpCircle className="h-4 w-4" />
          </button>

          {/* User Avatar & Profile Menu */}
          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              aria-label="Open user profile menu"
              aria-expanded={userMenuOpen}
              onClick={() => setUserMenuOpen((v) => !v)}
              className="flex items-center gap-2 rounded-xl border border-[#84b3ff]/22 bg-[#071026]/95 py-1 pl-1.5 pr-2.5 text-left transition hover:border-[#00D9FF]/45 cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-[#5e97ff] to-[#1e40af] font-mono text-[11px] font-semibold text-white">
                {initials}
              </span>
              <div className="hidden md:block leading-tight">
                <div className="text-xs font-semibold text-white">
                  @{sessionData.user.username}
                </div>
                <div className="font-mono text-[10px] text-[#7e98c4]">
                  Verified Identity
                </div>
              </div>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 text-[#8ca3ca] transition-transform",
                  userMenuOpen && "rotate-180"
                )}
              />
            </button>

            <AnimatePresence>
              {userMenuOpen ? (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.16 }}
                  className="argyron-glass-panel absolute right-0 top-[calc(100%+8px)] z-40 w-64 rounded-2xl p-2"
                >
                  <div className="border-b border-[#84b3ff]/14 px-3 py-2.5">
                    <div className="text-xs font-semibold text-white">
                      @{sessionData.user.username}
                    </div>
                    <div className="truncate text-[11px] text-[#8fa5cb]">
                      {sessionData.user.email}
                    </div>
                  </div>

                  <div className="py-1.5 space-y-0.5 text-xs">
                    <Link
                      href="/dashboard/settings?tab=profile"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[#b8cceb] transition hover:bg-[#0c1a3d] hover:text-white"
                    >
                      <User className="h-3.5 w-3.5 text-[#8ec0ff]" />
                      <span>My Profile</span>
                    </Link>
                    <Link
                      href="/dashboard/settings?tab=preferences"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[#b8cceb] transition hover:bg-[#0c1a3d] hover:text-white"
                    >
                      <Settings className="h-3.5 w-3.5 text-[#8ec0ff]" />
                      <span>Account Settings</span>
                    </Link>
                    <Link
                      href="/dashboard/organization"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[#b8cceb] transition hover:bg-[#0c1a3d] hover:text-white"
                    >
                      <Building2 className="h-3.5 w-3.5 text-[#8ec0ff]" />
                      <span>Organization</span>
                    </Link>
                    <Link
                      href="/pricing"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[#b8cceb] transition hover:bg-[#0c1a3d] hover:text-white"
                    >
                      <CreditCard className="h-3.5 w-3.5 text-[#8ec0ff]" />
                      <span>Plans &amp; Billing</span>
                    </Link>
                    <Link
                      href="/dashboard/settings?tab=security"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[#b8cceb] transition hover:bg-[#0c1a3d] hover:text-white"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-[#8ec0ff]" />
                      <span>Security</span>
                    </Link>
                    <Link
                      href="/reset-password"
                      onClick={() => setUserMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[#b8cceb] transition hover:bg-[#0c1a3d] hover:text-white"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-[#8ec0ff]" />
                      <span>Rotate Password</span>
                    </Link>
                  </div>

                  <div className="border-t border-[#84b3ff]/14 pt-1.5">
                    <button
                      type="button"
                      disabled={signingOut}
                      onClick={() => {
                        setUserMenuOpen(false);
                        void signOut();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#fda4af] transition hover:bg-[#2a0c18] hover:text-white cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{signingOut ? "Signing Out..." : "Sign Out"}</span>
                    </button>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
}
