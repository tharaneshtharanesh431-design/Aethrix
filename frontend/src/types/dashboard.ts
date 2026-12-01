import type { AwsServiceKind } from "@/components/argyron/aws-icons";

export type AwsConnectionStatus = "NOT_CONNECTED" | "CONNECTED";

export type IntelligenceDomainId =
  | "finops"
  | "security"
  | "reliability"
  | "digital-twin"
  | "investigator";

export type DashboardTimeframe = "24h" | "7d" | "30d" | "90d";
export type DashboardRegionFilter =
  | "all"
  | "us-east-1"
  | "eu-west-1"
  | "ap-south-1";

export interface DomainMetricLine {
  label: string;
  value: string;
}

export interface DomainSummarySpec {
  id: IntelligenceDomainId;
  code: string;
  title: string;
  href: string;
  statusLabel: string;
  emptyHeadline: string;
  metrics: DomainMetricLine[];
  trendSeries: number[];
}

export interface InfraBlueprintNode {
  id: string;
  label: string;
  category: string;
  awsKind: AwsServiceKind;
  layer: "account" | "region" | "vpc" | "compute" | "storage" | "database";
  region: string;
  cidrOrScope: string;
  status: "awaiting_connection" | "healthy" | "attention";
  dependencies: string[];
  summary: string;
  position: { x: number; y: number };
}

export interface InfraBlueprintEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  relation: "contains" | "routes" | "persists" | "replicates";
}

export interface BlastRadiusEntity {
  id: string;
  title: string;
  layer: string;
  awsKind: AwsServiceKind;
  riskClassification: "Unassessed · Awaiting Ingestion" | "Boundary Control";
  upstreamCount: string;
  downstreamCount: string;
  affectedPaths: string[];
  guidanceNote: string;
}

export interface PropagationStageSpec {
  id: string;
  title: string;
  awsKind: AwsServiceKind;
  tier: string;
  upstream: string;
  downstream: string;
  telemetrySignal: string;
  baselineNote: string;
  failureImpactNote: string;
}

export type EvidenceCategory =
  | "verified_fact"
  | "explanation"
  | "recommendation"
  | "unverified_hypothesis";

export interface InvestigatorPromptTemplate {
  id: string;
  title: string;
  domain: IntelligenceDomainId | "cross-domain";
  prompt: string;
  expectedEvidenceSources: string[];
}

export interface DashboardTimelineEvent {
  id: string;
  timestamp: string;
  category: "session" | "finops" | "security" | "reliability" | "investigator";
  title: string;
  detail: string;
  verified: boolean;
}
