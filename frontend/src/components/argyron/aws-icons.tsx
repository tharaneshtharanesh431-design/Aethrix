import * as React from "react";
import { cn } from "@/lib/utils";

export type AwsServiceKind =
  | "org"
  | "vpc"
  | "eks"
  | "ecs"
  | "alb"
  | "aurora"
  | "s3"
  | "iam"
  | "kms"
  | "cost"
  | "cloudwatch"
  | "otel";

const SERVICE_META: Record<
  AwsServiceKind,
  { accent: string; bg: string; label: string }
> = {
  org: { accent: "#2DD4BF", bg: "rgba(45, 212, 191, 0.12)", label: "AWS Organizations" },
  vpc: { accent: "#A78BFA", bg: "rgba(167, 139, 250, 0.12)", label: "Amazon VPC" },
  eks: { accent: "#FB923C", bg: "rgba(251, 146, 60, 0.12)", label: "Amazon EKS" },
  ecs: { accent: "#FB923C", bg: "rgba(251, 146, 60, 0.12)", label: "Amazon ECS" },
  alb: { accent: "#A78BFA", bg: "rgba(167, 139, 250, 0.12)", label: "Application Load Balancer" },
  aurora: { accent: "#60A5FA", bg: "rgba(96, 165, 250, 0.14)", label: "Amazon Aurora" },
  s3: { accent: "#4ADE80", bg: "rgba(74, 222, 128, 0.12)", label: "Amazon S3" },
  iam: { accent: "#F87171", bg: "rgba(248, 113, 113, 0.12)", label: "AWS IAM" },
  kms: { accent: "#F87171", bg: "rgba(248, 113, 113, 0.12)", label: "AWS KMS" },
  cost: { accent: "#38BDF8", bg: "rgba(56, 189, 248, 0.12)", label: "AWS Cost & Usage" },
  cloudwatch: { accent: "#F472B6", bg: "rgba(244, 114, 182, 0.12)", label: "Amazon CloudWatch" },
  otel: { accent: "#93C5FD", bg: "rgba(147, 197, 253, 0.14)", label: "OpenTelemetry" },
};

/**
 * Consistent official-style AWS & Telemetry Service Architecture SVG glyphs.
 */
