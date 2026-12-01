"use client";

import * as React from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { AwsServiceKind } from "@/components/argyron/aws-icons";

export interface TwinNodeSpec {
  id: string;
  label: string;
  awsType: string;
  awsKind: AwsServiceKind;
  account: string;
  vpcCidr: string;
  region: "us-east-1" | "eu-west-1";
  layer: "org" | "network" | "compute" | "data";
  health: "healthy" | "attention";
  position: [number, number, number];
  summary: string;
  dependencies: number;
}

export const TWIN_NODES: TwinNodeSpec[] = [
  {
    id: "org-root",
    label: "AWS Organization Boundary",
    awsType: "AWS Organizations",
    awsKind: "org",
    account: "org-root · Management",
    vpcCidr: "Global Governance",
    region: "us-east-1",
    layer: "org",
    health: "healthy",
    position: [0, 2.25, 0],
    summary: "Discovered multi-account hierarchy uniting prod-core, ai-compute, and dr-standby.",
    dependencies: 2,
  },
  {
    id: "vpc-east",
    label: "us-east-1 Core VPC",
    awsType: "Amazon VPC · 3 AZs",
    awsKind: "vpc",
    account: "prod-core (1014-8821)",
    vpcCidr: "10.20.0.0/16",
    region: "us-east-1",
    layer: "network",
    health: "healthy",
    position: [-1.95, 0.85, 0.35],
    summary: "Primary production network fabric spanning public edge ingress and private compute subnets.",
    dependencies: 4,
  },
  {
    id: "vpc-west",
    label: "eu-west-1 Standby VPC",
    awsType: "Amazon VPC · 2 AZs",
    awsKind: "vpc",
    account: "dr-standby (4402-1190)",
    vpcCidr: "10.40.0.0/16",
    region: "eu-west-1",
    layer: "network",
    health: "healthy",
    position: [1.95, 0.85, -0.35],
    summary: "Regional failover network fabric linked via encrypted inter-region transit peering.",
    dependencies: 3,
  },
  {
    id: "api-edge",
    label: "Ingress Load Balancer",
    awsType: "Application Load Balancer",
    awsKind: "alb",
    account: "prod-core (1014-8821)",
    vpcCidr: "10.20.1.0/24",
    region: "us-east-1",
    layer: "compute",
    health: "healthy",
    position: [-0.4, -0.45, 1.35],
    summary: "TLS 1.3 perimeter ingress balancing live API requests into EKS worker services.",
    dependencies: 2,
  },
  {
    id: "eks-prod",
    label: "EKS Compute Mesh",
    awsType: "Amazon EKS Cluster",
    awsKind: "eks",
    account: "prod-core (1014-8821)",
    vpcCidr: "10.20.16.0/20",
    region: "us-east-1",
    layer: "compute",
    health: "attention",
    position: [-2.25, -0.65, -0.45],
    summary: "Autoscaling Kubernetes node group showing elevated cross-AZ telemetry read load.",
    dependencies: 3,
  },
  {
    id: "eu-compute",
    label: "EU Standby Compute",
    awsType: "Amazon ECS Service",
    awsKind: "ecs",
    account: "dr-standby (4402-1190)",
    vpcCidr: "10.40.16.0/20",
    region: "eu-west-1",
    layer: "compute",
    health: "healthy",
    position: [2.05, -0.58, 0.8],
    summary: "Regional container tasks maintaining failover readiness and periodic health verification.",
    dependencies: 2,
  },
  {
    id: "rds-primary",
    label: "Aurora Ledger Cluster",
    awsType: "Amazon Aurora",
    awsKind: "aurora",
    account: "ai-compute (7710-3304)",
    vpcCidr: "10.20.48.0/22",
    region: "us-east-1",
    layer: "data",
    health: "healthy",
    position: [-0.85, -1.95, -0.45],
    summary: "Multi-AZ encrypted relational + vector store serving primary query workloads.",
    dependencies: 2,
  },
  {
    id: "s3-lake",
    label: "S3 Telemetry Vault",
    awsType: "Amazon S3 · KMS",
    awsKind: "s3",
    account: "dr-standby (4402-1190)",
    vpcCidr: "VPC Endpoint",
    region: "eu-west-1",
    layer: "data",
    health: "healthy",
    position: [1.35, -1.9, -0.65],
    summary: "KMS-encrypted archive bucket replicating snapshots across primary and standby regions.",
    dependencies: 2,
  },
];

