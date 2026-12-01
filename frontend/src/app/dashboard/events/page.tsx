"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AwsDisconnectedBanner,
  DashboardPanel,
  ModulePageHeader,
} from "@/components/dashboard/dashboard-primitives";
import { ActivityTimelinePanel } from "@/components/intelligence/activity-timeline-panel";
import { DataTable } from "@/components/ui/data-table";
import { platformApi } from "@/lib/api/platform-api";
import { useCurrentOrganization } from "@/lib/api/use-platform-data";

export default function EventsPage() {
  const orgQuery = useCurrentOrganization();
  const orgId = orgQuery.data?.organization.id;
  const [actionFilter, setActionFilter] = React.useState("");

  const auditQuery = useQuery({
    queryKey: ["argyron", "organization", orgId, "audit-logs", actionFilter],
    queryFn: () =>
      platformApi.listAuditLogs(orgId!, {
        action: actionFilter || undefined,
        limit: 100,
      }),
    enabled: Boolean(orgId),
    retry: false,
  });

  const logs = auditQuery.data?.items ?? [];

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <ModulePageHeader
        eyebrow="Management · Activity & Events"
        title="Activity & Events"
        description="Chronological stream of verified workspace audit records, AWS discovery runs, alerts, and system events."
      />

      <AwsDisconnectedBanner compact />

      <ActivityTimelinePanel showDomainFilters />

      <DashboardPanel delay={0.12}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-white">
            Immutable Organization Audit Ledger ({auditQuery.data?.total ?? logs.length})
          </h2>
        </div>

        <DataTable
          rows={logs}
          rowKey={(l) => l.id}
          pageSize={10}
          searchValue={actionFilter}
          onSearchChange={setActionFilter}
          searchPlaceholder="Filter audit action (e.g. org., billing., aws.)..."
          loading={auditQuery.isLoading}
          emptyState="No organization audit entries recorded yet."
          columns={[
            {
              key: "action",
              header: "Action",
              sortValue: (l) => l.action,
              render: (l) => <span className="font-mono text-[#00D9FF]">{l.action}</span>,
            },
            {
              key: "resource",
              header: "Resource",
              render: (l) => (
                <span className="font-mono text-white">
                  {l.resource_type}
                  {l.resource_id ? ` · ${l.resource_id}` : ""}
                </span>
              ),
            },
            {
              key: "ip",
              header: "Source IP",
              render: (l) => (
                <span className="font-mono text-[#95a6c4]">{l.ip_address || "—"}</span>
              ),
            },
            {
              key: "created",
              header: "Timestamp",
              sortValue: (l) => l.created_at,
              render: (l) => (
                <span className="font-mono text-[#7e98c4]">
                  {new Date(l.created_at).toLocaleString()}
                </span>
              ),
            },
          ]}
        />
      </DashboardPanel>
    </div>
  );
}
