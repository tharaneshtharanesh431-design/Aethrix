"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Compass, Cpu, Network, ShieldCheck } from "lucide-react";
import { Reveal, SectionHeading } from "@/components/argyron/motion-primitives";

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Connect Read-Only Telemetry",
    description:
      "Establish least-privilege discovery across accounts, billing exports, security posture feeds, metrics, and service logs.",
    icon: ShieldCheck,
  },
  {
    step: "02",
    title: "Build the Unified Resource Graph",
    description:
      "Normalize cloud resources, accounts, regions, and service dependencies into a living 2D/3D Infrastructure Digital Twin.",
    icon: Network,
  },
  {
    step: "03",
    title: "Correlate Cross-Domain Signals",
    description:
      "Link cost anomalies, posture risks, and latency propagation paths inside one shared operational context.",
    icon: Compass,
  },
  {
    step: "04",
    title: "Review Evidence-Backed AI Guidance",
    description:
      "Use ARGYRON’s AI Investigator to inspect verified facts alongside synthesized explanations—with human approval before any action.",
    icon: Cpu,
  },
];

export function HowItWorksSection() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      id="resources"
      className="relative py-24 sm:py-28 border-t border-[#84b3ff]/10"
    >
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <Reveal>
          <SectionHeading
            align="center"
            eyebrow="How ARGYRON Works"
            title={
              <>
                From fragmented signals to{" "}
                <span className="argyron-gradient-text">
                  evidence-backed decisions
                </span>
              </>
            }
            description="Designed for production cloud accountability: read-only visibility at ingestion, deterministic topology mapping at the core, and clear separation between evidence and AI synthesis."
          />
        </Reveal>

        <div className="relative mt-14">
          {/* Desktop horizontal signal conduit connecting steps 01 -> 04 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-12 right-12 top-11 hidden h-px overflow-hidden bg-gradient-to-r from-transparent via-[#7eaaff]/25 to-transparent lg:block"
          >
            {!shouldReduceMotion ? (
              <motion.div
                animate={{ x: ["-15%", "115%"] }}
                transition={{
                  duration: 4.2,
                  repeat: Infinity,
                  repeatDelay: 1.1,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="h-full w-36 bg-gradient-to-r from-transparent via-[#a9cbff]/90 to-transparent"
              />
            ) : null}
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <Reveal key={item.step} delay={idx * 0.08}>
                  <motion.div
                    whileHover={
                      shouldReduceMotion ? undefined : { y: -4 }
                    }
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="group argyron-glass-panel relative h-full overflow-hidden rounded-2xl p-6"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#a9cbff]/50 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                    />
                    <div className="flex items-center justify-between">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#8cb9ff]/25 bg-[#0b193d] text-[#b4d4ff] transition-colors group-hover:border-[#a9cbff]/50 group-hover:text-white">
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <span className="font-mono text-xs text-[#6f8ec2] transition-colors group-hover:text-[#9ec2ff]">
                        {item.step}
                      </span>
                    </div>

                    <h3 className="mt-5 font-display text-base font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2.5 text-xs leading-relaxed text-[#95a6c4]">
                      {item.description}
                    </p>
                  </motion.div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
