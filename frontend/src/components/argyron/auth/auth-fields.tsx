"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  ShieldAlert,
} from "lucide-react";
import { evaluatePasswordStrength } from "@/lib/auth-validation";
import { cn } from "@/lib/utils";

interface AuthTextFieldProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  icon?: React.ComponentType<{ className?: string }>;
  error?: string;
  hint?: string;
  rightSlot?: React.ReactNode;
}

export function AuthTextField({
  id,
  label,
  value,
  onChange,
  icon: Icon,
  error,
  hint,
  rightSlot,
  className,
  ...rest
}: AuthTextFieldProps) {
  const [focused, setFocused] = React.useState(false);
  const errorId = `${id}-error`;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-xs font-medium tracking-wide text-[#c3d3ee]"
        >
          {label}
        </label>
        {rightSlot}
      </div>

      <div className="relative">
        {Icon ? (
          <Icon
            className={cn(
              "pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 transition-colors",
              error
                ? "text-[#f87171]"
                : focused
                  ? "text-[#93c5fd]"
                  : "text-[#6f86ae]"
            )}
          />
        ) : null}

        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "h-11 w-full rounded-xl border bg-[#050b1d]/92 text-sm text-white placeholder:text-[#55688a] transition-all duration-200 focus:outline-none",
            Icon ? "pl-10 pr-3.5" : "px-3.5",
            error
              ? "border-[#f87171]/60 focus:border-[#f87171] focus:ring-2 focus:ring-[#f87171]/25"
              : "border-[#84b3ff]/20 hover:border-[#84b3ff]/35 focus:border-[#8cb9ff]/70 focus:ring-2 focus:ring-[#5e97ff]/25"
          )}
          {...rest}
        />

        {/* Animated subtle bottom focus beam */}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-4 bottom-0 h-px origin-center transition-transform duration-300",
            error
              ? "bg-gradient-to-r from-transparent via-[#f87171] to-transparent"
              : "bg-gradient-to-r from-transparent via-[#8ec0ff] to-transparent",
            focused ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0"
          )}
        />
      </div>

      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 text-xs text-[#fca5a5]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#f87171]" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="text-[11.5px] text-[#7a90b6]">{hint}</p>
      ) : null}
    </div>
  );
}

interface AuthPasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  error?: string;
  rightLabelSlot?: React.ReactNode;
}

