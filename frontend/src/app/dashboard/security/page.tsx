"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { SecurityView } from "@/features/security/security-view";

function SecurityPageContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("section") || undefined;
  return <SecurityView initialTab={initialTab} />;
}

export default function SecurityDashboardPage() {
  return (
    <React.Suspense
      fallback={
        <div className="h-64 animate-pulse rounded-2xl border border-[#84b3ff]/16 bg-[#071026]/60" />
      }
    >
      <SecurityPageContent />
    </React.Suspense>
  );
}