export const TWIN_EDGES: Array<[string, string]> = [
  ["org-root", "vpc-east"],
  ["org-root", "vpc-west"],
  ["vpc-east", "vpc-west"],
  ["vpc-east", "eks-prod"],
  ["vpc-east", "api-edge"],
  ["api-edge", "eks-prod"],
  ["vpc-west", "eu-compute"],
  ["eks-prod", "rds-primary"],
  ["eu-compute", "s3-lake"],
  ["rds-primary", "s3-lake"],
];

export type CameraPreset = "overview" | "compute" | "data";

interface DigitalTwinCanvasProps {
  selectedId: string;
  onSelectNode: (id: string) => void;
  healthOverlay: boolean;
  regionFilter: "all" | "us-east-1" | "eu-west-1";
  cameraPreset: CameraPreset;
  zoomLevel: number;
  reduceMotion: boolean;
}

function TelemetryStarfield({ reduceMotion }: { reduceMotion: boolean }) {
  const pointsRef = React.useRef<THREE.Points>(null);

  const geometry = React.useMemo(() => {
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Deterministic spatial distribution without Math.random during render
      const angle = (i * 137.5 * Math.PI) / 180;
      const radius = 2.6 + ((i * 7) % 19) * 0.16;
      const y = (((i * 13) % 27) - 13) * 0.22;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);

  React.useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useFrame((_state, delta) => {
    if (!reduceMotion && pointsRef.current) {
      pointsRef.current.rotation.y += delta * 0.035;
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        color="#9ec5ff"
        size={0.035}
        transparent
        opacity={0.45}
        sizeAttenuation
      />
    </points>
  );
}

function ResourceArchitectureNode({
  node,
  isSelected,
  dimmed,
  healthOverlay,
  onSelect,
  reduceMotion,
}: {
  node: TwinNodeSpec;
  isSelected: boolean;
  dimmed: boolean;
  healthOverlay: boolean;
  onSelect: () => void;
  reduceMotion: boolean;
}) {
  const coreRef = React.useRef<THREE.Group>(null);
  const ringRef = React.useRef<THREE.Mesh>(null);

  useFrame((state, delta) => {
    if (reduceMotion) return;
    if (coreRef.current) {
      coreRef.current.rotation.y += delta * 0.28;
    }
    if (ringRef.current) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 2.2) * 0.06;
      ringRef.current.scale.setScalar(pulse);
    }
  });

  const baseColor =
    healthOverlay && node.health === "attention"
      ? "#eab308"
      : node.layer === "org"
      ? "#eff6ff"
      : node.layer === "network"
      ? "#a78bfa"
      : isSelected
      ? "#bfdbfe"
      : "#60a5fa";

  const opacity = dimmed ? 0.25 : 0.94;

  const renderShape = () => {
    if (node.layer === "org") {
      return (
        <group>
          <mesh>
            <cylinderGeometry args={[0.38, 0.44, 0.14, 6]} />
            <meshStandardMaterial
              color={baseColor}
              emissive={baseColor}
              emissiveIntensity={isSelected ? 0.75 : 0.4}
              metalness={0.55}
              roughness={0.25}
              transparent
              opacity={opacity}
            />
          </mesh>
          <mesh position={[0, 0.12, 0]}>
            <octahedronGeometry args={[0.16, 0]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#93c5fd"
              emissiveIntensity={0.7}
              transparent
              opacity={opacity}
            />
          </mesh>
        </group>
      );
    }

    if (node.layer === "network") {
      return (
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.3, 0.045, 10, 28]} />
            <meshStandardMaterial
              color={baseColor}
              emissive={baseColor}
              emissiveIntensity={isSelected ? 0.85 : 0.48}
              metalness={0.5}
              roughness={0.25}
              transparent
              opacity={opacity}
            />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.15, 0.15, 0.12, 8]} />
            <meshStandardMaterial
              color="#dbeafe"
              emissive="#60a5fa"
              emissiveIntensity={0.45}
              transparent
              opacity={opacity}
            />
          </mesh>
        </group>
      );
    }

    if (node.layer === "data") {
      // Stacked database cylinder discs representing Aurora / S3 storage tiers
      return (
        <group>
          {[-0.12, 0, 0.12].map((yOffset) => (
            <mesh key={yOffset} position={[0, yOffset, 0]}>
              <cylinderGeometry args={[0.24, 0.24, 0.08, 24]} />
              <meshStandardMaterial
                color={baseColor}
                emissive={baseColor}
                emissiveIntensity={isSelected ? 0.85 : 0.45}
                metalness={0.5}
                roughness={0.3}
                transparent
                opacity={opacity}
              />
            </mesh>
          ))}
        </group>
      );
    }

    // Compute layer: precision tri-pod hexagonal cluster module
    return (
      <group>
        <mesh>
          <cylinderGeometry args={[0.25, 0.25, 0.16, 6]} />
          <meshStandardMaterial
            color={baseColor}
            emissive={baseColor}
            emissiveIntensity={isSelected ? 0.9 : 0.5}
            metalness={0.5}
            roughness={0.25}
            transparent
            opacity={opacity}
          />
        </mesh>
        {[0, 1, 2].map((i) => {
          const angle = (i * Math.PI * 2) / 3;
          return (
            <mesh
              key={i}
              position={[Math.cos(angle) * 0.2, 0.14, Math.sin(angle) * 0.2]}
            >
              <cylinderGeometry args={[0.055, 0.055, 0.12, 6]} />
              <meshStandardMaterial
                color="#e0f2fe"
                emissive={baseColor}
                emissiveIntensity={0.65}
                transparent
                opacity={opacity}
              />
            </mesh>
          );
        })}
      </group>
    );
  };

  return (
    <group position={node.position}>
      <group
        ref={coreRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
        }}
      >
        {renderShape()}
      </group>

      {/* Architectural boundary halo ring */}
      {(healthOverlay || isSelected) && !dimmed ? (
        <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.18, 0]}>
          <ringGeometry args={[0.38, 0.42, 36]} />
          <meshBasicMaterial
            color={
              healthOverlay && node.health === "attention"
                ? "#eab308"
                : "#93c5fd"
            }
            side={THREE.DoubleSide}
            transparent
            opacity={isSelected ? 0.9 : 0.46}
          />
        </mesh>
      ) : null}
    </group>
  );
}

