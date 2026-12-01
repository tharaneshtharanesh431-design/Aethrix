"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Clock, ShieldCheck } from "lucide-react";
import { AuthCard } from "@/components/argyron/auth/auth-shell";
import { ProviderLogo } from "@/components/argyron/auth/provider-logos";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function SessionExpiredPage() {
  return (
    <AuthCard
      eyebrow="Session Hygiene"
      title="Session Expired"
      description="For continuous security of your infrastructure telemetry, idle sessions automatically close after policy TTL."
      footer={
        <Link
          href="/?intro=0"
          className="text-[#9ec5ff] transition hover:text-white"
        >
          Return to ARGYRON Public Overview →
        </Link>
      }
    >
      <div className="rounded-xl border border-[#84b3ff]/22 bg-[#07112b]/88 p-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#84b3ff]/30 bg-[#0b1b42] text-[#93c5fd]">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <div className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#8db2ee]">
              SESSION_TTL_ELAPSED
            </div>
            <h2 className="mt-1 font-display text-sm font-semibold text-white">
              Re-authentication Required to Resume Workspace
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#95a6c4]">
              Local draft filter state has been cleared from memory. Sign back
              in to establish a fresh encrypted session boundary.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2.5 rounded-xl border border-[#84b3ff]/14 bg-[#050b1d]/85 px-4 py-3 text-xs text-[#9fb5d9]">
        <ShieldCheck className="h-4 w-4 shrink-0 text-[#8ec0ff]" />
        <span>
          Zero stale credentials are retained in browser session storage.
        </span>
      </div>

      <Link
        href="/login"
        className={cn(
          buttonVariants({ variant: "default", size: "lg" }),
          "h-11 w-full rounded-xl text-sm font-semibold"
        )}
      >
        <span>Sign In Again</span>
        <ArrowRight className="h-4 w-4" />
      </Link>

      <div className="space-y-2 pt-1">
        <div className="text-center font-mono text-[10px] uppercase tracking-[0.14em] text-[#7088b3]">
          Quick Re-Entry via Configured SSO Providers
        </div>
        <div className="grid grid-cols-4 gap-2">
          {(["google", "github", "microsoft", "aws"] as const).map((provider) => (
            <Link
              key={provider}
              href="/login"
              aria-label={`Re-authenticate with ${provider.toUpperCase()}`}
              className="flex h-10 items-center justify-center rounded-xl border border-[#84b3ff]/20 bg-[#060d22] transition hover:border-[#9ec5ff]/45 hover:bg-[#0e1b3f]"
            >
              <ProviderLogo provider={provider} />
            </Link>
          ))}
        </div>
      </div>
    </AuthCard>
  );
}
