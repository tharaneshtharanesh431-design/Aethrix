"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { platformApi } from "@/lib/api/platform-api";
import { useDashboardStore } from "@/stores/dashboard-store";

export function useCurrentOrganization() {
  const setActiveOrganizationId = useDashboardStore((s) => s.setActiveOrganizationId);
  const query = useQuery({
    queryKey: ["argyron", "organization", "current"],
    queryFn: () => platformApi.getCurrentOrganization(),
    staleTime: 30_000,
    retry: false,
  });

  React.useEffect(() => {
    if (query.data?.organization?.id) {
      setActiveOrganizationId(query.data.organization.id);
    }
  }, [query.data?.organization?.id, setActiveOrganizationId]);

  return query;
}

export function useAwsConnections() {
  return useQuery({
    queryKey: ["argyron", "aws", "connections"],
    queryFn: () => platformApi.listAwsConnections(),
    staleTime: 20_000,
    retry: false,
  });
}

export function useAwsConnectionState() {
  const query = useAwsConnections();
  const raw = query.data?.connections ?? [];
  const connected = raw.filter((c) => c.status === "CONNECTED");
  return {
    awsConnected: connected.length > 0,
    connectedAccounts: connected,
    allConnections: raw,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}

export function useFinOpsOverview(days = 30) {
  return useQuery({
    queryKey: ["argyron", "finops", "overview", days],
    queryFn: () => platformApi.getFinOpsOverview(days),
    staleTime: 20_000,
    retry: false,
  });
}

export function useFinOpsForecast() {
  return useQuery({
    queryKey: ["argyron", "finops", "forecast"],
    queryFn: () => platformApi.getFinOpsForecast(),
    staleTime: 30_000,
    retry: false,
  });
}

export function useSecurityOverview() {
  return useQuery({
    queryKey: ["argyron", "security", "overview"],
    queryFn: () => platformApi.getSecurityOverview(),
    staleTime: 20_000,
    retry: false,
  });
}

export function useSecurityBlastRadius() {
  return useQuery({
    queryKey: ["argyron", "security", "blast-radius"],
    queryFn: () => platformApi.listBlastRadius(),
    staleTime: 20_000,
    retry: false,
  });
}

export function useSreOverview() {
  return useQuery({
    queryKey: ["argyron", "sre", "overview"],
    queryFn: () => platformApi.getSreOverview(),
    staleTime: 20_000,
    retry: false,
  });
}

export function useSreDependencies() {
  return useQuery({
    queryKey: ["argyron", "sre", "dependencies"],
    queryFn: () => platformApi.listSreDependencies(),
    staleTime: 20_000,
    retry: false,
  });
}

export function useTwinTopology() {
  return useQuery({
    queryKey: ["argyron", "twin", "topology"],
    queryFn: () => platformApi.getTwinTopology(),
    staleTime: 20_000,
    retry: false,
  });
}

export function useInvestigatorStatus() {
  return useQuery({
    queryKey: ["argyron", "investigator", "status"],
    queryFn: () => platformApi.getInvestigatorStatus(),
    staleTime: 20_000,
    retry: false,
  });
}

export function useOrganizations() {
  return useQuery({
    queryKey: ["argyron", "organizations", "all"],
    queryFn: () => platformApi.listOrganizations(),
    staleTime: 30_000,
    retry: false,
  });
}

export function useUnifiedEvents(
  params?: string | { domain?: string; severity?: string; limit?: number }
) {
  const keyPart =
    typeof params === "string"
      ? params
      : JSON.stringify(params ?? {});
  return useQuery({
    queryKey: ["argyron", "events", keyPart || "all"],
    queryFn: () => platformApi.listEvents(params),
    staleTime: 15_000,
    retry: false,
  });
}

export function useBillingOverview() {
  return useQuery({
    queryKey: ["argyron", "billing", "overview"],
    queryFn: () => platformApi.getBillingOverview(),
    staleTime: 20_000,
    retry: false,
  });
}

export function useBillingPlans() {
  return useQuery({
    queryKey: ["argyron", "billing", "plans"],
    queryFn: () => platformApi.listBillingPlans(),
    staleTime: 60_000,
    retry: false,
  });
}

export function useJobs(limit = 40) {
  return useQuery({
    queryKey: ["argyron", "jobs", limit],
    queryFn: () => platformApi.listJobs(limit),
    staleTime: 15_000,
    retry: false,
  });
}

export function useInvalidatePlatformQueries() {
  const qc = useQueryClient();
  return React.useCallback(async () => {
    await qc.invalidateQueries({ queryKey: ["argyron"] });
  }, [qc]);
}