function ConnectionConduit({
  start,
  end,
  highlighted,
  warning,
  speed,
  reduceMotion,
}: {
  start: [number, number, number];
  end: [number, number, number];
  highlighted: boolean;
  warning: boolean;
  speed: number;
  reduceMotion: boolean;
}) {
  const pulseRef = React.useRef<THREE.Mesh>(null);

  const { curve, tubeGeo } = React.useMemo(() => {
    const startVec = new THREE.Vector3(...start);
    const endVec = new THREE.Vector3(...end);
    const mid = startVec.clone().add(endVec).multiplyScalar(0.5);
    mid.y += 0.24;
    const bezier = new THREE.QuadraticBezierCurve3(startVec, mid, endVec);
    const geo = new THREE.TubeGeometry(
      bezier,
      32,
      highlighted ? 0.017 : 0.01,
      6,
      false
    );
    return { curve: bezier, tubeGeo: geo };
  }, [start, end, highlighted]);

  React.useEffect(() => {
    return () => {
      tubeGeo.dispose();
    };
  }, [tubeGeo]);

  useFrame((state) => {
    if (reduceMotion || !pulseRef.current || !highlighted) return;
    const t = (state.clock.elapsedTime * speed) % 1;
    const pt = curve.getPoint(t);
    pulseRef.current.position.copy(pt);
  });

  const color = warning ? "#eab308" : highlighted ? "#9ec6ff" : "#4b7dd4";

  return (
    <group>
      <mesh geometry={tubeGeo}>
        <meshBasicMaterial
          color={color}
          transparent
          opacity={highlighted ? 0.58 : 0.18}
        />
      </mesh>
      {highlighted && !reduceMotion ? (
        <mesh ref={pulseRef}>
          <sphereGeometry args={[0.042, 10, 10]} />
          <meshBasicMaterial color={warning ? "#fde68a" : "#ffffff"} />
        </mesh>
      ) : null}
    </group>
  );
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { targetPos: [number, number, number]; lookAtY: number }
> = {
  overview: { targetPos: [0, 0.35, 6.4], lookAtY: 0 },
  compute: { targetPos: [-0.8, 0.1, 4.4], lookAtY: -0.4 },
  data: { targetPos: [0.3, -1.1, 4.5], lookAtY: -1.65 },
};

function TwinSceneGroup({
  selectedId,
  onSelectNode,
  healthOverlay,
  regionFilter,
  cameraPreset,
  zoomLevel,
  reduceMotion,
  pointerOffset,
}: DigitalTwinCanvasProps & {
  pointerOffset: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const groupRef = React.useRef<THREE.Group>(null);
  const lookTargetRef = React.useRef(new THREE.Vector3(0, 0, 0));

  useFrame((state, delta) => {
    if (groupRef.current && !reduceMotion) {
      const targetY =
        Math.sin(state.clock.elapsedTime * 0.2) * 0.18 +
        pointerOffset.current.x * 0.58;
      const targetX = pointerOffset.current.y * 0.22;
      groupRef.current.rotation.y = THREE.MathUtils.lerp(
        groupRef.current.rotation.y,
        targetY,
        Math.min(1, delta * 3.2)
      );
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        targetX,
        Math.min(1, delta * 3.2)
      );
    }

    // Smooth camera preset + zoom interpolation
    const preset = CAMERA_PRESETS[cameraPreset];
    const desiredCamPos = new THREE.Vector3(
      preset.targetPos[0],
      preset.targetPos[1],
      preset.targetPos[2] / zoomLevel
    );
    state.camera.position.lerp(desiredCamPos, Math.min(1, delta * 3.5));
    lookTargetRef.current.y = THREE.MathUtils.lerp(
      lookTargetRef.current.y,
      preset.lookAtY,
      Math.min(1, delta * 3.5)
    );
    state.camera.lookAt(lookTargetRef.current);
  });

  const nodeMap = React.useMemo(() => {
    const map = new Map<string, TwinNodeSpec>();
    TWIN_NODES.forEach((n) => map.set(n.id, n));
    return map;
  }, []);

  return (
    <group ref={groupRef}>
      <TelemetryStarfield reduceMotion={reduceMotion} />

      {/* Architectural VPC & Tier Strata Planes */}
      <mesh position={[0, 0.85, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.65, 2.68, 72]} />
        <meshBasicMaterial
          color="#8b5cf6"
          transparent
          opacity={0.22}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, -0.62, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.05, 3.08, 72]} />
        <meshBasicMaterial
          color="#60a5fa"
          transparent
          opacity={0.18}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, -1.92, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.18, 2.21, 64]} />
        <meshBasicMaterial
          color="#3b82f6"
          transparent
          opacity={0.16}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Network & Dependency Conduits */}
      {TWIN_EDGES.map(([aId, bId], idx) => {
        const a = nodeMap.get(aId)!;
        const b = nodeMap.get(bId)!;
        const isHighlighted =
          selectedId === aId ||
          selectedId === bId ||
          (regionFilter !== "all" &&
            a.region === regionFilter &&
            b.region === regionFilter);
        const warning =
          healthOverlay && (a.health === "attention" || b.health === "attention");

        return (
          <ConnectionConduit
            key={`${aId}-${bId}`}
            start={a.position}
            end={b.position}
            highlighted={isHighlighted}
            warning={warning}
            speed={0.28 + (idx % 3) * 0.08}
            reduceMotion={reduceMotion}
          />
        );
      })}

      {/* Architectural Infrastructure Resource Nodes */}
      {TWIN_NODES.map((node) => {
        const dimmed =
          regionFilter !== "all" &&
          node.layer !== "org" &&
          node.region !== regionFilter;

        return (
          <ResourceArchitectureNode
            key={node.id}
            node={node}
            isSelected={selectedId === node.id}
            dimmed={dimmed}
            healthOverlay={healthOverlay}
            onSelect={() => onSelectNode(node.id)}
            reduceMotion={reduceMotion}
          />
        );
      })}
    </group>
  );
}

class WebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function DigitalTwinCanvas(props: DigitalTwinCanvasProps) {
  const pointerOffset = React.useRef({ x: 0, y: 0 });
  const [webglSupported] = React.useState<boolean>(() => {
    if (typeof document === "undefined") return true;
    try {
      const canvas = document.createElement("canvas");
      return Boolean(
        canvas.getContext("webgl2") || canvas.getContext("webgl")
      );
    } catch {
      return false;
    }
  });

  const fallbackView = (
    <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
      <div className="rounded-xl border border-[#7eaaff]/20 bg-[#07112a] p-5 max-w-md">
        <p className="font-display text-sm font-semibold text-white">
          3D Topology Renderer Standby
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-[#95a6c4]">
          Switch to the 2D Hierarchy mode above to inspect the full AWS
          Organization, region, VPC, and resource relationships.
        </p>
      </div>
    </div>
  );

  if (!webglSupported) {
    return fallbackView;
  }

  return (
    <WebGLErrorBoundary fallback={fallbackView}>
      <div
        className="h-full w-full"
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
          pointerOffset.current = { x: nx, y: ny };
        }}
        onPointerLeave={() => {
          pointerOffset.current = { x: 0, y: 0 };
        }}
      >
        <Canvas
          camera={{ position: [0, 0.35, 6.4], fov: 44 }}
          dpr={[1, 1.75]}
          gl={{ antialias: true, alpha: true }}
        >
          <ambientLight intensity={0.78} />
          <pointLight position={[4, 5, 5]} intensity={1.85} color="#cce2ff" />
          <pointLight position={[-4, -3, 3]} intensity={1.15} color="#4b83f2" />
          <TwinSceneGroup {...props} pointerOffset={pointerOffset} />
        </Canvas>
      </div>
    </WebGLErrorBoundary>
  );
}
