"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useReducedMotion } from "framer-motion";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Box, CloudOff, Layers, Network, ShieldCheck } from "lucide-react";
import { AwsServiceIcon, type AwsServiceKind } from "@/components/argyron/aws-icons";
import { DashboardPanel } from "@/components/dashboard/dashboard-primitives";
import { Button } from "@/components/ui/button";
import {
  INFRA_BLUEPRINT_EDGES,
  INFRA_BLUEPRINT_NODES,
} from "@/lib/api/dashboard-data";
import { useTwinTopology } from "@/lib/api/use-platform-data";
import { useDashboardStore } from "@/stores/dashboard-store";
import type { InfraBlueprintNode } from "@/types/dashboard";
import { cn } from "@/lib/utils";

const DigitalTwin3DCanvas = dynamic(
  () =>
    import("@/components/argyron/domains/digital-twin-canvas").then(
      (mod) => mod.DigitalTwinCanvas
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[380px] items-center justify-center rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/90 text-xs text-[#9ec5ff]">
        Initializing 3D Infrastructure Blueprint Foundation...
      </div>
    ),
  }
);

function mapTypeToAwsKind(rt: string): AwsServiceKind {
  if (rt.includes("vpc") || rt.includes("subnet")) return "vpc";
  if (rt.includes("rds")) return "aurora";
  if (rt.includes("s3")) return "s3";
  if (rt.includes("elb")) return "alb";
  if (rt.includes("iam")) return "iam";
  if (rt.includes("lambda")) return "ecs";
  if (rt.includes("security")) return "kms";
  return "eks";
}

function mapLayerToBlueprintLayer(
  layer: string
): InfraBlueprintNode["layer"] {
  if (layer === "global" || layer === "edge") return "account";
  if (layer === "network") return "vpc";
  if (layer === "data") return "database";
  if (layer === "observability") return "storage";
  return "compute";
}

type ArgyronFlowNodeData = {
  spec: InfraBlueprintNode & { liveStatus?: string };
  selected: boolean;
  dimmed: boolean;
  isLive?: boolean;
};

