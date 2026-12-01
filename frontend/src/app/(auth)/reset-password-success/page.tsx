"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { AuthCard } from "@/components/argyron/auth/auth-shell";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function ResetPasswordSuccessContent() {
  const shouldReduceMotion = useReducedMotion();
  const searchParams = useSearchParams();
  const revokedCount = searchParams.get("revoked");

  return (
    <AuthCard
      eyebrow="Credential Rotation Complete"
      title="Password Reset Successful"
      description="Your workspace password has been updated with Argon2id hashing and full session revocation."
      footer={
        <Link
          href="/?intro=0#security"
          className="text-[#9ec5ff] transition hover:text-white"
        >
          Explore ARGYRON Cloud Security Posture →
        </Link>
      }
    >
      <div className="flex flex-col items-center rounded-xl border border-[#34d399]/25 bg-[#051a17]/70 p-6 text-center">
        <motion.div
          initial={shouldReduceMotion ? false : { scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#34d399]/35 bg-[#072b24] text-[#34d399] shadow-[0_0_28px_rgba(52,211,153,0.24)]"
        >
          <CheckCircle2 className="h-7 w-7" />
        </motion.div>

        <h2 className="mt-4 font-display text-base font-semibold text-white">
          Credentials Ready for Workspace Sign-In
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#a8dec8]">
          Your previous sessions have been invalidated immediately upon password
          rotation
          {revokedCount !== null
            ? ` (${revokedCount} active session${revokedCount === "1" ? "" : "s"} revoked).`
            : "."}
        </p>
      </div>

      <div className="space-y-2.5 rounded-xl border border-[#84b3ff]/16 bg-[#050b1d]/85 p-4 text-xs text-[#b7c9e6]">
        <div className="flex items-center gap-2.5">
          <Lock className="h-3.5 w-3.5 shrink-0 text-[#8ec0ff]" />
          <span>Existing session tokens revoked in persistent store</span>
        </div>
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#8ec0ff]" />
          <span>Single-use recovery token marked consumed</span>
        </div>
      </div>

      <Link
        href="/login"
        className={cn(
          buttonVariants({ variant: "default", size: "lg" }),
          "h-11 w-full rounded-xl text-sm font-semibold"
        )}
      >
        <span>Return to Sign In</span>
        <ArrowRight className="h-4 w-4" />
      </Link>
    </AuthCard>
  );
}

export default function ResetPasswordSuccessPage() {
  return (
    <React.Suspense
      fallback={
        <AuthCard
          eyebrow="Credential Rotation Complete"
          title="Password Reset Successful"
          description="Loading confirmation..."
        >
          <div className="h-48 animate-pulse rounded-xl bg-[#07112b]/60" />
        </AuthCard>
      }
    >
      <ResetPasswordSuccessContent />
    </React.Suspense>
  );
}
