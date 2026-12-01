import { useDashboardStore } from "@/stores/dashboard-store";

export class PlatformApiError extends Error {
  status: number;
  code: string;
  extra: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    extra: Record<string, unknown> = {}
  ) {
    super(message);
    this.name = "PlatformApiError";
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") {
    return null;
  }
  const encodedName = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(encodedName)) {
      return decodeURIComponent(trimmed.slice(encodedName.length));
    }
  }
  return null;
}

async function platformRequest<T>(
  path: string,
  options: RequestInit & { requireCsrf?: boolean; orgId?: string | null } = {}
): Promise<T> {
  const { requireCsrf = false, orgId, headers, ...init } = options;
  const reqHeaders = new Headers(headers);

  if (init.body && !reqHeaders.has("Content-Type")) {
    reqHeaders.set("Content-Type", "application/json");
  }
  const activeOrgId = orgId ?? useDashboardStore.getState().activeOrganizationId;
  if (activeOrgId && !reqHeaders.has("X-Organization-Id")) {
    reqHeaders.set("X-Organization-Id", activeOrgId);
  }
  if (requireCsrf) {
    const csrf = readCookie("argyron_csrf");
    if (csrf) {
      reqHeaders.set("X-CSRF-Token", csrf);
    }
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      credentials: "include",
      headers: reqHeaders,
      cache: "no-store",
    });
  } catch {
    throw new PlatformApiError(
      0,
      "NETWORK_ERROR",
      "Unable to reach ARGYRON API backend."
    );
  }

  const rawText = await response.text();
  let parsed: Record<string, unknown> = {};
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      parsed = { message: rawText };
    }
  }

  if (!response.ok) {
    const code =
      typeof parsed.code === "string" ? parsed.code : `HTTP_${response.status}`;
    const message =
      typeof parsed.message === "string"
        ? parsed.message
        : `Request failed with status ${response.status}`;
    throw new PlatformApiError(response.status, code, message, parsed);
  }

  return parsed as unknown as T;
}

