"use client";

import * as React from "react";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { AccessModals } from "@/components/argyron/access-modals";
import {
  ArrivalSequence,
  useArrivalState,
} from "@/components/argyron/arrival-sequence";
import { DomainNavStrip } from "@/components/argyron/domain-nav-strip";
import { AiOpsSection } from "@/components/argyron/domains/ai-ops-section";
import { DigitalTwinSection } from "@/components/argyron/domains/digital-twin-section";
import { FinOpsSection } from "@/components/argyron/domains/finops-section";
import { SecuritySection } from "@/components/argyron/domains/security-section";
import { SreSection } from "@/components/argyron/domains/sre-section";
import { FinalCtaSection } from "@/components/argyron/final-cta-section";
import { Footer } from "@/components/argyron/footer";
import { HeroSection } from "@/components/argyron/hero-section";
import { HowItWorksSection } from "@/components/argyron/how-it-works-section";
import { Navbar, type ModalType } from "@/components/argyron/navbar";
import { UnifiedOverviewSection } from "@/components/argyron/unified-overview-section";

export default function HomePage() {
  const shouldReduceMotion = useReducedMotion();
  const [activeModal, setActiveModal] = React.useState<ModalType>(null);
  const { showArrival, completeArrival, replayArrival } = useArrivalState();
  const isLandingRevealed = !showArrival;
  const { scrollYProgress } = useScroll();
  const smoothScrollProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  const handleExplorePlatform = () => {
    const target = document.getElementById("intelligence");
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="relative min-h-screen bg-[#030612] text-[#f8fafc]">
      <ArrivalSequence active={showArrival} onComplete={completeArrival} />

      {!shouldReduceMotion && isLandingRevealed ? (
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothScrollProgress }}
          className="pointer-events-none fixed inset-x-0 top-0 z-40 h-[1.5px] origin-left bg-gradient-to-r from-[#38BDF8] via-[#93C5FD] to-[#60A5FA] opacity-85"
        />
      ) : null}

      <motion.div
        initial={
          shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.992 }
        }
        animate={
          isLandingRevealed
            ? { opacity: 1, scale: 1 }
            : shouldReduceMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.992 }
        }
        transition={{
          duration: shouldReduceMotion ? 0.35 : 0.72,
          ease: [0.22, 1, 0.36, 1],
        }}
        aria-hidden={!isLandingRevealed}
        className={isLandingRevealed ? undefined : "pointer-events-none"}
      >
        <Navbar />

        <main className="overflow-x-clip">
          <HeroSection
            revealed={isLandingRevealed}
            onExplorePlatform={handleExplorePlatform}
          />

          <DomainNavStrip />

          <FinOpsSection />
          <SecuritySection />
          <SreSection />
          <DigitalTwinSection />
          <AiOpsSection />

          <UnifiedOverviewSection />
          <HowItWorksSection />

          <FinalCtaSection />
        </main>

        <Footer
          onOpenModal={setActiveModal}
          onReplayIntro={replayArrival}
        />
      </motion.div>

      <AccessModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
      />
    </div>
  );
}
