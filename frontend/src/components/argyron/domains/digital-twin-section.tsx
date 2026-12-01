"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Box,
  CheckCircle2,
  HeartPulse,
  Network,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AwsServiceIcon } from "@/components/argyron/aws-icons";
import { Reveal, SectionHeading } from "@/components/argyron/motion-primitives";
import {
  TWIN_NODES,
  type CameraPreset,
} from "@/components/argyron/domains/digital-twin-canvas";
import { cn } from "@/lib/utils";

const DynamicDigitalTwinCanvas = dynamic(
  () =>
    import("@/components/argyron/domains/digital-twin-canvas").then(
      (mod) => mod.DigitalTwinCanvas
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center text-xs font-mono text-[#88a4d4]">
        Initializing 3D Infrastructure Twin…
      </div>
    ),
  }
);

const TWIN_CAPABILITIES = [
  {
    title: "AWS Resource Discovery",
    detail: "Continuous mapping of compute, storage, network, and IAM resources.",
  },
  {
    title: "Infrastructure Topology",
    detail: "Live structural graph capturing connectivity and cross-service paths.",
  },
  {
    title: "Resource Relationships",
    detail: "Explicit bindings from ingress edges through clusters and data stores.",
  },
  {
    title: "Account & Region Hierarchy",
    detail: "Navigate cleanly across organizations, regions, VPCs, and subnets.",
  },
  {
    title: "2D & 3D Visualization",
    detail: "Switch seamlessly between spatial 3D exploration and 2D hierarchy views.",
  },
  {
    title: "Infrastructure Health Overlays",
    detail: "Project reliability and security posture directly onto topology nodes.",
  },
];