export interface OrganizationPublic {
  id: string;
  name: string;
  slug: string;
  owner_user_id: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface WorkspacePublic {
  id: string;
  organization_id: string;
  name: string;
  slug: string;
  environment: string;
  is_default: boolean;
  created_at: string;
}

export interface OrganizationMemberPublic {
  id: string;
  organization_id: string;
  user_id: string;
  username: string;
  email: string;
  role: "OWNER" | "ADMIN" | "ENGINEER" | "VIEWER";
  user_status: string;
  joined_at: string;
}

export interface OrganizationInvitationPublic {
  id: string;
  organization_id: string;
  email: string;
  role: "OWNER" | "ADMIN" | "ENGINEER" | "VIEWER";
  status: string;
  expires_at: string;
  created_at: string;
}

export interface OrganizationSettingsPublic {
  organization_id: string;
  default_aws_region: string;
  require_mfa_for_admins: boolean;
  allowed_ip_cidrs: string[];
  cost_budget_monthly_usd: number | null;
  retention_days: number;
  metadata_json: Record<string, unknown>;
  updated_at: string;
}

export interface CurrentOrganizationResponse {
  organization: OrganizationPublic;
  role: "OWNER" | "ADMIN" | "ENGINEER" | "VIEWER";
  permissions: string[];
  workspaces: WorkspacePublic[];
  settings?: OrganizationSettingsPublic | null;
}

export interface OrganizationListResponse {
  active_organization_id: string | null;
  organizations: Array<CurrentOrganizationResponse & { is_active: boolean }>;
}

export interface AuditLogPublic {
  id: string;
  organization_id: string;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  ip_address: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AuditLogListResponse {
  organization_id: string;
  total: number;
  items: AuditLogPublic[];
}

export interface AwsExternalIdRotateResponse {
  connection: AwsConnectionPublic;
  new_external_id: string;
  trust_policy: Record<string, unknown>;
  message: string;
}

export interface DiscoveryRunPublic {
  id: string;
  organization_id: string;
  aws_connection_id: string;
  status: string;
  regions_scanned: string[];
  resources_discovered: number;
  resources_created: number;
  resources_updated: number;
  resources_removed: number;
  partial_errors: Array<Record<string, unknown>>;
  started_at: string;
  completed_at: string | null;
}

export interface ResourceRelationshipPublic {
  id: string;
  source_resource_id: string;
  target_resource_id: string;
  relation_type: string;
  metadata_json: Record<string, unknown>;
  last_observed_at: string;
}

export interface ResourceHistoryPublic {
  id: string;
  change_type: string;
  previous_hash: string | null;
  new_hash: string;
  diff_summary: string | null;
  observed_at: string;
}

export interface ResourceDetailResponse {
  resource: AwsResourcePublic;
  relationships: ResourceRelationshipPublic[];
  history: ResourceHistoryPublic[];
}

export interface BudgetRecordPublic {
  id: string;
  aws_account_id: string;
  budget_name: string;
  budget_type: string;
  limit_amount: number;
  actual_spend: number;
  forecasted_spend: number | null;
  currency: string;
  last_synced_at: string;
}

export interface CloudAlarmPublic {
  id: string;
  alarm_name: string;
  alarm_arn: string | null;
  region: string;
  namespace: string | null;
  metric_name: string | null;
  state_value: string;
  state_reason: string | null;
  threshold: number | null;
  comparison_operator: string | null;
  dimensions: Record<string, unknown>;
  last_observed_at: string;
}

export interface TelemetryMetricPublic {
  id: string;
  resource_id: string;
  region: string;
  namespace: string;
  metric_name: string;
  dimensions: Record<string, unknown>;
  statistic: string;
  value: number;
  unit: string;
  collected_at: string;
}

export interface TopologySnapshotPublic {
  id: string;
  version: number;
  region_scope: string;
  node_count: number;
  edge_count: number;
  provenance: Record<string, unknown>;
  discovered_at: string;
}

export interface DependencyTraceResponse {
  node_key: string;
  upstream: string[];
  downstream: string[];
}

export interface BlastRadiusTraceResponse {
  node_key: string;
  impacted_node_keys: string[];
  impact_count: number;
}

export interface BackgroundJobPublic {
  id: string;
  job_type: string;
  status: string;
  celery_task_id: string | null;
  idempotency_key: string | null;
  attempts: number;
  max_attempts: number;
  payload: Record<string, unknown>;
  result: Record<string, unknown>;
  error_message: string | null;
  queued_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface SubscriptionPlanPublic {
  id: string;
  code: string;
  name: string;
  monthly_price_usd: number;
  included_resources_limit: number;
  included_ai_tokens: number;
  features: Record<string, unknown>;
}

export interface UserProfileResponse {
  user: {
    id: string;
    username: string;
    email: string;
    mobile_number: string;
    status: string;
    email_verified: boolean;
    mobile_verified: boolean;
    created_at: string;
  };
  active_sessions_count: number;
  password_updated_at: string | null;
}

export interface AwsOnboardingChallengeResponse {
  challenge_id: string;
  organization_id: string;
  external_id: string;
  suggested_role_name: string;
  target_account_id: string | null;
  expires_at: string;
  trust_policy: Record<string, unknown>;
  permissions_policy: Record<string, unknown>;
}

export interface AwsConnectionPublic {
  id: string;
  organization_id: string;
  workspace_id: string | null;
  aws_account_id: string;
  display_name: string;
  role_arn: string;
  external_id: string;
  default_region: string;
  regions_enabled: string[];
  status: "CONNECTED" | "DISCONNECTED" | "ERROR" | string;
  caller_arn: string | null;
  last_verified_at: string | null;
  last_sync_at: string | null;
  last_error_code: string | null;
  last_error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface AwsConnectionListResponse {
  organization_id: string;
  connected_count: number;
  connections: AwsConnectionPublic[];
}

export interface InventorySummaryResponse {
  organization_id: string;
  aws_connected: boolean;
  connected_accounts_count: number;
  total_resources: number;
  by_type: Record<string, number>;
  by_region: Record<string, number>;
  last_sync_at: string | null;
  message: string;
}

export interface AwsResourcePublic {
  id: string;
  organization_id: string;
  aws_connection_id: string;
  aws_account_id: string;
  region: string;
  resource_id: string;
  resource_arn: string | null;
  resource_type: string;
  resource_name: string;
  status: string;
  tags: Record<string, string>;
  configuration: Record<string, unknown>;
  discovered_at: string;
  last_observed_at: string;
}

export interface FinOpsOverviewResponse {
  organization_id: string;
  aws_connected: boolean;
  data_available: boolean;
  currency: string;
  total_spend_usd: number | null;
  monthly_spend_usd: number | null;
  budget_utilization_percent: number | null;
  anomaly_count: number;
  open_recommendations_count: number;
  estimated_monthly_savings_usd: number | null;
  daily_trend: Array<{
    date: string;
    unblended_cost_usd: number;
    amortized_cost_usd: number;
  }>;
  service_breakdown: Array<{
    key: string;
    unblended_cost_usd: number;
    share_percent: number;
  }>;
  account_breakdown: Array<{
    key: string;
    unblended_cost_usd: number;
    share_percent: number;
  }>;
  region_breakdown: Array<{
    key: string;
    unblended_cost_usd: number;
    share_percent: number;
  }>;
  unavailable_reason: string | null;
}

export interface FinOpsForecastResponse {
  organization_id: string;
  available: boolean;
  projected_total_usd: number | null;
  method: string;
  points: Array<{
    date: string;
    projected_usd: number;
    upper_bound_usd: number;
    lower_bound_usd: number;
  }>;
  message: string;
}

export interface CostAnomalyPublic {
  id: string;
  aws_account_id: string;
  service: string;
  region: string;
  anomaly_date: string;
  expected_cost: number;
  actual_cost: number;
  impact_usd: number;
  severity: string;
  confidence: number;
  status: string;
  evidence: Record<string, unknown>;
  detected_at: string;
}

export interface OptimizationRecommendationPublic {
  id: string;
  resource_ref: string;
  category: string;
  finding: string;
  evidence: Record<string, unknown>;
  estimated_monthly_savings_usd: number;
  savings_disclaimer: string;
  confidence: number;
  recommendation: string;
  risk: string;
  status: string;
  generated_at: string;
}

export interface SecurityOverviewResponse {
  organization_id: string;
  aws_connected: boolean;
  assessed_resources_count: number;
  open_findings_count: number;
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
  posture_score: number | null;
  severity_breakdown: Record<string, number>;
  category_breakdown: Record<string, number>;
  message: string;
}

export interface SecurityFindingPublic {
  id: string;
  finding_key: string;
  resource_id: string;
  resource_type: string;
  region: string;
  severity: string;
  category: string;
  title: string;
  description: string;
  evidence: Record<string, unknown>;
  source_service: string;
  compliance_status: string;
  blast_radius_score: number;
  blast_radius_resources: string[];
  status: string;
  recommended_action: string;
}

export interface BlastRadiusEntry {
  finding_id: string;
  resource_id: string;
  resource_type: string;
  severity: string;
  blast_radius_score: number;
  impacted_resources: string[];
  recommended_action: string;
}

export interface ReliabilityOverviewResponse {
  organization_id: string;
  aws_connected: boolean;
  data_available: boolean;
  alarm_count: number;
  active_alarms_count: number;
  open_incidents_count: number;
  dependency_count: number;
  metrics_datapoints_count: number;
  avg_cpu_percent: number | null;
  latest_metrics: Array<{
    id: string;
    resource_id: string;
    region: string;
    namespace: string;
    metric_name: string;
    value: number;
    unit: string;
    collected_at: string;
  }>;
  message: string;
}

export interface IncidentPublic {
  id: string;
  title: string;
  severity: string;
  status: string;
  affected_service: string;
  affected_resource_id: string | null;
  root_cause_summary: string;
  correlation_evidence: Record<string, unknown>;
  started_at: string;
  resolved_at: string | null;
}

export interface ServiceDependencyPublic {
  id: string;
  source_service: string;
  target_service: string;
  source_resource_id: string;
  target_resource_id: string;
  protocol: string;
  dependency_type: string;
}

export interface TopologyNodePublic {
  id: string;
  node_key: string;
  aws_account_id: string;
  region: string;
  resource_type: string;
  label: string;
  layer: string;
  status: string;
  position_x: number;
  position_y: number;
  metadata_json: Record<string, unknown>;
}

export interface TopologyEdgePublic {
  id: string;
  source_node_key: string;
  target_node_key: string;
  relation: string;
}

export interface TopologyGraphResponse {
  organization_id: string;
  aws_connected: boolean;
  data_available: boolean;
  snapshot: {
    id: string;
    version: number;
    region_scope: string;
    node_count: number;
    edge_count: number;
    discovered_at: string;
  } | null;
  nodes: TopologyNodePublic[];
  edges: TopologyEdgePublic[];
  message: string;
}

export interface InvestigatorStatusResponse {
  configured: boolean;
  provider: string;
  model: string;
  evidence_count: number;
  pgvector_enabled: boolean;
  message: string;
}

export interface InvestigationSessionPublic {
  id: string;
  title: string;
  domain_focus: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface InvestigationMessagePublic {
  id: string;
  session_id: string;
  role: string;
  content: string;
  verified_facts: Array<{ statement: string; evidence_ids: string[] }>;
  explanations: Array<{ statement: string; evidence_ids: string[] }>;
  recommendations: Array<{ action: string; risk_level: string; evidence_ids: string[] }>;
  unverified_hypotheses: Array<{ statement: string; verification_step: string }>;
  cited_evidence_ids: string[];
  model_name: string | null;
  prompt_version: string | null;
  token_usage: Record<string, number>;
  created_at: string;
}

export interface EvidenceRecordPublic {
  id: string;
  domain: string;
  source_table: string;
  source_id: string;
  title: string;
  summary_text: string;
  updated_at: string;
}

export interface PlatformEventPublic {
  id: string;
  domain: string;
  event_type: string;
  severity: string;
  resource_type: string | null;
  resource_id: string | null;
  title: string;
  details: Record<string, unknown>;
  source: "platform_event" | "audit_log";
  occurred_at: string;
}

export interface BillingOverviewResponse {
  organization_id: string;
  payment_provider_configured: boolean;
  payment_provider: string;
  plan: {
    id: string;
    code: string;
    name: string;
    monthly_price_usd: number;
    included_resources_limit: number;
    included_ai_tokens: number;
  };
  subscription: {
    id: string;
    status: string;
    payment_provider: string;
    current_period_start: string;
    current_period_end: string;
  };
  usage: Array<{
    metric_name: string;
    quantity: number;
    unit: string;
    included_limit: number | null;
  }>;
  invoices: Array<{
    id: string;
    invoice_number: string;
    status: string;
    currency: string;
    amount_usd: number;
    period_start?: string;
    period_end?: string;
    line_items?: Array<Record<string, unknown>>;
    issued_at: string;
  }>;
  message: string;
}

export interface SessionListItem {
  session_id: string;
  ip_address: string | null;
  user_agent: string | null;
  remember_me: boolean;
  is_current: boolean;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
}

export const platformApi = {
  // Organizations & Team
  listOrganizations: () =>
    platformRequest<OrganizationListResponse>("/api/v1/organizations"),
  createOrganization: (body: {
    name: string;
    slug?: string;
    default_workspace_name?: string;
    default_aws_region?: string;
  }) =>
    platformRequest<CurrentOrganizationResponse>("/api/v1/organizations", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify(body),
    }),
  updateOrganization: (orgId: string, body: { name: string }) =>
    platformRequest<CurrentOrganizationResponse>(`/api/v1/organizations/${orgId}`, {
      method: "PATCH",
      requireCsrf: true,
      body: JSON.stringify(body),
    }),
  switchOrganization: (organizationId: string) =>
    platformRequest<{
      switched: boolean;
      active_organization_id: string;
      organization: OrganizationPublic;
      role: string;
      permissions: string[];
    }>("/api/v1/organizations/switch", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify({ organization_id: organizationId }),
    }),
  getCurrentOrganization: () =>
    platformRequest<CurrentOrganizationResponse>("/api/v1/organizations/current"),
  getOrganizationSettings: (orgId: string) =>
    platformRequest<OrganizationSettingsPublic>(`/api/v1/organizations/${orgId}/settings`),
  updateOrganizationSettings: (
    orgId: string,
    body: {
      default_aws_region?: string;
      require_mfa_for_admins?: boolean;
      allowed_ip_cidrs?: string[];
      cost_budget_monthly_usd?: number | null;
      retention_days?: number;
    }
  ) =>
    platformRequest<OrganizationSettingsPublic>(`/api/v1/organizations/${orgId}/settings`, {
      method: "PATCH",
      requireCsrf: true,
      body: JSON.stringify(body),
    }),
  createWorkspace: (orgId: string, body: { name: string; environment: string }) =>
    platformRequest<WorkspacePublic>(`/api/v1/organizations/${orgId}/workspaces`, {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify(body),
    }),
  listMembers: (orgId: string) =>
    platformRequest<{ organization_id: string; members: OrganizationMemberPublic[] }>(
      `/api/v1/organizations/${orgId}/members`
    ),
  listInvitations: (orgId: string) =>
    platformRequest<{ organization_id: string; invitations: OrganizationInvitationPublic[] }>(
      `/api/v1/organizations/${orgId}/invitations`
    ),
  inviteMember: (orgId: string, body: { email: string; role: string }) =>
    platformRequest<OrganizationInvitationPublic>(`/api/v1/organizations/${orgId}/members/invite`, {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify(body),
    }),
  acceptInvitation: (token: string) =>
    platformRequest<{
      accepted: boolean;
      organization: OrganizationPublic;
      role: string;
      message: string;
    }>("/api/v1/organizations/invitations/accept", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify({ token }),
    }),
  updateMemberRole: (orgId: string, userId: string, role: string) =>
    platformRequest<OrganizationMemberPublic>(`/api/v1/organizations/${orgId}/members/${userId}`, {
      method: "PATCH",
      requireCsrf: true,
      body: JSON.stringify({ role }),
    }),
  removeMember: (orgId: string, userId: string) =>
    platformRequest<void>(`/api/v1/organizations/${orgId}/members/${userId}`, {
      method: "DELETE",
      requireCsrf: true,
    }),
  transferOwnership: (orgId: string, targetUserId: string) =>
    platformRequest<{ transferred: boolean; message?: string }>(
      `/api/v1/organizations/${orgId}/transfer-ownership`,
      {
        method: "POST",
        requireCsrf: true,
        body: JSON.stringify({ target_user_id: targetUserId }),
      }
    ),
  listAuditLogs: (
    orgId: string,
    params: { action?: string; limit?: number; offset?: number } = {}
  ) => {
    const sp = new URLSearchParams();
    if (params.action) sp.set("action", params.action);
    if (params.limit != null) sp.set("limit", String(params.limit));
    if (params.offset != null) sp.set("offset", String(params.offset));
    const qs = sp.toString();
    return platformRequest<AuditLogListResponse>(
      `/api/v1/organizations/${orgId}/audit-logs${qs ? `?${qs}` : ""}`
    );
  },

