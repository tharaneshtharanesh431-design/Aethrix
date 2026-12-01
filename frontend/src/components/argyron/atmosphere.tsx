"use client";

import * as React from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";

const HERO_PARTICLES = [
  { id: "p1", left: "36%", top: "67%", size: 2, delay: 0.2 },
  { id: "p2", left: "43%", top: "73%", size: 2.5, delay: 1.4 },
  { id: "p3", left: "49%", top: "65%", size: 1.5, delay: 0.8 },
  { id: "p4", left: "53%", top: "71%", size: 2, delay: 2.1 },
  { id: "p5", left: "59%", top: "68%", size: 2.5, delay: 0.5 },
  { id: "p6", left: "64%", top: "74%", size: 1.8, delay: 1.9 },
  { id: "p7", left: "40%", top: "77%", size: 1.6, delay: 2.7 },
  { id: "p8", left: "56%", top: "76%", size: 2, delay: 1.1 },
];

const HERO_STARS = [
  { id: "hs1", left: "11%", top: "9%", size: 1.8, duration: 3.6, delay: 0.2 },
  { id: "hs2", left: "22%", top: "17%", size: 2.2, duration: 4.1, delay: 1.0 },
  { id: "hs3", left: "31%", top: "7%", size: 1.5, duration: 3.3, delay: 0.6 },
  { id: "hs4", left: "68%", top: "8%", size: 1.7, duration: 3.9, delay: 0.4 },
  { id: "hs5", left: "77%", top: "16%", size: 2.3, duration: 4.4, delay: 1.3 },
  { id: "hs6", left: "88%", top: "11%", size: 1.6, duration: 3.5, delay: 0.8 },
  { id: "hs7", left: "16%", top: "30%", size: 1.5, duration: 4.0, delay: 1.6 },
  { id: "hs8", left: "84%", top: "28%", size: 1.8, duration: 3.7, delay: 0.3 },
];

