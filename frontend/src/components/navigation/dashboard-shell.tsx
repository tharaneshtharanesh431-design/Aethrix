"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpen, Layers, ShieldCheck } from "lucide-react";
import { AwsConnectModal } from "@/components/dashboard/aws-connect-modal";
import { GlobalSearchModal } from "@/components/dashboard/global-search-modal";
import { DashboardSidebar } from "@/components/navigation/dashboard-sidebar";
import { DashboardTopbar } from "@/components/navigation/dashboard-topbar";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import { ToastProvider } from "@/components/ui/toast";
import { useDashboardStore } from "@/stores/dashboard-store";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const helpOpen = useDashboardStore((s) => s.helpModalOpen);
  const setHelpOpen = useDashboardStore((s) => s.setHelpModalOpen);

  return (
    <ToastProvider>
      <div className="relative flex min-h-screen bg-[#030612] text-[#f8fafc]">
      {/* Subtle ARGYRON Atmospheric Canvas Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-40 left-1/3 h-[520px] w-[760px] rounded-full bg-[radial-gradient(circle,rgba(94,151,255,0.12)_0%,rgba(0,217,255,0.04)_42%,transparent_72%)] blur-2xl" />
        <div className="argyron-grid-subtle absolute inset-0 opacity-45" />
      </div>

      <DashboardSidebar />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <DashboardTopbar />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>

      <AwsConnectModal />
      <GlobalSearchModal />

      <ModalDialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="ARGYRON Workspace Architecture Guide"
        description="Operational reference for the five cloud intelligence domains, RBAC boundaries, and honest telemetry guarantees."
      >
        <div className="space-y-3 text-xs leading-relaxed text-[#9fb4d8]">
          <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-white">
              <Layers className="h-4 w-4 text-[#00D9FF]" />
              <span>Five Unified Cloud Intelligence Domains</span>
            </div>
            <p>
              FinOps, Cloud Security, SRE &amp; Reliability, Infrastructure
              Digital Twin, and AI Operations operate over one normalized,
              PostgreSQL RLS-isolated asset and dependency model.
            </p>
          </div>
          <div className="rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-[#7cb3ff]" />
              <span>Honest Telemetry &amp; Disconnected State</span>
            </div>
            <p>
              Metrics display em dashes (—) until a read-only AWS STS IAM Role
              integration is connected in Integrations. Zero cloud figures,
              billing charges, or AI facts are fabricated.
            </p>
          </div>
          <div className="flex items-center justify-between pt-2">
            <Link
              href="/?intro=0#architecture"
              onClick={() => setHelpOpen(false)}
              className="inline-flex items-center gap-1.5 font-medium text-[#9ec5ff] hover:text-white"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>View Public Architecture Overview</span>
            </Link>
            <Button variant="secondary" onClick={() => setHelpOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
    </ToastProvider>
  );
}
