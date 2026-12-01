import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 cursor-pointer [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "argyron-cta-primary",
        navCta:
          "bg-[#f3f7ff] text-[#050a18] hover:bg-white shadow-[0_0_24px_rgba(165,202,255,0.28)] hover:shadow-[0_0_32px_rgba(180,214,255,0.45)] font-medium",
        secondary:
          "bg-[#0a1328]/80 text-[#e2ecff] border border-[#84b3ff]/22 hover:bg-[#111f40]/90 hover:border-[#84b3ff]/42 shadow-[0_1px_0_rgba(215,234,255,0.08)_inset]",
        ghost:
          "text-[#b8c7e0] hover:text-white hover:bg-[#101c3a]/60",
        outline:
          "border border-[#84b3ff]/20 bg-transparent text-[#dbe7ff] hover:bg-[#0d1936]/70 hover:border-[#84b3ff]/40",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-9 px-4 text-[13.5px]",
        lg: "h-11 px-6 text-[14.5px]",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
