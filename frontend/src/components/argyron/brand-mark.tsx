import * as React from "react";
import { cn } from "@/lib/utils";

interface BrandMarkProps {
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
  variant?: "dark" | "light";
  showTagline?: boolean;
}

/**
 * Bespoke ARGYRON optical-prism vector emblem representing
 * architectural telemetry correlation and intelligence beyond the visible.
 */
export function ArgyronLogoIcon({
  className,
  variant = "dark",
}: {
  className?: string;
  variant?: "dark" | "light";
}) {
  const uid = React.useId().replace(/:/g, "");
  const isLight = variant === "light";

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-7 w-7", className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`argyron-shell-${uid}`}
          x1="4"
          y1="4"
          x2="32"
          y2="32"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={isLight ? "#1E40AF" : "#E8F2FF"} />
          <stop offset="55%" stopColor={isLight ? "#2563EB" : "#89B9FF"} />
          <stop offset="100%" stopColor={isLight ? "#0F172A" : "#3B82F6"} />
        </linearGradient>
        <linearGradient
          id={`argyron-prism-${uid}`}
          x1="18"
          y1="6"
          x2="18"
          y2="29"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor={isLight ? "#2563EB" : "#FFFFFF"} />
          <stop offset="58%" stopColor={isLight ? "#1D4ED8" : "#9CC4FF"} />
          <stop offset="100%" stopColor={isLight ? "#0B2C78" : "#4E89F7"} />
        </linearGradient>
      </defs>

      {/* Outer precision telemetry ring */}
      <circle
        cx="18"
        cy="18"
        r="15.25"
        stroke={`url(#argyron-shell-${uid})`}
        strokeOpacity={isLight ? 0.24 : 0.34}
        strokeWidth="1.25"
      />

      {/* Horizon optical arc */}
      <path
        d="M6.8 22.5C9.5 16.4 13.5 13.2 18 13.2C22.5 13.2 26.5 16.4 29.2 22.5"
        stroke={`url(#argyron-shell-${uid})`}
        strokeOpacity={isLight ? 0.48 : 0.62}
        strokeWidth="1.35"
        strokeLinecap="round"
      />

      {/* Architectural "A" optical prism facets */}
      <path
        d="M18 6.5L26.8 26.2H22.6L18 15.6L13.4 26.2H9.2L18 6.5Z"
        fill={`url(#argyron-prism-${uid})`}
      />

      {/* Precision crossbar / aperture signal node */}
      <path
        d="M13.8 21.8H22.2"
        stroke={isLight ? "#FFFFFF" : "#030612"}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle
        cx="18"
        cy="17.8"
        r="1.9"
        fill={isLight ? "#3B82F6" : "#FFFFFF"}
      />
    </svg>
  );
}

export function BrandMark({
  className,
  size = "md",
  variant = "dark",
  showTagline = false,
}: BrandMarkProps) {
  const isLight = variant === "light";

  const textSize =
    size === "sm"
      ? "text-sm tracking-[0.16em]"
      : size === "lg"
        ? "text-xl tracking-[0.18em]"
        : size === "xl"
          ? "text-2xl sm:text-3xl tracking-[0.2em]"
          : "text-[15.5px] tracking-[0.16em]";

  const iconSize =
    size === "sm"
      ? "h-5 w-5"
      : size === "lg"
        ? "h-8 w-8"
        : size === "xl"
          ? "h-10 w-10 sm:h-11 sm:w-11"
          : "h-6 w-6";

  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <ArgyronLogoIcon className={iconSize} variant={variant} />
      <div className="flex flex-col">
        <span
          className={cn(
            "font-display font-semibold uppercase leading-none",
            isLight ? "text-[#081C4A]" : "text-white",
            textSize
          )}
        >
          ARGYRON
        </span>
        {showTagline ? (
          <span
            className={cn(
              "mt-1.5 text-[11px] font-normal tracking-[0.12em] uppercase",
              isLight ? "text-[#3B5994]" : "text-[#8ca3ca]"
            )}
          >
            Intelligence Beyond The Visible
          </span>
        ) : null}
      </div>
    </div>
  );
}