export function AwsServiceIcon({
  kind,
  className,
  withBadge = true,
}: {
  kind: AwsServiceKind;
  className?: string;
  withBadge?: boolean;
}) {
  const meta = SERVICE_META[kind];

  const glyph = (() => {
    switch (kind) {
      case "org":
        return (
          <>
            <rect x="9" y="3.5" width="6" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.5" />
            <rect x="3.5" y="16" width="5" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.5" />
            <rect x="9.5" y="16" width="5" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.5" />
            <rect x="15.5" y="16" width="5" height="4.5" rx="1" stroke="currentColor" strokeWidth="1.5" />
            <path d="M12 8V12M6 16V12H18V16M12 12V16" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </>
        );
      case "vpc":
        return (
          <>
            <path
              d="M7.5 17.5H17.2C19.3 17.5 21 15.8 21 13.7C21 11.7 19.5 10.1 17.5 9.9C16.8 6.9 14.2 4.8 11 4.8C7.4 4.8 4.5 7.7 4.5 11.2C3.6 11.9 3 13 3 14.2C3 16 4.5 17.5 6.3 17.5H7.5Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <rect x="8.5" y="10.2" width="7" height="4.6" rx="1" stroke="currentColor" strokeWidth="1.35" />
          </>
        );
      case "eks":
        return (
          <>
            <path
              d="M12 3.2L19.6 7.6V16.4L12 20.8L4.4 16.4V7.6L12 3.2Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M9.5 9.5L12 8L14.5 9.5V14.5L12 16L9.5 14.5V9.5Z" stroke="currentColor" strokeWidth="1.35" />
            <path d="M12 3.2V8M19.6 7.6L14.5 9.5M4.4 7.6L9.5 9.5M12 20.8V16" stroke="currentColor" strokeWidth="1.2" opacity="0.8" />
          </>
        );
      case "ecs":
        return (
          <>
            <path
              d="M12 3.5L19 7.5V16.5L12 20.5L5 16.5V7.5L12 3.5Z"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <rect x="8.5" y="8.5" width="7" height="7" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
          </>
        );
      case "alb":
        return (
          <>
            <circle cx="6" cy="12" r="2.2" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="18" cy="6.5" r="2" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="18" cy="12" r="2" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="18" cy="17.5" r="2" stroke="currentColor" strokeWidth="1.5" />
            <path d="M8.2 12H16M8.2 11.2L16 7M8.2 12.8L16 17" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </>
        );
      case "aurora":
        return (
          <>
            <ellipse cx="12" cy="6.2" rx="6.8" ry="2.6" stroke="currentColor" strokeWidth="1.5" />
            <path d="M5.2 6.2V17.8C5.2 19.2 8.2 20.4 12 20.4C15.8 20.4 18.8 19.2 18.8 17.8V6.2" stroke="currentColor" strokeWidth="1.5" />
            <path d="M5.2 12C5.2 13.4 8.2 14.6 12 14.6C15.8 14.6 18.8 13.4 18.8 12" stroke="currentColor" strokeWidth="1.35" />
          </>
        );
      case "s3":
        return (
          <>
            <ellipse cx="12" cy="6.5" rx="6.8" ry="2.4" stroke="currentColor" strokeWidth="1.5" />
            <path d="M5.4 6.8L7.2 18.2C7.4 19.4 9.5 20.3 12 20.3C14.5 20.3 16.6 19.4 16.8 18.2L18.6 6.8" stroke="currentColor" strokeWidth="1.5" />
            <path d="M8.5 12.2C9.6 12.8 10.8 13.1 12 13.1C13.2 13.1 14.4 12.8 15.5 12.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          </>
        );
      case "iam":
        return (
          <>
            <path
              d="M12 3.6L18.8 6.4V11.8C18.8 15.9 15.9 19.3 12 20.6C8.1 19.3 5.2 15.9 5.2 11.8V6.4L12 3.6Z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <circle cx="12" cy="10.2" r="2.1" stroke="currentColor" strokeWidth="1.4" />
            <path d="M8.8 15.8C9.4 14.3 10.6 13.6 12 13.6C13.4 13.6 14.6 14.3 15.2 15.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </>
        );
      case "kms":
        return (
          <>
            <circle cx="8.8" cy="12" r="3.4" stroke="currentColor" strokeWidth="1.5" />
            <path d="M12.2 12H20.2M17.2 12V15M19.8 12V14.3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </>
        );
      case "cost":
        return (
          <>
            <rect x="4" y="4.5" width="16" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M7.5 15V12.5M12 15V9M16.5 15V10.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </>
        );
      case "cloudwatch":
        return (
          <>
            <circle cx="11" cy="11" r="6" stroke="currentColor" strokeWidth="1.5" />
            <path d="M15.4 15.4L20 20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M8 12.2L10.1 10.1L11.7 11.7L14.2 9.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case "otel":
        return (
          <>
            <circle cx="7.5" cy="7.5" r="2.3" stroke="currentColor" strokeWidth="1.45" />
            <circle cx="16.5" cy="7.5" r="2.3" stroke="currentColor" strokeWidth="1.45" />
            <circle cx="12" cy="16.5" r="2.6" stroke="currentColor" strokeWidth="1.45" />
            <path d="M9.4 8.9L11 14.2M14.6 8.9L13 14.2M9.8 7.5H14.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          </>
        );
    }
  })();

  if (!withBadge) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className={cn("h-4 w-4 shrink-0", className)}
        style={{ color: meta.accent }}
        aria-label={meta.label}
      >
        {glyph}
      </svg>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10",
        className
      )}
      style={{
        backgroundColor: meta.bg,
        color: meta.accent,
      }}
      title={meta.label}
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-4.5 w-4.5" aria-hidden="true">
        {glyph}
      </svg>
    </span>
  );
}
