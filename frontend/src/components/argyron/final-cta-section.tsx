"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ClosingHorizonArc } from "@/components/argyron/atmosphere";
import { ArgyronLogoIcon } from "@/components/argyron/brand-mark";
import { Reveal } from "@/components/argyron/motion-primitives";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function FinalCtaSection() {
  return (
    <section
      id="get-started"
      className="relative overflow-hidden py-24 sm:py-32 border-t border-[#84b3ff]/12"
    >
      <ClosingHorizonArc />

      <div className="relative z-10 mx-auto max-w-[900px] px-5 text-center sm:px-8">
        <Reveal variant="horizon">
          <Badge variant="glass" className="px-4 py-1.5 text-xs">
            <ArgyronLogoIcon className="h-3.5 w-3.5" />
            <span>ARGYRON · Intelligence Beyond The Visible</span>
          </Badge>

          <h2 className="mt-7 font-display text-3xl font-semibold tracking-[-0.03em] text-white sm:text-5xl sm:leading-[1.08]">
            Bring every cloud telemetry domain into{" "}
            <span className="argyron-gradient-text">one unified lens</span>
          </h2>

          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-[#95a6c4] sm:text-base">
            Explore how ARGYRON connects FinOps, Cloud Security, SRE &amp;
            Reliability, Infrastructure Digital Twin, and AI Operations—with
            evidence-first rigor and human-reviewed guidance.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              href="/signup"
              className={cn(
                buttonVariants({ size: "lg", variant: "default" }),
                "h-11 rounded-[10px] px-7 text-[14px]"
              )}
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className={cn(
                buttonVariants({ size: "lg", variant: "secondary" }),
                "h-11 rounded-[10px] px-6 text-[14px]"
              )}
            >
              Sign In
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