export function DigitalTwinSection() {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const [viewMode, setViewMode] = React.useState<"3d" | "2d">("3d");
  const [healthOverlay, setHealthOverlay] = React.useState(true);
  const [regionFilter, setRegionFilter] = React.useState<
    "all" | "us-east-1" | "eu-west-1"
  >("all");
  const [cameraPreset, setCameraPreset] = React.useState<CameraPreset>("overview");
  const [zoomLevel, setZoomLevel] = React.useState(1);
  const [selectedId, setSelectedId] = React.useState<string>("eks-prod");

  const selectedNode =
    TWIN_NODES.find((node) => node.id === selectedId) ?? TWIN_NODES[4];

  return (
    <section
      id="digital-twin"
      className="relative overflow-hidden py-24 sm:py-28 border-t border-[#84b3ff]/10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-24 h-[420px] w-[820px] -translate-x-1/2 rounded-full blur-[110px] opacity-55"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(64, 126, 245, 0.22) 0%, rgba(12, 29, 78, 0.08) 55%, transparent 80%)",
        }}
      />

      <div className="relative z-10 mx-auto max-w-[1200px] px-5 sm:px-8">
        <Reveal variant="depth">
          <SectionHeading
            align="center"
            eyebrow="04 · Infrastructure Digital Twin"
            title={
              <>
                See your cloud topology in{" "}
                <span className="argyron-gradient-text">
                  spatial 2D &amp; 3D detail
                </span>
              </>
            }
            description="ARGYRON constructs a living digital twin of your AWS organizations, accounts, regions, VPCs, and dependent services—projecting live health overlays across an explorable spatial hierarchy."
          />
        </Reveal>

        {/* Full-Width Interactive 3D / 2D Showcase Frame */}
        <Reveal variant="depth" delay={0.14}>
          <div className="argyron-glass-panel mt-12 overflow-hidden rounded-2xl">
            {/* Control Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#84b3ff]/12 bg-[#050a19]/92 px-5 py-3.5">
              <div className="flex items-center gap-3">
                <AwsServiceIcon kind="org" />
                <div>
                  <div className="text-xs font-medium text-white">
                    AWS Topology &amp; Health Twin
                  </div>
                  <div className="font-mono text-[10px] text-[#7e95bc]">
                    Illustrative Topology · Move Pointer or Click Any AWS Resource
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Region Filter */}
                <div className="flex items-center rounded-lg border border-[#7eaaff]/18 bg-[#040918] p-0.5">
                  {(
                    [
                      { id: "all", label: "All Regions" },
                      { id: "us-east-1", label: "us-east-1" },
                      { id: "eu-west-1", label: "eu-west-1" },
                    ] as const
                  ).map((region) => (
                    <button
                      key={region.id}
                      type="button"
                      onClick={() => setRegionFilter(region.id)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-[11px] font-mono transition cursor-pointer",
                        regionFilter === region.id
                          ? "bg-[#132550] text-white"
                          : "text-[#8ba2c7] hover:text-white"
                      )}
                    >
                      {region.label}
                    </button>
                  ))}
                </div>

                {/* Health Overlay Toggle */}
                <button
                  type="button"
                  onClick={() => setHealthOverlay((prev) => !prev)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer",
                    healthOverlay
                      ? "border-[#8ec0ff]/45 bg-[#122654] text-white"
                      : "border-[#7eaaff]/18 bg-[#040918] text-[#8ba2c7] hover:text-white"
                  )}
                >
                  <HeartPulse className="h-3.5 w-3.5 text-[#9bc3ff]" />
                  Health Overlay: {healthOverlay ? "On" : "Off"}
                </button>

                {/* 3D / 2D Switcher */}
                <div className="flex items-center rounded-lg border border-[#7eaaff]/18 bg-[#040918] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode("3d")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                      viewMode === "3d"
                        ? "bg-[#132550] text-white"
                        : "text-[#8ba2c7] hover:text-white"
                    )}
                  >
                    <Box className="h-3.5 w-3.5" />
                    3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("2d")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                      viewMode === "2d"
                        ? "bg-[#132550] text-white"
                        : "text-[#8ba2c7] hover:text-white"
                    )}
                  >
                    <Network className="h-3.5 w-3.5" />
                    2D
                  </button>
                </div>
              </div>
            </div>

            {/* Canvas + Node Inspector */}
            <div className="grid lg:grid-cols-12">
              <div className="argyron-grid-subtle relative h-[400px] min-w-0 sm:h-[450px] bg-[#030714]/95 lg:col-span-8">
                {/* 3D Camera Focus & Zoom Toolbar */}
                {viewMode === "3d" ? (
                  <div className="absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2">
                    <div className="flex items-center rounded-lg border border-[#7eaaff]/20 bg-[#050b1d]/85 p-0.5 backdrop-blur-md">
                      {(
                        [
                          { id: "overview", label: "Overview" },
                          { id: "compute", label: "Compute VPC" },
                          { id: "data", label: "Data Tier" },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setCameraPreset(preset.id)}
                          className={cn(
                            "rounded-md px-2.5 py-1 text-[10.5px] font-mono transition cursor-pointer",
                            cameraPreset === preset.id
                              ? "bg-[#14295c] text-white"
                              : "text-[#8ba2c7] hover:text-white"
                          )}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center rounded-lg border border-[#7eaaff]/20 bg-[#050b1d]/85 p-0.5 backdrop-blur-md">
                      <button
                        type="button"
                        onClick={() =>
                          setZoomLevel((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))
                        }
                        aria-label="Zoom in 3D topology"
                        className="rounded-md p-1 text-[#9ec4ff] transition hover:bg-[#14295c] hover:text-white cursor-pointer"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setZoomLevel((z) => Math.max(0.8, Number((z - 0.15).toFixed(2))))
                        }
                        aria-label="Zoom out 3D topology"
                        className="rounded-md p-1 text-[#9ec4ff] transition hover:bg-[#14295c] hover:text-white cursor-pointer"
                      >
                        <ZoomOut className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ) : null}

                <AnimatePresence mode="wait">
                  {viewMode === "3d" ? (
                    <motion.div
                      key="twin-3d"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="h-full w-full"
                    >
                      <DynamicDigitalTwinCanvas
                        selectedId={selectedId}
                        onSelectNode={setSelectedId}
                        healthOverlay={healthOverlay}
                        regionFilter={regionFilter}
                        cameraPreset={cameraPreset}
                        zoomLevel={zoomLevel}
                        reduceMotion={shouldReduceMotion}
                      />
                    </motion.div>
                  ) : (
                    /* 2D Account -> Region -> VPC -> Resource Hierarchy View */
                    <motion.div
                      key="twin-2d"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="flex h-full flex-col justify-between p-5 sm:p-7 overflow-y-auto"
                    >
                      <div className="mx-auto w-full max-w-2xl space-y-4">
                        <button
                          type="button"
                          onClick={() => setSelectedId("org-root")}
                          className={cn(
                            "flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition cursor-pointer",
                            selectedId === "org-root"
                              ? "border-[#9bc5ff]/60 bg-[#10224e]"
                              : "border-[#7eaaff]/20 bg-[#071026] hover:border-[#7eaaff]/40"
                          )}
                        >
                          <div className="flex items-center gap-3">
                            <AwsServiceIcon kind="org" />
                            <div>
                              <div className="text-xs font-mono uppercase tracking-wider text-[#8cb5f5]">
                                Organization Root
                              </div>
                              <div className="mt-0.5 text-sm font-medium text-white">
                                AWS Organization Boundary (2 Active Regions)
                              </div>
                            </div>
                          </div>
                        </button>

                        <div className="grid gap-4 sm:grid-cols-2">
                          {(["us-east-1", "eu-west-1"] as const).map((region) => {
                            const nodesInRegion = TWIN_NODES.filter(
                              (n) => n.layer !== "org" && n.region === region
                            );
                            const isDimmed =
                              regionFilter !== "all" && regionFilter !== region;

                            return (
                              <div
                                key={region}
                                className={cn(
                                  "rounded-xl border border-[#7eaaff]/16 bg-[#050c1f]/90 p-3.5 transition-opacity",
                                  isDimmed && "opacity-40"
                                )}
                              >
                                <div className="mb-2.5 flex items-center justify-between border-b border-white/8 pb-2">
                                  <span className="font-mono text-xs font-semibold text-[#bfd8ff]">
                                    {region}
                                  </span>
                                  <span className="font-mono text-[10px] text-[#7c95be]">
                                    {nodesInRegion.length} resources
                                  </span>
                                </div>
                                <div className="space-y-2">
                                  {nodesInRegion.map((node) => {
                                    const isSelected = selectedId === node.id;
                                    const isAttention =
                                      healthOverlay && node.health === "attention";

                                    return (
                                      <button
                                        key={node.id}
                                        type="button"
                                        onClick={() => setSelectedId(node.id)}
                                        className={cn(
                                          "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition cursor-pointer",
                                          isSelected
                                            ? "border-[#9bc5ff]/60 bg-[#112452]"
                                            : "border-[#7eaaff]/14 bg-[#071129] hover:border-[#7eaaff]/35"
                                        )}
                                      >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <AwsServiceIcon
                                            kind={node.awsKind}
                                            withBadge={false}
                                          />
                                          <div className="min-w-0">
                                            <div className="truncate text-xs font-medium text-white">
                                              {node.label}
                                            </div>
                                            <div className="truncate font-mono text-[10px] text-[#869fc7]">
                                              {node.awsType}
                                            </div>
                                          </div>
                                        </div>
                                        <span
                                          className={cn(
                                            "h-2 w-2 shrink-0 rounded-full",
                                            isAttention
                                              ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                                              : "bg-[#8bc0ff] shadow-[0_0_8px_rgba(139,192,255,0.75)]"
                                          )}
                                        />
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Right Side Topology Node Inspector */}
              <div className="flex min-w-0 flex-col justify-between border-t border-[#84b3ff]/12 bg-[#050b1d]/95 p-5 sm:p-6 lg:col-span-4 lg:border-l lg:border-t-0">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#8db2ee]">
                      Selected AWS Resource
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-medium",
                        healthOverlay && selectedNode.health === "attention"
                          ? "border border-amber-300/30 bg-amber-400/12 text-amber-200"
                          : "border border-[#84b3ff]/25 bg-[#0e1f47] text-[#c7dfff]"
                      )}
                    >
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      {healthOverlay && selectedNode.health === "attention"
                        ? "Health Overlay Alert"
                        : "Nominal State"}
                    </span>
                  </div>

                  <div className="mt-3.5 flex items-center gap-3">
                    <AwsServiceIcon kind={selectedNode.awsKind} className="h-9 w-9" />
                    <div>
                      <h3 className="font-display text-lg font-semibold text-white leading-tight">
                        {selectedNode.label}
                      </h3>
                      <div className="mt-0.5 font-mono text-[11px] text-[#8db3f2]">
                        {selectedNode.awsType}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-[#7eaaff]/14 bg-[#070f24] p-3 font-mono text-[10px]">
                    <div>
                      <span className="text-[#6f8ab8]">ACCOUNT</span>
                      <div className="mt-0.5 text-[#dbeafe] truncate">
                        {selectedNode.account}
                      </div>
                    </div>
                    <div>
                      <span className="text-[#6f8ab8]">CIDR / SCOPE</span>
                      <div className="mt-0.5 text-[#dbeafe] truncate">
                        {selectedNode.vpcCidr}
                      </div>
                    </div>
                    <div>
                      <span className="text-[#6f8ab8]">REGION</span>
                      <div className="mt-0.5 text-[#dbeafe]">
                        {selectedNode.region}
                      </div>
                    </div>
                    <div>
                      <span className="text-[#6f8ab8]">LINKS</span>
                      <div className="mt-0.5 text-[#dbeafe]">
                        {selectedNode.dependencies} relationships
                      </div>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[#95a6c4]">
                    {selectedNode.summary}
                  </p>

                  {/* Quick Node Switch Pills */}
                  <div className="mt-4">
                    <div className="text-[10.5px] font-mono uppercase tracking-wider text-[#7a93bd]">
                      Inspect Topology Nodes
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {TWIN_NODES.map((node) => (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => setSelectedId(node.id)}
                          className={cn(
                            "rounded-md border px-2.5 py-1 text-[11px] transition cursor-pointer",
                            selectedId === node.id
                              ? "border-[#9bc5ff]/55 bg-[#122654] text-white"
                              : "border-[#7eaaff]/15 bg-[#071026] text-[#8fa4c8] hover:text-white"
                          )}
                        >
                          {node.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-5 rounded-xl border border-[#7eaaff]/14 bg-[#070f24] p-3.5 text-[11px] leading-relaxed text-[#95a6c4]">
                  <span className="font-medium text-white">Read-Only Topology Model:</span>{" "}
                  Preserves AWS organization, account, region, and VPC
                  boundaries for cross-domain correlation.
                </div>
              </div>
            </div>
          </div>
        </Reveal>

        {/* 6 Capability Highlights Grid */}
        <Reveal delay={0.2}>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TWIN_CAPABILITIES.map((cap) => (
              <div
                key={cap.title}
                className="rounded-xl border border-[#7eaaff]/12 bg-[#060c1f]/75 p-4 transition-colors hover:border-[#8cb9ff]/30 hover:bg-[#0a1432]/85"
              >
                <div className="text-sm font-medium text-white">{cap.title}</div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#8ca0c2]">
                  {cap.detail}
                </p>
              </div>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
