"use client";

import * as React from "react";
import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function LoadingSkeletonGrid({
  count = 4,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      aria-label="Loading workspace data"
      className={cn("grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4", className)}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="argyron-glass-panel rounded-2xl p-4 space-y-2.5"
        >
          <div className="h-3 w-24 animate-pulse rounded bg-[#10224a]" />
          <div className="h-7 w-20 animate-pulse rounded bg-[#152d5e]" />
          <div className="h-3 w-36 animate-pulse rounded bg-[#0d1c3d]" />
        </div>
      ))}
    </div>
  );
}

export function ErrorStatePanel({
  title = "Unable to load workspace telemetry",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-[#fb7185]/30 bg-[#260912]/70 p-5 text-xs text-[#fecdd3]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#fb7185]" />
          <div>
            <div className="font-semibold text-white">{title}</div>
            <p className="mt-1 leading-relaxed text-[#fda4af]">{message}</p>
          </div>
        </div>
        {onRetry ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={onRetry}
            className="rounded-xl text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function EmptyStatePanel({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[#84b3ff]/22 bg-[#050b1d]/80 px-6 py-8 text-center text-xs">
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-[#84b3ff]/25 bg-[#081330] text-[#8ec0ff]">
        <Inbox className="h-4 w-4" />
      </div>
      <div className="mt-3 font-display text-sm font-semibold text-white">
        {title}
      </div>
      <p className="mx-auto mt-1 max-w-md leading-relaxed text-[#95a6c4]">
        {message}
      </p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
