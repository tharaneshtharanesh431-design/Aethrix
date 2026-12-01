"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  Cpu,
  DollarSign,
  Layers,
  ShieldCheck,
} from "lucide-react";
import { Reveal } from "@/components/argyron/motion-primitives";

const DOMAINS = [
  { id: "finops", num: "01", label: "FinOps", icon: DollarSign },
  { id: "security", num: "02", label: "Cloud Security", icon: ShieldCheck },
  { id: "sre", num: "03", label: "SRE & Reliability", icon: Activity },
  { id: "digital-twin", num: "04", label: "Digital Twin", icon: Layers },
  { id: "ai-ops", num: "05", label: "AI Operations", icon: Cpu },
];

export function DomainNavStrip() {
  const shouldReduceMotion = useReducedMotion();

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div id="intelligence" className="relative pt-8 pb-4">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <Reveal>
          <div className="relative flex flex-col gap-5 overflow-hidden rounded-2xl border border-[#84b3ff]/14 bg-[#050b1d]/80 px-5 py-5 backdrop-blur-md lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#8db2ee]">
                <span className="relative flex h-1.5 w-1.5 items-center justify-center">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#7cb3ff] opacity-60 motion-reduce:hidden" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-[#7cb3ff]" />
                </span>
                Five Intelligence Domains
              </div>
              <p className="mt-1 text-sm text-[#c7d7f2]">
                One interconnected telemetry foundation across cost, security,
                reliability, topology, and AI operations.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {DOMAINS.map((item) => {
                const Icon = item.icon;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileHover={
                      shouldReduceMotion ? undefined : { y: -2, scale: 1.015 }
                    }
                    whileTap={
                      shouldReduceMotion ? undefined : { scale: 0.985 }
                    }
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    onClick={() => scrollTo(item.id)}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#7eaaff]/16 bg-[#08122b] px-3 py-1.5 text-xs font-medium text-[#cdddf7] transition-colors hover:border-[#9ec4ff]/45 hover:bg-[#102048] hover:text-white cursor-pointer"
                  >
                    <Icon className="h-3.5 w-3.5 text-[#8cb9ff]" />
                    <span className="font-mono text-[10px] text-[#7c99c8]">
                      {item.num}
                    </span>
                    <span>{item.label}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
