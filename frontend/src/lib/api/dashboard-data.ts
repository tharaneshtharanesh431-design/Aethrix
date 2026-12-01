import type { MeResponse } from "@/lib/auth-api";
import type {
  AwsConnectionStatus,
  BlastRadiusEntity,
  DashboardTimelineEvent,
  DomainSummarySpec,
  InfraBlueprintEdge,
  InfraBlueprintNode,
  InvestigatorPromptTemplate,
  PropagationStageSpec,
} from "@/types/dashboard";

export const CURRENT_AWS_CONNECTION_STATUS: AwsConnectionStatus = "NOT_CONNECTED";

export const DOMAIN_SUMMARY_CARDS: DomainSummarySpec[] = [
  {
    id: "finops",
    code: "01 · FINOPS",
    title: "FinOps Intelligence",
    href: "/dashboard/finops",
    statusLabel: "Awaiting AWS connection.",
    emptyHeadline: "Connect AWS account to begin.",
    metrics: [
      { label: "Cloud Expenditure", value: "—" },
      { label: "Cost Trend", value: "—" },
      { label: "Budget Utilization", value: "—" },
      { label: "Cost Anomalies", value: "—" },
    ],
    trendSeries: [18, 22, 20, 26, 24, 28, 26],
  },
  {
    id: "security",
    code: "02 · SECURITY",
    title: "Cloud Security",
    href: "/dashboard/security",
    statusLabel: "Awaiting AWS connection.",
    emptyHeadline: "No telemetry available.",
    metrics: [
      { label: "Security Posture", value: "—" },
      { label: "Critical Findings", value: "—" },
      { label: "High-Risk Resources", value: "—" },
      { label: "Assessment State", value: "Not Run" },
    ],
    trendSeries: [32, 30, 34, 29, 31, 30, 32],
  },
  {
    id: "reliability",
    code: "03 · SRE",
    title: "SRE & Reliability",
    href: "/dashboard/reliability",
    statusLabel: "Awaiting AWS connection.",
    emptyHeadline: "No telemetry available.",
    metrics: [
      { label: "Service Health", value: "—" },
      { label: "Active Incidents", value: "—" },
      { label: "Availability (SLO)", value: "—" },
      { label: "Reliability Trend", value: "—" },
    ],
    trendSeries: [26, 28, 27, 29, 28, 30, 29],
  },
  {
    id: "digital-twin",
    code: "04 · TWIN",
    title: "Infrastructure Digital Twin",
    href: "/dashboard/digital-twin",
    statusLabel: "Awaiting AWS connection.",
    emptyHeadline: "Connect AWS account to begin.",
    metrics: [
      { label: "Discovered Resources", value: "—" },
      { label: "Connected Services", value: "—" },
      { label: "Dependency Links", value: "—" },
      { label: "Topology Health", value: "—" },
    ],
    trendSeries: [16, 19, 23, 21, 25, 27, 26],
  },
  {
    id: "investigator",
    code: "05 · AI OPS",
    title: "AI Operations Intelligence",
    href: "/dashboard/investigator",
    statusLabel: "Awaiting AWS connection.",
    emptyHeadline: "Connect AWS account to begin.",
    metrics: [
      { label: "Active Investigations", value: "—" },
      { label: "Detected Anomalies", value: "—" },
      { label: "Verified Insights", value: "—" },
      { label: "Pending Actions", value: "—" },
    ],
    trendSeries: [14, 18, 17, 22, 21, 25, 24],
  },
];

/**
 * Structural reference blueprint mapped across AWS Organizations -> Regions -> VPC -> Compute / Storage / Database.
 * Nodes explicitly reflect target topology slots awaiting AWS read-only IAM discovery.
 */