  // AWS Connections
  listAwsConnections: () =>
    platformRequest<AwsConnectionListResponse>("/api/v1/integrations/aws/connections"),
  createAwsChallenge: (targetAccountId?: string) =>
    platformRequest<AwsOnboardingChallengeResponse>("/api/v1/integrations/aws/challenges", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify(targetAccountId ? { target_account_id: targetAccountId } : {}),
    }),
  createAwsConnection: (body: {
    display_name: string;
    aws_account_id: string;
    role_arn: string;
    external_id: string;
    default_region: string;
    regions_enabled: string[];
  }) =>
    platformRequest<AwsConnectionPublic>("/api/v1/integrations/aws/connections", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify(body),
    }),
  verifyAwsConnection: (connectionId: string) =>
    platformRequest<AwsConnectionPublic>(`/api/v1/integrations/aws/connections/${connectionId}/verify`, {
      method: "POST",
      requireCsrf: true,
    }),
  reconnectAwsConnection: (
    connectionId: string,
    body: { role_arn?: string; default_region?: string; regions_enabled?: string[] }
  ) =>
    platformRequest<AwsConnectionPublic>(
      `/api/v1/integrations/aws/connections/${connectionId}/reconnect`,
      {
        method: "POST",
        requireCsrf: true,
        body: JSON.stringify(body),
      }
    ),
  rotateAwsExternalId: (connectionId: string) =>
    platformRequest<AwsExternalIdRotateResponse>(
      `/api/v1/integrations/aws/connections/${connectionId}/rotate-external-id`,
      {
        method: "POST",
        requireCsrf: true,
      }
    ),
  deleteAwsConnection: (connectionId: string) =>
    platformRequest<AwsConnectionPublic>(`/api/v1/integrations/aws/connections/${connectionId}/disconnect`, {
      method: "POST",
      requireCsrf: true,
    }),

