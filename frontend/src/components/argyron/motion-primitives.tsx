"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

type MotionVariant = "rise" | "slide-left" | "slide-right" | "depth" | "horizon";

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  variant?: MotionVariant;
}

const INITIAL_STATE: Record<
  MotionVariant,
  { opacity: number; x?: number; y?: number; scale?: number }
> = {
  rise: { opacity: 0, y: 18 },
  "slide-left": { opacity: 0, x: -24, y: 6 },
  "slide-right": { opacity: 0, x: 24, y: 6 },
  depth: { opacity: 0, y: 20, scale: 0.965 },
  horizon: { opacity: 0, y: 14, scale: 0.985 },
};

export function Reveal({
  children,
  className,
  delay = 0,
  variant = "rise",
}: RevealProps) {
  const shouldReduceMotion = useReducedMotion();

  if (shouldReduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={INITIAL_STATE[variant]}
      whileInView={{ opacity: 1, x: 0, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{
        duration: 0.62,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface SectionHeadingProps {
  eyebrow: string;
  title: React.ReactNode;
  description: string;
  align?: "center" | "left";
  className?: string;
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-xl",
        className
      )}
    >
      <div
        className={cn(
          "inline-flex items-center gap-2 rounded-full border border-[#7eaaff]/22 bg-[#0b1530]/80 px-3.5 py-1 text-[11px] font-mono uppercase tracking-[0.16em] text-[#a3c6ff]",
          align === "center" && "mx-auto"
        )}
      >
        <span className="relative flex h-2 w-2 items-center justify-center">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#7cb3ff] opacity-55 motion-reduce:hidden" />
          <span className="relative h-1.5 w-1.5 rounded-full bg-[#7cb3ff] shadow-[0_0_8px_rgba(124,179,255,0.9)]" />
        </span>
        {eyebrow}
      </div>
      <h2 className="mt-4 font-display text-3xl font-semibold tracking-[-0.03em] text-white sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
        {title}
      </h2>
      <p className="mt-4 text-[15px] leading-[1.68] text-[#95a6c4] sm:text-base">
        {description}
      </p>
    </div>
  );
}