export const INFRA_BLUEPRINT_NODES: InfraBlueprintNode[] = [
  {
    id: "aws-account",
    label: "AWS Account Boundary",
    category: "Target AWS Organization / Account",
    awsKind: "org",
    layer: "account",
    region: "Global",
    cidrOrScope: "Awaiting IAM Role ARN",
    status: "awaiting_connection",
    dependencies: ["region-us-east", "region-eu-west"],
    summary: "Root billing, SCP, and CloudTrail ingestion boundary once read-only IAM delegation is attached.",
    position: { x: 295, y: 20 },
  },
  {
    id: "region-us-east",
    label: "Primary Region Slot (us-east-1)",
    category: "Regional Scope",
    awsKind: "vpc",
    layer: "region",
    region: "us-east-1",
    cidrOrScope: "Regional Telemetry Scope",
    status: "awaiting_connection",
    dependencies: ["vpc-primary"],
    summary: "Primary production AWS region target for CloudWatch metrics, VPC Flow Logs, and CUR attribution.",
    position: { x: 105, y: 150 },
  },
  {
    id: "region-eu-west",
    label: "Secondary Region Slot (eu-west-1)",
    category: "Failover Scope",
    awsKind: "vpc",
    layer: "region",
    region: "eu-west-1",
    cidrOrScope: "Cross-Region Boundary",
    status: "awaiting_connection",
    dependencies: ["storage-s3"],
    summary: "Secondary / disaster-recovery region target evaluated for inter-region data transfer & replica posture.",
    position: { x: 485, y: 150 },
  },
  {
    id: "vpc-primary",
    label: "Core VPC Boundary",
    category: "Virtual Private Cloud",
    awsKind: "alb",
    layer: "vpc",
    region: "us-east-1",
    cidrOrScope: "CIDR Slot · Awaiting Discovery",
    status: "awaiting_connection",
    dependencies: ["compute-eks", "database-aurora"],
    summary: "Maps ingress load balancers, NAT gateways, route tables, and security group boundaries.",
    position: { x: 105, y: 290 },
  },
  {
    id: "compute-eks",
    label: "Compute Cluster Layer",
    category: "EKS / ECS / EC2 Slot",
    awsKind: "eks",
    layer: "compute",
    region: "us-east-1",
    cidrOrScope: "Workloads · — instances",
    status: "awaiting_connection",
    dependencies: ["storage-s3", "database-aurora"],
    summary: "Discovers pod/node autoscaling, right-sizing headroom, and OpenTelemetry span emitters.",
    position: { x: 20, y: 440 },
  },
  {
    id: "storage-s3",
    label: "Object & Archive Storage",
    category: "Amazon S3 / EBS Slot",
    awsKind: "s3",
    layer: "storage",
    region: "us-east-1 / eu-west-1",
    cidrOrScope: "Encryption & Public Access Audit",
    status: "awaiting_connection",
    dependencies: [],
    summary: "Tracks bucket exposure posture, lifecycle tiering spend, and cross-region replication traffic.",
    position: { x: 495, y: 365 },
  },
  {
    id: "database-aurora",
    label: "Relational Persistence Tier",
    category: "Amazon Aurora / RDS Slot",
    awsKind: "aurora",
    layer: "database",
    region: "us-east-1",
    cidrOrScope: "IOPS & Read Replica Slot",
    status: "awaiting_connection",
    dependencies: [],
    summary: "Correlates query saturation, connection pool pressure, and storage I/O billing lines.",
    position: { x: 265, y: 455 },
  },
];

export const INFRA_BLUEPRINT_EDGES: InfraBlueprintEdge[] = [
  {
    id: "e-org-east",
    source: "aws-account",
    target: "region-us-east",
    label: "Account Scope",
    relation: "contains",
  },
  {
    id: "e-org-west",
    source: "aws-account",
    target: "region-eu-west",
    label: "Replica Scope",
    relation: "contains",
  },
  {
    id: "e-east-vpc",
    source: "region-us-east",
    target: "vpc-primary",
    label: "Network Fabric",
    relation: "contains",
  },
  {
    id: "e-vpc-eks",
    source: "vpc-primary",
    target: "compute-eks",
    label: "Ingress Route",
    relation: "routes",
  },
  {
    id: "e-eks-aurora",
    source: "compute-eks",
    target: "database-aurora",
    label: "Read / Write Dependency",
    relation: "persists",
  },
  {
    id: "e-vpc-aurora",
    source: "vpc-primary",
    target: "database-aurora",
    label: "Private Subnet Policy",
    relation: "contains",
  },
  {
    id: "e-eks-s3",
    source: "compute-eks",
    target: "storage-s3",
    label: "Artifact & Log Stream",
    relation: "persists",
  },
  {
    id: "e-west-s3",
    source: "region-eu-west",
    target: "storage-s3",
    label: "Cross-Region Target",
    relation: "replicates",
  },
];

export const SECURITY_BLAST_RADIUS_MODEL: BlastRadiusEntity[] = [
  {
    id: "iam-boundary",
    title: "IAM Principal & AssumeRole Surface",
    layer: "Identity Layer",
    awsKind: "iam",
    riskClassification: "Unassessed · Awaiting Ingestion",
    upstreamCount: "—",
    downstreamCount: "—",
    affectedPaths: ["Compute Cluster Layer", "Object & Archive Storage"],
    guidanceNote:
      "Once connected, ARGYRON evaluates least-privilege IAM policies, overly permissive wildcards, and role assumption chains with evidence citations.",
  },
  {
    id: "vpc-perimeter",
    title: "Network ACL & Security Group Ingress",
    layer: "Network Perimeter",
    awsKind: "alb",
    riskClassification: "Unassessed · Awaiting Ingestion",
    upstreamCount: "—",
    downstreamCount: "—",
    affectedPaths: ["Core VPC Boundary", "Compute Cluster Layer"],
    guidanceNote:
      "Evaluates open CIDR ingress (0.0.0.0/0), TLS termination boundaries, and indirect reachability toward private database subnets.",
  },
  {
    id: "kms-encryption",
    title: "KMS Key Policy & Storage Encryption",
    layer: "Data Protection",
    awsKind: "kms",
    riskClassification: "Unassessed · Awaiting Ingestion",
    upstreamCount: "—",
    downstreamCount: "—",
    affectedPaths: ["Relational Persistence Tier", "Object & Archive Storage"],
    guidanceNote:
      "Audits customer-managed key rotation, public bucket policies, and encrypted-at-rest compliance before issuing remediation steps.",
  },
];