  // Inventory & Sync Jobs
  getInventorySummary: () =>
    platformRequest<InventorySummaryResponse>("/api/v1/inventory/summary"),
  listInventoryResources: (
    params: {
      q?: string;
      search?: string;
      resource_type?: string;
      region?: string;
      status?: string;
      limit?: number;
      offset?: number;
    } = {}
  ) => {
    const sp = new URLSearchParams();
    const searchVal = params.search ?? params.q;
    if (searchVal) sp.set("search", searchVal);
    if (params.resource_type) sp.set("resource_type", params.resource_type);
    if (params.region) sp.set("region", params.region);
    if (params.status) sp.set("status", params.status);
    if (params.limit != null) sp.set("limit", String(params.limit));
    if (params.offset != null) sp.set("offset", String(params.offset));
    const qs = sp.toString();
    return platformRequest<{ items: AwsResourcePublic[]; total: number }>(
      `/api/v1/inventory/resources${qs ? `?${qs}` : ""}`
    );
  },
  getInventoryResourceDetail: (resourceUuid: string) =>
    platformRequest<ResourceDetailResponse>(`/api/v1/inventory/resources/${resourceUuid}`),
  listDiscoveryRuns: (limit = 25) =>
    platformRequest<DiscoveryRunPublic[]>(`/api/v1/inventory/runs?limit=${limit}`),
  syncInventory: (awsConnectionId?: string) =>
    platformRequest<{ discovery_run_id?: string }>("/api/v1/inventory/sync", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify(awsConnectionId ? { aws_connection_id: awsConnectionId } : {}),
    }),

  // FinOps
  getFinOpsOverview: (days = 30) =>
    platformRequest<FinOpsOverviewResponse>(`/api/v1/finops/overview?days=${days}`),
  getFinOpsForecast: () =>
    platformRequest<FinOpsForecastResponse>("/api/v1/finops/forecast"),
  listFinOpsAnomalies: () =>
    platformRequest<CostAnomalyPublic[]>("/api/v1/finops/anomalies"),
  listFinOpsBudgets: () =>
    platformRequest<BudgetRecordPublic[]>("/api/v1/finops/budgets"),
  listFinOpsRecommendations: () =>
    platformRequest<OptimizationRecommendationPublic[]>("/api/v1/finops/recommendations"),
  updateFinOpsRecommendation: (id: string, status: "OPEN" | "REVIEWED" | "DISMISSED") =>
    platformRequest<OptimizationRecommendationPublic>(`/api/v1/finops/recommendations/${id}`, {
      method: "PATCH",
      requireCsrf: true,
      body: JSON.stringify({ status }),
    }),
  syncFinOps: (awsConnectionId?: string) =>
    platformRequest("/api/v1/finops/sync", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify(awsConnectionId ? { aws_connection_id: awsConnectionId } : {}),
    }),

  // Security
  getSecurityOverview: () =>
    platformRequest<SecurityOverviewResponse>("/api/v1/security/overview"),
  listSecurityFindings: (
    params?:
      | string
      | { severity?: string; category?: string; status?: string; limit?: number; offset?: number }
  ) => {
    const opts = typeof params === "string" ? { status: params } : params ?? {};
    const sp = new URLSearchParams();
    if (opts.severity) sp.set("severity", opts.severity);
    if (opts.category) sp.set("category", opts.category);
    if (opts.status) sp.set("status", opts.status);
    if (opts.limit != null) sp.set("limit", String(opts.limit));
    if (opts.offset != null) sp.set("offset", String(opts.offset));
    const qs = sp.toString();
    return platformRequest<SecurityFindingPublic[]>(
      `/api/v1/security/findings${qs ? `?${qs}` : ""}`
    );
  },
  listBlastRadius: () =>
    platformRequest<BlastRadiusEntry[]>("/api/v1/security/blast-radius"),
  updateSecurityFindingStatus: (id: string, status: "OPEN" | "SUPPRESSED" | "RESOLVED") =>
    platformRequest<SecurityFindingPublic>(`/api/v1/security/findings/${id}`, {
      method: "PATCH",
      requireCsrf: true,
      body: JSON.stringify({ status }),
    }),
  syncSecurity: (awsConnectionId?: string) =>
    platformRequest("/api/v1/security/sync", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify(awsConnectionId ? { aws_connection_id: awsConnectionId } : {}),
    }),

  // SRE
  getSreOverview: () =>
    platformRequest<ReliabilityOverviewResponse>("/api/v1/sre/overview"),
  listSreAlarms: () =>
    platformRequest<CloudAlarmPublic[]>("/api/v1/sre/alarms"),
  listSreMetrics: (params: { resource_id?: string; metric_name?: string; limit?: number } = {}) => {
    const sp = new URLSearchParams();
    if (params.resource_id) sp.set("resource_id", params.resource_id);
    if (params.metric_name) sp.set("metric_name", params.metric_name);
    if (params.limit != null) sp.set("limit", String(params.limit));
    const qs = sp.toString();
    return platformRequest<TelemetryMetricPublic[]>(`/api/v1/sre/metrics${qs ? `?${qs}` : ""}`);
  },
  listSreIncidents: () =>
    platformRequest<IncidentPublic[]>("/api/v1/sre/incidents"),
  getSreIncidentDetail: (incidentId: string) =>
    platformRequest<IncidentPublic>(`/api/v1/sre/incidents/${incidentId}`),
  updateSreIncidentStatus: (id: string, status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED") =>
    platformRequest<IncidentPublic>(`/api/v1/sre/incidents/${id}`, {
      method: "PATCH",
      requireCsrf: true,
      body: JSON.stringify({ status }),
    }),
  listSreDependencies: () =>
    platformRequest<ServiceDependencyPublic[]>("/api/v1/sre/dependencies"),
  syncSre: (awsConnectionId?: string) =>
    platformRequest("/api/v1/sre/sync", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify(awsConnectionId ? { aws_connection_id: awsConnectionId } : {}),
    }),

  // Digital Twin
  getTwinTopology: (snapshotId?: string) =>
    platformRequest<TopologyGraphResponse>(
      `/api/v1/twin/topology${snapshotId ? `?snapshot_id=${encodeURIComponent(snapshotId)}` : ""}`
    ),
  listTwinSnapshots: () =>
    platformRequest<TopologySnapshotPublic[]>("/api/v1/twin/snapshots"),
  traceTwinDependencies: (nodeKey: string, depth = 3) =>
    platformRequest<DependencyTraceResponse>(
      `/api/v1/twin/dependencies/${encodeURIComponent(nodeKey)}?depth=${depth}`
    ),
  traceTwinBlastRadius: (nodeKey: string, depth = 3) =>
    platformRequest<BlastRadiusTraceResponse>(
      `/api/v1/twin/blast-radius/${encodeURIComponent(nodeKey)}?depth=${depth}`
    ),
  syncTwin: (awsConnectionId?: string) =>
    platformRequest("/api/v1/twin/sync", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify(awsConnectionId ? { aws_connection_id: awsConnectionId } : {}),
    }),

  // AI Investigator
  getInvestigatorStatus: () =>
    platformRequest<InvestigatorStatusResponse>("/api/v1/investigator/status"),
  indexInvestigatorEvidence: () =>
    platformRequest<{ indexed_count: number }>("/api/v1/investigator/index", {
      method: "POST",
      requireCsrf: true,
    }),
  searchEvidence: (params?: string | { q?: string; domain?: string; limit?: number }) => {
    const opts = typeof params === "string" ? { q: params } : params ?? {};
    const sp = new URLSearchParams();
    if (opts.q) sp.set("q", opts.q);
    if (opts.domain) sp.set("domain", opts.domain);
    if (opts.limit != null) sp.set("limit", String(opts.limit));
    const qs = sp.toString();
    return platformRequest<EvidenceRecordPublic[]>(
      `/api/v1/investigator/evidence${qs ? `?${qs}` : ""}`
    );
  },
  listInvestigatorSessions: () =>
    platformRequest<InvestigationSessionPublic[]>("/api/v1/investigator/sessions"),
  createInvestigatorSession: (title: string, domainFocus?: string) =>
    platformRequest<InvestigationSessionPublic>("/api/v1/investigator/sessions", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify({ title, domain_focus: domainFocus }),
    }),
  getInvestigatorSession: (sessionId: string) =>
    platformRequest<{
      session: InvestigationSessionPublic;
      messages: InvestigationMessagePublic[];
    }>(`/api/v1/investigator/sessions/${sessionId}`),
  sendInvestigatorMessage: (sessionId: string, prompt: string, domainFocus?: string) =>
    platformRequest<InvestigationMessagePublic>(
      `/api/v1/investigator/sessions/${sessionId}/messages`,
      {
        method: "POST",
        requireCsrf: true,
        body: JSON.stringify({ prompt, domain_focus: domainFocus }),
      }
    ),

  // Events, Jobs & Billing
  listEvents: (params?: string | { domain?: string; severity?: string; limit?: number }) => {
    const opts = typeof params === "string" ? { domain: params } : params ?? {};
    const sp = new URLSearchParams();
    if (opts.domain) sp.set("domain", opts.domain);
    if (opts.severity) sp.set("severity", opts.severity);
    if (opts.limit != null) sp.set("limit", String(opts.limit));
    const qs = sp.toString();
    return platformRequest<PlatformEventPublic[]>(
      `/api/v1/events${qs ? `?${qs}` : ""}`
    );
  },
  listJobs: (limit = 40) =>
    platformRequest<BackgroundJobPublic[]>(`/api/v1/jobs?limit=${limit}`),
  dispatchJob: (
    jobType: "aws_discovery" | "finops_sync" | "security_sync" | "sre_sync" | "twin_sync" | "ai_index",
    awsConnectionId?: string,
    idempotencyKey?: string
  ) =>
    platformRequest<BackgroundJobPublic>("/api/v1/jobs/dispatch", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify({
        job_type: jobType,
        aws_connection_id: awsConnectionId,
        idempotency_key: idempotencyKey,
      }),
    }),
  listBillingPlans: () =>
    platformRequest<SubscriptionPlanPublic[]>("/api/v1/billing/plans"),
  getBillingOverview: () =>
    platformRequest<BillingOverviewResponse>("/api/v1/billing/overview"),
  selectBillingPlan: (planCode: "starter" | "enterprise" | "sovereign") =>
    platformRequest<BillingOverviewResponse>("/api/v1/billing/subscription", {
      method: "POST",
      requireCsrf: true,
      body: JSON.stringify({ plan_code: planCode }),
    }),
  payInvoice: (invoiceId: string) =>
    platformRequest(`/api/v1/billing/invoices/${invoiceId}/pay`, {
      method: "POST",
      requireCsrf: true,
    }),

  // User Profile & Sessions
  getMyProfile: () =>
    platformRequest<UserProfileResponse>("/api/v1/users/me"),
  updateProfile: (body: { username: string }) =>
    platformRequest<UserProfileResponse>("/api/v1/users/me", {
      method: "PATCH",
      requireCsrf: true,
      body: JSON.stringify(body),
    }),
  changePassword: (body: {
    current_password: string;
    new_password: string;
    confirm_password: string;
    revoke_other_sessions?: boolean;
  }) =>
    platformRequest<{ changed: boolean; sessions_revoked: number; message: string }>(
      "/api/v1/users/me/change-password",
      {
        method: "POST",
        requireCsrf: true,
        body: JSON.stringify(body),
      }
    ),
  deactivateAccount: (body: { current_password: string; reason?: string }) =>
    platformRequest<{ message: string; sessions_revoked: number }>(
      "/api/v1/users/me/deactivate",
      {
        method: "POST",
        requireCsrf: true,
        body: JSON.stringify(body),
      }
    ),
  listSessions: () =>
    platformRequest<{ sessions: SessionListItem[]; active_count: number }>(
      "/api/v1/auth/sessions"
    ),
  revokeSession: (sessionId: string) =>
    platformRequest(`/api/v1/auth/sessions/${sessionId}`, {
      method: "DELETE",
      requireCsrf: true,
    }),
  revokeOtherSessions: () =>
    platformRequest("/api/v1/auth/sessions/revoke-all", {
      method: "POST",
      requireCsrf: true,
    }),
};