export function AuthPasswordField({
  id,
  label,
  value,
  onChange,
  placeholder = "••••••••••••",
  autoComplete,
  error,
  rightLabelSlot,
}: AuthPasswordFieldProps) {
  const [visible, setVisible] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const errorId = `${id}-error`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-xs font-medium tracking-wide text-[#c3d3ee]"
        >
          {label}
        </label>
        {rightLabelSlot}
      </div>

      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "h-11 w-full rounded-xl border bg-[#050b1d]/92 pl-3.5 pr-11 text-sm text-white placeholder:text-[#55688a] transition-all duration-200 focus:outline-none",
            error
              ? "border-[#f87171]/60 focus:border-[#f87171] focus:ring-2 focus:ring-[#f87171]/25"
              : "border-[#84b3ff]/20 hover:border-[#84b3ff]/35 focus:border-[#8cb9ff]/70 focus:ring-2 focus:ring-[#5e97ff]/25"
          )}
        />

        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#88a1ca] transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7cb3ff]/60 cursor-pointer"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>

        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-4 bottom-0 h-px origin-center transition-transform duration-300 bg-gradient-to-r from-transparent via-[#8ec0ff] to-transparent",
            focused ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0"
          )}
        />
      </div>

      {error ? (
        <p id={errorId} className="flex items-center gap-1.5 text-xs text-[#fca5a5]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#f87171]" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

export function PasswordStrengthMeter({ password }: { password: string }) {
  const shouldReduceMotion = useReducedMotion();
  const strength = React.useMemo(
    () => evaluatePasswordStrength(password),
    [password]
  );

  const segmentColor = (index: number) => {
    if (index >= strength.score) return "bg-[#111d3a]";
    if (strength.score <= 1) return "bg-[#f87171]";
    if (strength.score === 2) return "bg-[#fbbf24]";
    if (strength.score === 3) return "bg-[#60a5fa]";
    return "bg-[#34d399]";
  };

  return (
    <div className="space-y-2 pt-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-mono uppercase tracking-[0.12em] text-[#7f9bc9]">
          Password Strength
        </span>
        <span
          className={cn(
            "font-medium",
            strength.score === 4
              ? "text-[#6ee7b7]"
              : strength.score === 3
                ? "text-[#93c5fd]"
                : strength.score === 2
                  ? "text-[#fcd34d]"
                  : "text-[#9cb1d4]"
          )}
        >
          {strength.label}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3].map((idx) => (
          <motion.span
            key={idx}
            initial={false}
            animate={shouldReduceMotion ? undefined : { opacity: 1 }}
            className={cn(
              "h-1 rounded-full transition-colors duration-300",
              segmentColor(idx)
            )}
          />
        ))}
      </div>

      <div className="grid gap-x-3 gap-y-1 pt-0.5 sm:grid-cols-2">
        {strength.rules.map((rule) => (
          <div
            key={rule.id}
            className={cn(
              "flex items-center gap-1.5 text-[11px] transition-colors",
              rule.passed ? "text-[#cce2ff]" : "text-[#6c82ab]"
            )}
          >
            <Check
              className={cn(
                "h-3 w-3 shrink-0 transition-colors",
                rule.passed ? "text-[#34d399]" : "text-[#425579]"
              )}
            />
            <span>{rule.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function OtpCodeInput({
  value,
  onChange,
  length = 6,
  error,
  label = "One-Time Verification Code",
}: {
  value: string;
  onChange: (code: string) => void;
  length?: number;
  error?: string;
  label?: string;
}) {
  const inputRefs = React.useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? "");

  const updateDigit = (index: number, raw: string) => {
    const clean = raw.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
    if (!clean) {
      const next = digits.map((d, i) => (i === index ? "" : d)).join("");
      onChange(next);
      return;
    }

    if (clean.length > 1) {
      const next = clean.slice(0, length);
      onChange(next);
      const focusIdx = Math.min(clean.length, length - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const nextChars = [...digits];
    nextChars[index] = clean;
    onChange(nextChars.join(""));
    if (index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (
    index: number,
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      event.preventDefault();
      const nextChars = [...digits];
      nextChars[index - 1] = "";
      onChange(nextChars.join(""));
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < length - 1) {
      event.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData
      .getData("text")
      .replace(/[^0-9A-Za-z]/g, "")
      .toUpperCase()
      .slice(0, length);
    if (!pasted) return;
    event.preventDefault();
    onChange(pasted);
    inputRefs.current[Math.min(pasted.length, length - 1)]?.focus();
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium tracking-wide text-[#c3d3ee]">
        {label}
      </label>

      <div
        className="grid grid-cols-6 gap-2 sm:gap-2.5"
        role="group"
        aria-label={label}
      >
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            type="text"
            inputMode="numeric"
            maxLength={length}
            aria-label={`Verification digit ${index + 1}`}
            value={digit}
            onChange={(e) => updateDigit(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            onPaste={handlePaste}
            className={cn(
              "h-12 w-full rounded-xl border bg-[#050b1d]/95 text-center font-mono text-base font-semibold text-white transition-all duration-200 focus:outline-none sm:h-13 sm:text-lg",
              error
                ? "border-[#f87171]/65 focus:border-[#f87171] focus:ring-2 focus:ring-[#f87171]/25"
                : digit
                  ? "border-[#8ec0ff]/55 bg-[#0a1738] focus:border-[#a9cbff] focus:ring-2 focus:ring-[#5e97ff]/30"
                  : "border-[#84b3ff]/20 hover:border-[#84b3ff]/35 focus:border-[#8cb9ff]/70 focus:ring-2 focus:ring-[#5e97ff]/25"
            )}
          />
        ))}
      </div>

      {error ? (
        <p className="flex items-center gap-1.5 text-xs text-[#fca5a5]">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#f87171]" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

export function AuthNoticeBanner({
  tone = "info",
  title,
  message,
  children,
}: {
  tone?: "info" | "success" | "warning" | "error";
  title: string;
  message: string;
  children?: React.ReactNode;
}) {
  const styles = {
    info: {
      box: "border-[#84b3ff]/25 bg-[#091534]/85 text-[#cfe1ff]",
      icon: Info,
      iconColor: "text-[#8ec0ff]",
    },
    success: {
      box: "border-[#34d399]/30 bg-[#06241f]/75 text-[#d1fae5]",
      icon: CheckCircle2,
      iconColor: "text-[#34d399]",
    },
    warning: {
      box: "border-[#fbbf24]/30 bg-[#251a08]/75 text-[#fef3c7]",
      icon: ShieldAlert,
      iconColor: "text-[#fbbf24]",
    },
    error: {
      box: "border-[#f87171]/35 bg-[#290d16]/75 text-[#fee2e2]",
      icon: AlertCircle,
      iconColor: "text-[#f87171]",
    },
  }[tone];

  const ToneIcon = styles.icon;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("rounded-xl border p-3.5 text-xs leading-relaxed", styles.box)}
    >
      <div className="flex items-start gap-2.5">
        <ToneIcon className={cn("mt-0.5 h-4 w-4 shrink-0", styles.iconColor)} />
        <div className="space-y-1.5">
          <div className="font-semibold text-white">{title}</div>
          <p className="opacity-90">{message}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