export const TELEMETRY_PROPAGATION_STAGES: PropagationStageSpec[] = [
  {
    id: "prop-edge",
    title: "Edge Ingress Slot",
    awsKind: "alb",
    tier: "Tier 01 · Perimeter",
    upstream: "External TLS Clients",
    downstream: "Identity Policy Gate",
    telemetrySignal: "Awaiting ALB access logs",
    baselineNote: "Normal request routing plane ready for health correlation.",
    failureImpactNote: "Upstream 5xx saturation surfaces here when downstream worker pools stall.",
  },
  {
    id: "prop-identity",
    title: "Identity Policy Gate",
    awsKind: "iam",
    tier: "Tier 02 · Trust Boundary",
    upstream: "Edge Ingress Slot",
    downstream: "Telemetry Collector Stream",
    telemetrySignal: "Auth API verified locally",
    baselineNote: "Workspace identity sessions active; awaiting AWS IAM/STS evidence links.",
    failureImpactNote: "Misconfigured STS permissions block downstream artifact reads.",
  },
  {
    id: "prop-stream",
    title: "Telemetry Stream",
    awsKind: "otel",
    tier: "Tier 03 · Observability Bus",
    upstream: "Identity Policy Gate",
    downstream: "Compute Cluster Layer",
    telemetrySignal: "No telemetry available.",
    baselineNote: "OpenTelemetry + CloudWatch Ingestion target prepared for Phase 2.",
    failureImpactNote: "Queue backpressure delays anomaly attribution and metric aggregation.",
  },
  {
    id: "prop-compute",
    title: "Compute Cluster",
    awsKind: "eks",
    tier: "Tier 04 · Runtime Execution",
    upstream: "Telemetry Stream",
    downstream: "Relational Data Store",
    telemetrySignal: "No telemetry available.",
    baselineNote: "Tracks pod eviction rate, CPU throttling, and autoscaler lag.",
    failureImpactNote: "Cross-AZ traffic amplification raises FinOps spend and tail latency simultaneously.",
  },
  {
    id: "prop-data",
    title: "Relational Data Store",
    awsKind: "aurora",
    tier: "Tier 05 · Persistence",
    upstream: "Compute Cluster",
    downstream: "Standby Replica",
    telemetrySignal: "No telemetry available.",
    baselineNote: "Monitors lock contention, read replica lag, and storage I/O exhaustion.",
    failureImpactNote: "Origin saturation propagates back up through Compute and Edge Ingress.",
  },
];

export const INVESTIGATOR_PROMPT_TEMPLATES: InvestigatorPromptTemplate[] = [
  {
    id: "inv-cost-topology",
    title: "Correlate Cross-AZ Transfer Spend With Topology",
    domain: "finops",
    prompt: "Trace unexpected Cost & Usage spikes back to VPC NAT gateways and EKS cross-AZ service calls.",
    expectedEvidenceSources: ["AWS CUR", "VPC Flow Logs", "EKS Endpoint Slices"],
  },
  {
    id: "inv-blast-radius",
    title: "Assess IAM Exposure Blast Radius",
    domain: "security",
    prompt: "Map downstream compute and S3 resources reachable from high-privilege IAM instance roles.",
    expectedEvidenceSources: ["AWS IAM Policies", "S3 Bucket ACLs", "VPC Security Groups"],
  },
  {
    id: "inv-latency-origin",
    title: "Isolate Upstream Root Cause of P99 Latency Shift",
    domain: "reliability",
    prompt: "Separate primary database lock contention from secondary retry storms across upstream services.",
    expectedEvidenceSources: ["CloudWatch Metrics", "OpenTelemetry Spans", "Structured Logs"],
  },
];

export function buildDashboardTimelineEvents(
  me?: MeResponse | null
): DashboardTimelineEvent[] {
  const events: DashboardTimelineEvent[] = [];

  if (me) {
    events.push({
      id: "auth-session-active",
      timestamp: new Date(me.session.last_seen_at).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      category: "session",
      title: `Authenticated workspace session validated for @${me.user.username}`,
      detail: `Email (${me.user.email_verified ? "verified" : "pending"}) and mobile OTP (${me.user.mobile_verified ? "verified" : "pending"}) checks passed.`,
      verified: true,
    });
  }

  events.push({
    id: "aws-connection-awaiting",
    timestamp: "Pending",
    category: "investigator",
    title: "AWS telemetry ingestion not yet connected",
    detail:
      "Connect AWS account to begin ingesting Cost & Usage, Security Hub/IAM findings, and CloudWatch events.",
    verified: false,
  });

  return events;
}