function ArgyronInfraFlowNode({ data }: NodeProps<Node<ArgyronFlowNodeData>>) {
  const { spec, selected, dimmed, isLive } = data;
  const dotColor =
    spec.liveStatus === "CRITICAL"
      ? "bg-[#fb7185]"
      : spec.liveStatus === "WARNING"
        ? "bg-[#fbbf24]"
        : isLive
          ? "bg-[#34d399]"
          : "bg-[#fbbf24]";

  return (
    <div
      className={cn(
        "relative min-w-[200px] rounded-xl border px-3.5 py-2.5 text-left transition-all duration-200 backdrop-blur-md",
        selected
          ? "border-[#00D9FF]/80 bg-[#0b1b3d]/95 shadow-[0_0_24px_rgba(0,217,255,0.28)]"
          : "border-[#84b3ff]/24 bg-[#060f26]/92 shadow-[0_12px_28px_rgba(0,0,0,0.6)] hover:border-[#84b3ff]/50",
        dimmed && "opacity-35"
      )}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border !border-[#030612] !bg-[#7cb3ff]"
      />
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <AwsServiceIcon
            kind={spec.awsKind as AwsServiceKind}
            className="h-8 w-8 rounded-lg"
          />
          <div>
            <div className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#7ea4df]">
              {spec.layer} · {spec.region}
            </div>
            <div className="text-xs font-semibold text-white">
              {spec.label}
            </div>
          </div>
        </div>
        <span
          title={spec.liveStatus || "Awaiting AWS connection"}
          className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", dotColor)}
        />
      </div>

      <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#84b3ff]/14 pt-1.5 font-mono text-[10px] text-[#8fa6cf]">
        <span>{spec.cidrOrScope}</span>
        <span className={isLive ? "text-[#34d399]" : "text-[#fbbf24]"}>
          {isLive ? spec.liveStatus || "ACTIVE" : "Slot"}
        </span>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border !border-[#030612] !bg-[#00D9FF]"
      />
    </div>
  );
}

const NODE_TYPES = {
  argyronInfra: ArgyronInfraFlowNode,
};

export function UnifiedInfraGraph({
  compact = false,
}: {
  compact?: boolean;
}) {
  const shouldReduceMotion = useReducedMotion();
  const regionFilter = useDashboardStore((s) => s.regionFilter);
  const setAwsConnectModalOpen = useDashboardStore(
    (s) => s.setAwsConnectModalOpen
  );

  const twinQuery = useTwinTopology();
  const hasReal = Boolean(
    twinQuery.data?.data_available && twinQuery.data.nodes.length > 0
  );

  const { graphSpecs, graphEdges } = React.useMemo(() => {
    if (hasReal && twinQuery.data) {
      const specs: Array<InfraBlueprintNode & { liveStatus?: string }> =
        twinQuery.data.nodes.map((n) => ({
          id: n.node_key,
          label: n.label,
          category: n.resource_type,
          layer: mapLayerToBlueprintLayer(n.layer),
          region: n.region,
          cidrOrScope: n.aws_account_id,
          awsKind: mapTypeToAwsKind(n.resource_type),
          position: { x: n.position_x, y: n.position_y },
          status:
            n.status === "CRITICAL" || n.status === "WARNING"
              ? "attention"
              : "healthy",
          dependencies: [],
          summary: `Discovered ${n.resource_type} in ${n.region} (status: ${n.status}).`,
          liveStatus: n.status,
        }));
      const edges = twinQuery.data.edges.map((e) => ({
        id: e.id,
        source: e.source_node_key,
        target: e.target_node_key,
        label: e.relation,
      }));
      return { graphSpecs: specs, graphEdges: edges };
    }
    return {
      graphSpecs: INFRA_BLUEPRINT_NODES,
      graphEdges: INFRA_BLUEPRINT_EDGES,
    };
  }, [hasReal, twinQuery.data]);

  const [viewMode, setViewMode] = React.useState<"2d" | "3d">("2d");
  const [selectedNodeId, setSelectedNodeId] = React.useState<string>("");
  const [expandedDetails, setExpandedDetails] = React.useState(true);

  const selectedSpec =
    graphSpecs.find((n) => n.id === selectedNodeId) ?? graphSpecs[0];

  const flowNodes: Node<ArgyronFlowNodeData>[] = React.useMemo(() => {
    return graphSpecs.map((spec) => {
      const matchesRegion =
        regionFilter === "all" ||
        spec.region === "Global" ||
        spec.region === "global" ||
        spec.region.includes(regionFilter);
      return {
        id: spec.id,
        type: "argyronInfra",
        position: spec.position,
        data: {
          spec,
          selected: spec.id === selectedSpec.id,
          dimmed: !matchesRegion,
          isLive: hasReal,
        },
      };
    });
  }, [graphSpecs, hasReal, regionFilter, selectedSpec.id]);

  const flowEdges: Edge[] = React.useMemo(() => {
    return graphEdges.map((edge) => {
      const touchesSelected =
        edge.source === selectedSpec.id || edge.target === selectedSpec.id;
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: "smoothstep",
        animated: true,
        label: edge.label,
        labelStyle: {
          fill: touchesSelected ? "#e2ecff" : "#7e98c4",
          fontSize: 10,
          fontFamily: "var(--font-mono)",
        },
        labelBgStyle: {
          fill: "#050b1d",
          fillOpacity: 0.9,
        },
        style: {
          stroke: touchesSelected ? "#00D9FF" : "rgba(124, 179, 255, 0.45)",
          strokeWidth: touchesSelected ? 2 : 1.35,
          strokeDasharray: "5 4",
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: touchesSelected ? "#00D9FF" : "#5e97ff",
          width: 14,
          height: 14,
        },
      };
    });
  }, [graphEdges, selectedSpec.id]);

  const inboundNeighbors = React.useMemo(
    () =>
      graphEdges
        .filter((e) => e.target === selectedSpec.id)
        .map(
          (e) =>
            graphSpecs.find((n) => n.id === e.source)?.label ?? e.source
        ),
    [graphEdges, graphSpecs, selectedSpec.id]
  );

  const outboundNeighbors = React.useMemo(
    () =>
      graphEdges
        .filter((e) => e.source === selectedSpec.id)
        .map(
          (e) =>
            graphSpecs.find((n) => n.id === e.target)?.label ?? e.target
        ),
    [graphEdges, graphSpecs, selectedSpec.id]
  );

  return (
    <DashboardPanel delay={0.12}>
      {/* Header Bar */}
      <div className="flex flex-col justify-between gap-3 border-b border-[#84b3ff]/14 pb-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.15em] text-[#00D9FF]">
              <Network className="h-3.5 w-3.5" />
              <span>Unified Infrastructure Graph</span>
            </span>
            {hasReal ? (
              <span className="rounded-full border border-[#34d399]/30 bg-[#05231b]/70 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#6ee7b7]">
                Live Snapshot v{twinQuery.data?.snapshot?.version ?? 1} ·{" "}
                {graphSpecs.length} Nodes
              </span>
            ) : (
              <span className="rounded-full border border-[#fbbf24]/25 bg-[#1b1407]/70 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#fde68a]">
                Target Blueprint · Awaiting AWS
              </span>
            )}
          </div>
          <h2 className="mt-1.5 font-display text-lg font-semibold text-white">
            Unified Infrastructure Graph
          </h2>
          <p className="mt-0.5 text-xs text-[#93a7cb]">
            Interactive multi-layer topology slot across AWS Organizations,
            regions, VPCs, compute, storage, and database tiers.
          </p>
        </div>

        {/* 2D / 3D Switcher */}
        <div className="flex items-center gap-1.5 rounded-xl border border-[#84b3ff]/18 bg-[#050b1d]/90 p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode("2d")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer",
              viewMode === "2d"
                ? "bg-[#122552] text-white shadow-[0_0_16px_rgba(94,151,255,0.24)]"
                : "text-[#8fa5cb] hover:text-white"
            )}
          >
            <Layers className="h-3.5 w-3.5 text-[#00D9FF]" />
            <span>2D Topology</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("3d")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition cursor-pointer",
              viewMode === "3d"
                ? "bg-[#122552] text-white shadow-[0_0_16px_rgba(94,151,255,0.24)]"
                : "text-[#8fa5cb] hover:text-white"
            )}
          >
            <Box className="h-3.5 w-3.5 text-[#8ec0ff]" />
            <span>3D Twin Foundation</span>
          </button>
        </div>
      </div>

      {/* Interactive Canvas + Side Node Inspector */}
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.65fr_1fr]">
        <div
          className={cn(
            "argyron-flow relative overflow-hidden rounded-xl border border-[#84b3ff]/18 bg-[#040917]",
            compact ? "h-[380px]" : "h-[460px]"
          )}
        >
          {viewMode === "2d" ? (
            <ReactFlow
              nodes={flowNodes}
              edges={flowEdges}
              nodeTypes={NODE_TYPES}
              fitView
              fitViewOptions={{ padding: 0.24 }}
              onNodeClick={(_event, node) => setSelectedNodeId(node.id)}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="rgba(132, 179, 255, 0.14)" gap={24} />
              <Controls showInteractive={false} />
              <MiniMap
                nodeStrokeColor="#5e97ff"
                nodeColor="#0a1634"
                maskColor="rgba(3, 6, 18, 0.72)"
              />
            </ReactFlow>
          ) : (
            <div className="relative h-full w-full">
              <DigitalTwin3DCanvas
                selectedId={
                  selectedSpec.id === "aws-account" ? "org-root" : "vpc-east"
                }
                onSelectNode={() => {}}
                regionFilter="all"
                healthOverlay={hasReal}
                cameraPreset="overview"
                zoomLevel={1}
                reduceMotion={Boolean(shouldReduceMotion)}
              />
              <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-[#fbbf24]/28 bg-[#050b1d]/90 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[#fde68a]">
                {hasReal
                  ? "3D Spatial View · Snapshot Synced"
                  : "3D Architecture Foundation · Awaiting Live AWS Discovery"}
              </div>
            </div>
          )}
        </div>

        {/* Selected Node Contextual Panel */}
        <aside className="flex flex-col justify-between rounded-xl border border-[#84b3ff]/18 bg-[#050b1d]/90 p-4">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <AwsServiceIcon
                  kind={selectedSpec.awsKind}
                  className="h-9 w-9 rounded-lg"
                />
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7ea4df]">
                    {selectedSpec.category}
                  </div>
                  <h3 className="font-display text-sm font-semibold text-white">
                    {selectedSpec.label}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExpandedDetails((v) => !v)}
                className="rounded-lg border border-[#84b3ff]/20 bg-[#081330] px-2 py-1 font-mono text-[10px] text-[#9ec5ff] transition hover:text-white cursor-pointer"
              >
                {expandedDetails ? "Collapse" : "Expand"}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-[#84b3ff]/12 bg-[#071026] px-3 py-2">
                <div className="text-[10px] text-[#7e98c4]">Target Region</div>
                <div className="mt-0.5 font-mono text-xs text-white">
                  {selectedSpec.region}
                </div>
              </div>
              <div className="rounded-lg border border-[#84b3ff]/12 bg-[#071026] px-3 py-2">
                <div className="text-[10px] text-[#7e98c4]">
                  {hasReal ? "Graph Nodes" : "Live Count"}
                </div>
                <div className="mt-0.5 font-mono text-xs text-[#F2F7FA]">
                  {hasReal ? graphSpecs.length : "— (Awaiting AWS)"}
                </div>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#9cb1d4]">
              {selectedSpec.summary}
            </p>

            {expandedDetails ? (
              <div className="space-y-3 border-t border-[#84b3ff]/14 pt-3 text-xs">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                    Upstream Dependencies
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {inboundNeighbors.length > 0 ? (
                      inboundNeighbors.map((label) => (
                        <span
                          key={label}
                          className="rounded-md border border-[#84b3ff]/20 bg-[#081330] px-2 py-0.5 text-[11px] text-[#c5dbff]"
                        >
                          {label}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-[#6d86b2]">
                        Top-level boundary node
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7e98c4]">
                    Downstream Relationships
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {outboundNeighbors.length > 0 ? (
                      outboundNeighbors.map((label) => (
                        <span
                          key={label}
                          className="rounded-md border border-[#00D9FF]/25 bg-[#06182c] px-2 py-0.5 text-[11px] text-[#a5f3fc]"
                        >
                          {label}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-[#6d86b2]">
                        Leaf persistence layer
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-4 space-y-2.5 border-t border-[#84b3ff]/14 pt-3">
            {hasReal ? (
              <div className="flex items-center gap-2 text-[11px] text-[#6ee7b7]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#34d399]" />
                <span>Topology derived from verified AWS discovery.</span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2 text-[11px] text-[#fde68a]">
                  <CloudOff className="h-3.5 w-3.5 text-[#fbbf24]" />
                  <span>
                    Awaiting AWS connection. No live telemetry ingested.
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setAwsConnectModalOpen(true)}
                  className="w-full rounded-xl text-xs"
                >
                  Connect AWS Account
                </Button>
              </>
            )}
          </div>
        </aside>
      </div>
    </DashboardPanel>
  );
}