export function HeroHorizonAtmosphere({ className }: { className?: string }) {
  const shouldReduceMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const arcY = useTransform(scrollY, [0, 680], [0, 72]);
  const ribsY = useTransform(scrollY, [0, 680], [0, 34]);

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden select-none",
        className
      )}
      aria-hidden="true"
    >
      {/* Upper cosmic navy radial gradient */}
      <div
        className="absolute inset-x-0 top-0 h-[880px]"
        style={{
          background:
            "radial-gradient(ellipse 76% 58% at 50% 15%, rgba(28, 74, 174, 0.38) 0%, rgba(12, 30, 82, 0.25) 42%, rgba(3, 6, 18, 0) 76%)",
        }}
      />

      {/* Twinkling upper sky stars bridging cleanly from arrival cloudscape */}
      {!shouldReduceMotion
        ? HERO_STARS.map((star) => (
            <motion.span
              key={star.id}
              animate={{ opacity: [0.18, 0.82, 0.18], scale: [0.85, 1.25, 0.85] }}
              transition={{
                duration: star.duration,
                delay: star.delay,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="absolute rounded-full bg-[#dbeafe]"
              style={{
                left: star.left,
                top: star.top,
                width: star.size,
                height: star.size,
                boxShadow: "0 0 8px rgba(191, 219, 254, 0.78)",
              }}
            />
          ))
        : null}

      {/* Subtle architectural vertical light bands with gentle scroll parallax */}
      <motion.div
        style={shouldReduceMotion ? undefined : { y: ribsY }}
        className="argyron-vertical-ribs absolute inset-x-0 top-0 h-[680px] opacity-90"
      />

      {/* Central luminous eclipse horizon arc with parallax + apex flare */}
      <motion.div
        style={shouldReduceMotion ? undefined : { y: arcY }}
        className="absolute left-1/2 top-[48px] -translate-x-1/2 sm:top-[46px]"
      >
        <motion.div
          animate={
            shouldReduceMotion
              ? undefined
              : { opacity: [0.65, 0.92, 0.65], scale: [1, 1.025, 1] }
          }
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
          className="absolute left-1/2 top-[12px] h-[190px] w-[520px] -translate-x-1/2 rounded-full blur-[66px]"
          style={{
            background:
              "radial-gradient(ellipse at 50% 62%, rgba(145, 198, 255, 0.56) 0%, rgba(65, 126, 245, 0.28) 48%, transparent 76%)",
          }}
        />

        <svg
          viewBox="0 0 940 480"
          className="relative h-[340px] w-[660px] sm:h-[440px] sm:w-[860px] md:h-[480px] md:w-[940px]"
          fill="none"
        >
          <defs>
            <linearGradient id="argyron-arc-stroke" x1="115" y1="360" x2="825" y2="360" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0" />
              <stop offset="16%" stopColor="#6ea8ff" stopOpacity="0.32" />
              <stop offset="38%" stopColor="#b0d3ff" stopOpacity="0.86" />
              <stop offset="50%" stopColor="#ffffff" stopOpacity="1" />
              <stop offset="62%" stopColor="#b0d3ff" stopOpacity="0.86" />
              <stop offset="84%" stopColor="#6ea8ff" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="argyron-arc-halo" x1="115" y1="360" x2="825" y2="360" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0" />
              <stop offset="22%" stopColor="#5e97ff" stopOpacity="0.2" />
              <stop offset="50%" stopColor="#c4e0ff" stopOpacity="0.72" />
              <stop offset="78%" stopColor="#5e97ff" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="argyron-eclipse-fill" cx="50%" cy="6%" r="76%">
              <stop offset="0%" stopColor="#081430" stopOpacity="0.55" />
              <stop offset="34%" stopColor="#040818" stopOpacity="0.96" />
              <stop offset="100%" stopColor="#030612" stopOpacity="1" />
            </radialGradient>
            <radialGradient id="argyron-apex-flare" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
              <stop offset="28%" stopColor="#cde3ff" stopOpacity="0.62" />
              <stop offset="62%" stopColor="#64a2ff" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
            </radialGradient>
            <filter id="argyron-arc-blur" x="-15%" y="-25%" width="130%" height="150%">
              <feGaussianBlur stdDeviation="8" />
            </filter>
          </defs>

          <path
            d="M 110 345 A 390 390 0 0 1 830 345 L 830 480 L 110 480 Z"
            fill="url(#argyron-eclipse-fill)"
          />

          <ellipse
            cx="470"
            cy="102"
            rx="165"
            ry="44"
            fill="url(#argyron-apex-flare)"
          />

          <path
            d="M 110 345 A 390 390 0 0 1 830 345"
            stroke="url(#argyron-arc-halo)"
            strokeWidth="13"
            strokeLinecap="round"
            filter="url(#argyron-arc-blur)"
          />

          <path
            d="M 110 345 A 390 390 0 0 1 830 345"
            stroke="url(#argyron-arc-stroke)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Traveling orbital light trace along the luminous horizon curve */}
          {!shouldReduceMotion ? (
            <motion.path
              d="M 110 345 A 390 390 0 0 1 830 345"
              stroke="#e0f2fe"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="88 920"
              initial={{ strokeDashoffset: 960, opacity: 0.7 }}
              animate={{ strokeDashoffset: -120, opacity: [0.35, 0.95, 0.35] }}
              transition={{
                duration: 5.6,
                repeat: Infinity,
                repeatDelay: 1.4,
                ease: [0.22, 1, 0.36, 1],
              }}
            />
          ) : null}
        </svg>
      </motion.div>

      {/* Lower ambient blue glow */}
      <div
        className="absolute left-1/2 top-[530px] h-[270px] w-[760px] -translate-x-1/2 rounded-full blur-[84px] opacity-70"
        style={{
          background:
            "radial-gradient(ellipse at 50% 50%, rgba(72, 134, 248, 0.3) 0%, rgba(30, 64, 175, 0.14) 48%, transparent 76%)",
        }}
      />

      {HERO_PARTICLES.map((particle) => (
        <span
          key={particle.id}
          className={cn(
            "absolute rounded-full bg-[#b5d6ff]",
            !shouldReduceMotion && "animate-argyron-float"
          )}
          style={{
            left: particle.left,
            top: particle.top,
            width: particle.size,
            height: particle.size,
            animationDelay: `${particle.delay}s`,
            boxShadow: "0 0 8px rgba(154, 200, 255, 0.75)",
          }}
        />
      ))}
    </div>
  );
}

export function ClosingHorizonArc({ className }: { className?: string }) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 h-[320px] overflow-hidden select-none",
        className
      )}
      aria-hidden="true"
    >
      <motion.div
        animate={
          shouldReduceMotion
            ? undefined
            : { opacity: [0.7, 1, 0.7], scale: [1, 1.04, 1] }
        }
        transition={{ duration: 6.5, repeat: Infinity, ease: "easeInOut" }}
        className="absolute left-1/2 -top-[140px] h-[300px] w-[760px] -translate-x-1/2 rounded-full blur-[90px]"
        style={{
          background:
            "radial-gradient(ellipse at 50% 60%, rgba(76, 136, 250, 0.34) 0%, rgba(20, 48, 120, 0.16) 55%, transparent 78%)",
        }}
      />
      <div className="relative mx-auto h-px max-w-4xl overflow-hidden bg-gradient-to-r from-transparent via-[#9cc4ff]/45 to-transparent">
        {!shouldReduceMotion ? (
          <div className="animate-argyron-sheen h-full w-40 bg-gradient-to-r from-transparent via-white/85 to-transparent" />
        ) : null}
      </div>
    </div>
  );
}
