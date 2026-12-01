import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-medium tracking-wide transition-colors",
  {
    variants: {
      variant: {
        glass:
          "argyron-glass-pill text-[#dce9ff]",
        subtle:
          "border border-[#7aa8ff]/18 bg-[#0b152f]/80 text-[#a9c5f5]",
        mono:
          "border border-[#7aa8ff]/16 bg-[#070f24]/90 font-mono text-[11px] uppercase tracking-[0.14em] text-[#95b8f5]",
      },
    },
    defaultVariants: {
      variant: "glass",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
