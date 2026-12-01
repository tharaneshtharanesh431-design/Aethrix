"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, ShieldAlert, ShieldCheck } from "lucide-react";
import { AwsServiceIcon, type AwsServiceKind } from "@/components/argyron/aws-icons";
import { DashboardPanel } from "@/components/dashboard/dashboard-primitives";
import { SECURITY_BLAST_RADIUS_MODEL } from "@/lib/api/dashboard-data";
import {
  useSecurityBlastRadius,
  useSecurityOverview,
} from "@/lib/api/use-platform-data";
import { cn } from "@/lib/utils";

function mapResourceTypeToAwsKind(resourceType: string): AwsServiceKind {
  if (resourceType.includes("iam")) return "iam";
  if (resourceType.includes("s3")) return "s3";
  if (resourceType.includes("rds")) return "aurora";
  if (resourceType.includes("ec2") || resourceType.includes("sg")) return "eks";
  if (resourceType.includes("vpc")) return "vpc";
  return "kms";
}

export function SecurityBlastExplorer() {
  const secOverview = useSecurityOverview();
  const blastQuery = useSecurityBlastRadius();
  const realEntries = React.useMemo(
    () => blastQuery.data ?? [],
    [blastQuery.data]
  );
  const hasReal = Boolean(secOverview.data?.aws_connected && realEntries.length > 0);

  const items = React.useMemo(() => {
    if (hasReal) {
      return realEntries.slice(0, 4).map((e) => ({
        id: e.finding_id,
        title: `${e.resource_id} (${e.severity})`,
        layer: `${e.resource_type} · Blast ${e.blast_radius_score}`,
        awsKind: mapResourceTypeToAwsKind(e.resource_type),
        affectedPaths:
          e.impacted_resources.length > 0
            ? e.impacted_resources
            : [e.resource_id],
        guidanceNote: e.recommended_action,
        badge: `${e.impacted_resources.length} impacted`,
      }));
    }
    return SECURITY_BLAST_RADIUS_MODEL.map((m) => ({
      ...m,
      badge: "Awaiting Evidence",
    }));
  }, [hasReal, realEntries]);

  const [selectedId, setSelectedId] = React.useState<string>("");
  const selected =
    items.find((item) => item.id === selectedId) ?? items[0];

  const ov = secOverview.data;

  return (
    <DashboardPanel delay={0.2}>
      <div className="flex flex-col justify-between gap-3 border-b border-[#84b3ff]/14 pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.15em] text-[#00D9FF]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Cloud Security Posture</span>
          </div>
          <h2 className="mt-1.5 font-display text-lg font-semibold text-white">
            Security Posture &amp; Blast-Radius Explorer
          </h2>
          <p className="mt-0.5 text-xs text-[#93a7cb]">
            Trace potential blast radius across IAM policies, perimeter ingress,
            and KMS boundaries.
          </p>
        </div>

        <Link
          href="/dashboard/security"
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-[#84b3ff]/20 bg-[#081330] px-3 py-1.5 text-xs font-medium text-[#a9cbff] transition hover:border-[#00D9FF]/45 hover:text-white"
        >
          <span>Security Console</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Security Metrics */}
      <div className="mt-4 grid grid-cols-3 gap-2.5">
        {[
          {
            label: "Posture Score",
            value:
              ov?.aws_connected && ov.posture_score != null
                ? `${ov.posture_score}/100`
                : "—",
          },
          {
            label: "Verified Critical",
            value: ov?.aws_connected ? String(ov.critical_count) : "—",
          },
          {
            label: "Exposed Targets",
            value: ov?.aws_connected ? String(ov.open_findings_count) : "—",
          },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl border border-[#84b3ff]/14 bg-[#050b1d]/85 px-3 py-2"
          >
            <div className="text-[10.5px] text-[#7e98c4]">{metric.label}</div>
            <div className="mt-0.5 font-display text-sm font-semibold text-[#F2F7FA]">
              {metric.value}
            </div>
          </div>
        ))}
      </div>

      {/* Interactive Trust Boundary Selector */}
      <div className="mt-4 space-y-2">
        {items.map((entity) => {
          const active = entity.id === selected.id;
          return (
            <button
              key={entity.id}
              type="button"
              onClick={() => setSelectedId(entity.id)}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer",
                active
                  ? "border-[#00D9FF]/55 bg-[#0a1c3f]/90 shadow-[0_0_20px_rgba(0,217,255,0.16)]"
                  : "border-[#84b3ff]/14 bg-[#050b1d]/80 hover:border-[#84b3ff]/32"
              )}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AwsServiceIcon
                  kind={entity.awsKind}
                  className="h-8 w-8 rounded-lg"
                />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">
                    {entity.title}
                  </div>
                  <div className="font-mono text-[10px] text-[#7e98c4]">
                    {entity.layer}
                  </div>
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-[#84b3ff]/18 bg-[#08122b] px-2 py-0.5 font-mono text-[10px] text-[#9eb5db]">
                {entity.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* Contextual Blast Radius Detail Box */}
      <div className="mt-4 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 p-3.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8db2ee]">
            Potential Blast-Radius Paths · {selected.title}
          </span>
          <span className="inline-flex items-center gap-1 text-[10.5px] text-[#fbbf24]">
            <ShieldAlert className="h-3 w-3" />
            <span>
              {ov?.aws_connected
                ? `${ov.open_findings_count} Verified Claims`
                : "0 Verified Claims"}
            </span>
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {selected.affectedPaths.map((target) => (
            <span
              key={target}
              className="rounded-lg border border-[#00D9FF]/25 bg-[#06182c] px-2.5 py-1 text-[11px] text-[#a5f3fc]"
            >
              Target Scope: {target}
            </span>
          ))}
        </div>

        <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#9cb1d4]">
          {selected.guidanceNote}
        </p>

        <div className="mt-3 border-t border-[#84b3ff]/12 pt-2.5 text-right">
          <Link
            href="/dashboard/security?section=remediation"
            className="text-[11px] font-medium text-[#9ec5ff] hover:text-white underline-offset-2 hover:underline"
          >
            Inspect Remediation Guidance Boundary →
          </Link>
        </div>
      </div>
    </DashboardPanel>
  );
}
