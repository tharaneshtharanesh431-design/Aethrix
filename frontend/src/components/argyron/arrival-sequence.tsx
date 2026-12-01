"use client";

import * as React from "react";
import Image from "next/image";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";

interface ArrivalSequenceProps {
  active: boolean;
  onComplete: () => void;
}

type Scene = 1 | 2 | 3 | 4;

interface CelestialMote {
  id: string;
  left: string;
  top: string;
  size: number;
  delay: number;
  duration: number;
  kind: "star" | "rising";
}

const CELESTIAL_MOTES: CelestialMote[] = [
  { id: "s1", left: "14%", top: "18%", size: 2.2, delay: 0.1, duration: 3.2, kind: "star" },
  { id: "s2", left: "27%", top: "12%", size: 1.8, delay: 0.9, duration: 3.8, kind: "star" },
  { id: "s3", left: "43%", top: "8%", size: 2.6, delay: 0.4, duration: 3.0, kind: "star" },
  { id: "s4", left: "62%", top: "14%", size: 1.8, delay: 1.4, duration: 3.6, kind: "star" },
  { id: "s5", left: "78%", top: "20%", size: 2.2, delay: 0.7, duration: 3.4, kind: "star" },
  { id: "s6", left: "86%", top: "30%", size: 2.8, delay: 1.1, duration: 4.0, kind: "star" },
  { id: "s7", left: "21%", top: "34%", size: 1.6, delay: 1.7, duration: 3.5, kind: "star" },
  { id: "s8", left: "71%", top: "36%", size: 2.0, delay: 0.3, duration: 3.1, kind: "star" },
  { id: "r1", left: "32%", top: "68%", size: 2.5, delay: 0.2, duration: 4.6, kind: "rising" },
  { id: "r2", left: "44%", top: "74%", size: 3.0, delay: 1.1, duration: 5.2, kind: "rising" },
  { id: "r3", left: "51%", top: "64%", size: 2.2, delay: 0.6, duration: 4.4, kind: "rising" },
  { id: "r4", left: "59%", top: "72%", size: 2.8, delay: 1.8, duration: 5.0, kind: "rising" },
  { id: "r5", left: "67%", top: "66%", size: 2.0, delay: 0.9, duration: 4.8, kind: "rising" },
  { id: "r6", left: "39%", top: "80%", size: 2.2, delay: 1.5, duration: 5.4, kind: "rising" },
];

let hasPlayedInSession = false;
const listeners = new Set<() => void>();

function emitStoreChange() {
  listeners.forEach((listener) => listener());
}

function subscribeArrival(callback: () => void) {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function getClientArrivalSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("intro") === "1") return true;
    if (params.get("intro") === "0") return false;
  } catch {
    // ignore URL parsing errors
  }
  return !hasPlayedInSession;
}

function getServerArrivalSnapshot(): boolean {
  return true;
}

export function markArrivalCompleted() {
  hasPlayedInSession = true;
  emitStoreChange();
}

