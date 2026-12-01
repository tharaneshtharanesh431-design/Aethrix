import * as React from "react";
import { DashboardAuthGuard } from "@/components/auth/dashboard-auth-guard";
import { DashboardShell } from "@/components/navigation/dashboard-shell";

export default function DashboardRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardAuthGuard>
      <DashboardShell>{children}</DashboardShell>
    </DashboardAuthGuard>
  );
}