export function useArrivalState() {
  const showArrival = React.useSyncExternalStore(
    subscribeArrival,
    getClientArrivalSnapshot,
    getServerArrivalSnapshot
  );

  const completeArrival = React.useCallback(() => {
    hasPlayedInSession = true;
    emitStoreChange();
  }, []);

  const replayArrival = React.useCallback(() => {
    hasPlayedInSession = false;
    emitStoreChange();
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  return { showArrival, completeArrival, replayArrival };
}

/**
 * Full-screen atmospheric cloudscape arrival sequence using /images/arrival-bg.jpg
 * with crisp pure-white typography, celestial depth motion, and seamless landing handoff.
 * Strictly displays each statement sequentially:
 * Scene 1: "Beyond what is visible"
 * Scene 2: "Beyond what is known"
 * Scene 3: "Beyond monitoring"
 * Scene 4: "Try ARGYRON" + specular light sweep + "Intelligence Beyond The Visible"
 */
export function ArrivalSequence({ active, onComplete }: ArrivalSequenceProps) {
  const shouldReduceMotion = useReducedMotion();
  const [scene, setScene] = React.useState<Scene>(1);

  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, { stiffness: 70, damping: 24, mass: 0.8 });
  const smoothY = useSpring(pointerY, { stiffness: 70, damping: 24, mass: 0.8 });
  const bgParallaxX = useTransform(smoothX, [-0.5, 0.5], [14, -14]);
  const bgParallaxY = useTransform(smoothY, [-0.5, 0.5], [10, -10]);
  const starsParallaxX = useTransform(smoothX, [-0.5, 0.5], [22, -22]);
  const starsParallaxY = useTransform(smoothY, [-0.5, 0.5], [15, -15]);

  React.useEffect(() => {
    if (!active) return;

    const stepMs = shouldReduceMotion ? 2000 : 2100;
    const holdFinalMs = shouldReduceMotion ? 2200 : 2850;

    const timers: number[] = [];
    // Strictly sequential intervals so each statement exits before the next enters
    timers.push(window.setTimeout(() => setScene(1), 0));
    timers.push(window.setTimeout(() => setScene(2), stepMs));
    timers.push(window.setTimeout(() => setScene(3), stepMs * 2));
    timers.push(window.setTimeout(() => setScene(4), stepMs * 3));
    timers.push(
      window.setTimeout(() => onComplete(), stepMs * 3 + holdFinalMs)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [active, shouldReduceMotion, onComplete]);

  const handlePointerMove = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (shouldReduceMotion) return;
      const rect = event.currentTarget.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerX.set((event.clientX - rect.left) / rect.width - 0.5);
      pointerY.set((event.clientY - rect.top) / rect.height - 0.5);
    },
    [shouldReduceMotion, pointerX, pointerY]
  );

  const sceneTransition = {
    duration: shouldReduceMotion ? 0.28 : 0.54,
    ease: [0.22, 1, 0.36, 1] as const,
  };

  return (
    <AnimatePresence>
      {active ? (
        <motion.div
          key="argyron-arrival-overlay"
          onPointerMove={handlePointerMove}
          initial={{ opacity: 1, scale: 1 }}
          exit={
            shouldReduceMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 1.04, filter: "blur(6px)" }
          }
          transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#03081a] px-6 text-white"
          aria-label="ARGYRON Introduction Sequence"
        >
          {/* Living Cloudscape Backdrop (D:\AXIOMA\arrival.jpg -> /images/arrival-bg.jpg) */}
          <motion.div
            aria-hidden="true"
            style={
              shouldReduceMotion
                ? undefined
                : { x: bgParallaxX, y: bgParallaxY }
            }
            className="pointer-events-none absolute -inset-6 overflow-hidden select-none"
          >
            <motion.div
              initial={
                shouldReduceMotion ? false : { scale: 1.11, y: 12, opacity: 0.9 }
              }
              animate={{ scale: 1.02, y: 0, opacity: 1 }}
              transition={{ duration: 9.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative h-full w-full"
            >
              <Image
                src="/images/arrival-bg.jpg"
                alt=""
                fill
                priority
                unoptimized
                sizes="100vw"
                className="object-cover object-center select-none"
              />
            </motion.div>
          </motion.div>

          {/* Editorial Vignette & Central Contrast Veil for Crisp White Fonts */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 76% 62% at 50% 48%, rgba(3, 9, 28, 0.28) 0%, rgba(2, 6, 20, 0.68) 100%)",
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 58% 36% at 50% 50%, rgba(4, 11, 34, 0.44) 0%, rgba(4, 11, 34, 0) 100%)",
            }}
          />

          {/* Breathing Luminous Horizon Aurora */}
          <motion.div
            aria-hidden="true"
            animate={
              shouldReduceMotion
                ? undefined
                : { opacity: [0.35, 0.62, 0.35], scale: [1, 1.06, 1] }
            }
            transition={{ duration: 6.4, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute left-1/2 top-[48%] h-[280px] w-[640px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[86px]"
            style={{
              background:
                "radial-gradient(ellipse at 50% 50%, rgba(120, 186, 255, 0.34) 0%, rgba(37, 99, 235, 0.16) 52%, transparent 80%)",
            }}
          />

          {/* Live Twinkling Starlight & Ascending Telemetry Motes */}
          {!shouldReduceMotion ? (
            <motion.div
              aria-hidden="true"
              style={{ x: starsParallaxX, y: starsParallaxY }}
              className="pointer-events-none absolute inset-0 overflow-hidden select-none"
            >
              {CELESTIAL_MOTES.map((mote) =>
                mote.kind === "star" ? (
                  <motion.span
                    key={mote.id}
                    animate={{
                      opacity: [0.22, 0.92, 0.22],
                      scale: [0.85, 1.35, 0.85],
                    }}
                    transition={{
                      duration: mote.duration,
                      delay: mote.delay,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="absolute rounded-full bg-white"
                    style={{
                      left: mote.left,
                      top: mote.top,
                      width: mote.size,
                      height: mote.size,
                      boxShadow: "0 0 10px rgba(219, 234, 254, 0.9)",
                    }}
                  />
                ) : (
                  <motion.span
                    key={mote.id}
                    animate={{
                      y: [0, -34],
                      opacity: [0, 0.78, 0],
                    }}
                    transition={{
                      duration: mote.duration,
                      delay: mote.delay,
                      repeat: Infinity,
                      ease: "easeOut",
                    }}
                    className="absolute rounded-full bg-[#dbeafe]"
                    style={{
                      left: mote.left,
                      top: mote.top,
                      width: mote.size,
                      height: mote.size,
                      boxShadow: "0 0 12px rgba(147, 197, 253, 0.85)",
                    }}
                  />
                )
              )}
            </motion.div>
          ) : null}

          {/* Subtle Precision Optical Frame Corner Accents */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-5 z-10 hidden sm:block"
          >
            <span className="absolute left-0 top-0 h-5 w-5 border-l border-t border-white/22" />
            <span className="absolute left-0 bottom-0 h-5 w-5 border-l border-b border-white/22" />
            <span className="absolute right-0 bottom-0 h-5 w-5 border-r border-b border-white/22" />
          </div>

          {/* Minimalist Frosted Glass Skip Control */}
          <div className="absolute right-5 top-5 z-20 sm:right-8 sm:top-7">
            <button
              type="button"
              onClick={onComplete}
              className="rounded-full border border-white/28 bg-[#050d28]/55 px-4 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:border-white/60 hover:bg-[#0b1b4a]/78 cursor-pointer"
            >
              Skip
            </button>
          </div>

          {/* Centered Pure-White Sequential Narrative */}
          <div className="relative z-10 flex min-h-[240px] w-full max-w-4xl items-center justify-center text-center">
            <AnimatePresence mode="wait">
              {scene === 1 ? (
                <motion.p
                  key="arrival-scene-1"
                  initial={
                    shouldReduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 20, filter: "blur(6px)" }
                  }
                  animate={
                    shouldReduceMotion
                      ? { opacity: 1 }
                      : { opacity: 1, y: 0, filter: "blur(0px)" }
                  }
                  exit={
                    shouldReduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: -14, filter: "blur(4px)" }
                  }
                  transition={sceneTransition}
                  className="font-display text-[clamp(1.75rem,4.6vw,3.45rem)] font-semibold tracking-[-0.025em] text-white"
                  style={{
                    color: "#FFFFFF",
                    textShadow:
                      "0 2px 30px rgba(147, 197, 253, 0.44), 0 0 60px rgba(37, 99, 235, 0.28)",
                  }}
                >
                  Beyond what is visible
                </motion.p>
              ) : scene === 2 ? (
                <motion.p
                  key="arrival-scene-2"
                  initial={
                    shouldReduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.92, filter: "blur(6px)" }
                  }
                  animate={
                    shouldReduceMotion
                      ? { opacity: 1 }
                      : { opacity: 1, scale: 1, filter: "blur(0px)" }
                  }
                  exit={
                    shouldReduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 1.04, filter: "blur(4px)" }
                  }
                  transition={sceneTransition}
                  className="font-display text-[clamp(1.75rem,4.6vw,3.45rem)] font-semibold tracking-[-0.025em] text-white"
                  style={{
                    color: "#FFFFFF",
                    textShadow:
                      "0 2px 30px rgba(147, 197, 253, 0.44), 0 0 60px rgba(37, 99, 235, 0.28)",
                  }}
                >
                  Beyond what is known
                </motion.p>
              ) : scene === 3 ? (
                <motion.div
                  key="arrival-scene-3"
                  initial={
                    shouldReduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 12 }
                  }
                  animate={{ opacity: 1, y: 0 }}
                  exit={
                    shouldReduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: -10, filter: "blur(4px)" }
                  }
                  transition={sceneTransition}
                  className="flex flex-col items-center"
                >
                  <motion.p
                    initial={
                      shouldReduceMotion ? false : { letterSpacing: "0.09em" }
                    }
                    animate={{ letterSpacing: "-0.025em" }}
                    transition={sceneTransition}
                    className="font-display text-[clamp(1.75rem,4.6vw,3.45rem)] font-semibold text-white"
                    style={{
                      color: "#FFFFFF",
                      textShadow:
                        "0 2px 30px rgba(147, 197, 253, 0.44), 0 0 60px rgba(37, 99, 235, 0.28)",
                    }}
                  >
                    Beyond monitoring
                  </motion.p>
                  {!shouldReduceMotion ? (
                    <motion.span
                      aria-hidden="true"
                      initial={{ scaleX: 0, opacity: 0 }}
                      animate={{ scaleX: 1, opacity: 0.7 }}
                      transition={{
                        duration: 0.75,
                        delay: 0.16,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="mt-4 h-px w-24 origin-center bg-gradient-to-r from-transparent via-white/80 to-transparent"
                    />
                  ) : null}
                </motion.div>
              ) : (
                <motion.div
                  key="arrival-scene-4"
                  initial={
                    shouldReduceMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 16, scale: 0.97 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  className="relative flex flex-col items-center"
                >
                  {/* Soft ambient luminance behind final brand reveal */}
                  {!shouldReduceMotion ? (
                    <motion.div
                      aria-hidden="true"
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: [0.2, 0.65, 0.38], scale: [0.9, 1.08, 1] }}
                      transition={{ duration: 1.5, ease: "easeOut" }}
                      className="pointer-events-none absolute -top-10 h-32 w-80 rounded-full blur-3xl"
                      style={{
                        background:
                          "radial-gradient(circle, rgba(191, 219, 254, 0.42) 0%, rgba(96, 165, 250, 0.14) 55%, transparent 80%)",
                      }}
                    />
                  ) : null}

                  {/* "Try ARGYRON" in radiant pure white with glyph-clipped light sweep */}
                  <div className="relative inline-flex items-baseline gap-3 font-display text-[clamp(2.1rem,5.6vw,4.15rem)] font-semibold tracking-[-0.03em]">
                    <motion.span
                      initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                      className="text-white"
                      style={{
                        color: "#FFFFFF",
                        textShadow: "0 2px 26px rgba(147, 197, 253, 0.38)",
                      }}
                    >
                      Try
                    </motion.span>
                    <motion.span
                      initial={
                        shouldReduceMotion
                          ? false
                          : { opacity: 0, y: 10, letterSpacing: "0.08em" }
                      }
                      animate={{ opacity: 1, y: 0, letterSpacing: "-0.03em" }}
                      transition={{
                        duration: 0.65,
                        delay: shouldReduceMotion ? 0 : 0.08,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="relative inline-block"
                    >
                      <motion.span
                        className="relative z-10 inline-block"
                        initial={
                          shouldReduceMotion
                            ? false
                            : { backgroundPosition: "100% 0%, 0% 0%" }
                        }
                        animate={
                          shouldReduceMotion
                            ? { backgroundPosition: "0% 0%, 0% 0%" }
                            : {
                                backgroundPosition: [
                                  "100% 0%, 0% 0%",
                                  "0% 0%, 0% 0%",
                                ],
                              }
                        }
                        transition={{
                          duration: 1.15,
                          delay: shouldReduceMotion ? 0 : 0.25,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        style={{
                          backgroundImage:
                            "linear-gradient(110deg, transparent 36%, rgba(186, 230, 253, 0.92) 45%, #ffffff 50%, rgba(147, 197, 253, 0.92) 55%, transparent 64%), linear-gradient(135deg, #ffffff 0%, #e8f2ff 55%, #ffffff 100%)",
                          backgroundSize: "300% 100%, 100% 100%",
                          WebkitBackgroundClip: "text",
                          backgroundClip: "text",
                          color: "transparent",
                          filter:
                            "drop-shadow(0 2px 24px rgba(147, 197, 253, 0.42))",
                        }}
                      >
                        ARGYRON
                      </motion.span>
                    </motion.span>
                  </div>

                  {/* Delicate Expanding White Horizon Divider */}
                  {!shouldReduceMotion ? (
                    <motion.span
                      aria-hidden="true"
                      initial={{ scaleX: 0, opacity: 0 }}
                      animate={{ scaleX: 1, opacity: 0.72 }}
                      transition={{
                        duration: 0.72,
                        delay: 0.32,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      className="mt-3.5 h-px w-36 origin-center bg-gradient-to-r from-transparent via-white/80 to-transparent"
                    />
                  ) : null}

                  {/* Pure White Tagline Reveal */}
                  <motion.p
                    initial={
                      shouldReduceMotion
                        ? { opacity: 1 }
                        : { opacity: 0, y: 10, letterSpacing: "0.24em" }
                    }
                    animate={{
                      opacity: 1,
                      y: 0,
                      letterSpacing: "0.16em",
                    }}
                    transition={{
                      duration: 0.58,
                      delay: shouldReduceMotion ? 0 : 0.45,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="mt-3.5 font-display text-xs font-medium uppercase text-white sm:text-sm md:text-base"
                    style={{
                      color: "#FFFFFF",
                      textShadow: "0 1px 22px rgba(147, 197, 253, 0.45)",
                    }}
                  >
                    Intelligence Beyond The Visible
                  </motion.p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
