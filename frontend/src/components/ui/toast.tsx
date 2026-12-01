"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastTone = "info" | "success" | "warning" | "error";

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastRecord extends ToastInput {
  id: string;
}

interface ToastContextValue {
  toast: (input: ToastInput) => void;
  dismiss: (id: string) => void;
}

const ToastContext = React.createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastRecord[]>([]);

  const dismiss = React.useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = React.useCallback(
    (input: ToastInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const record: ToastRecord = {
        tone: "info",
        durationMs: 4200,
        ...input,
        id,
      };
      setItems((prev) => [...prev.slice(-3), record]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, record.durationMs);
    },
    []
  );

  const value = React.useMemo(() => ({ toast, dismiss }), [dismiss, toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-label="Workspace notifications"
        className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2"
      >
        <AnimatePresence>
          {items.map((item) => {
            const tone = item.tone ?? "info";
            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.18 }}
                className={cn(
                  "pointer-events-auto rounded-xl border px-3.5 py-3 shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl",
                  tone === "success" &&
                    "border-[#34d399]/35 bg-[#041d17]/95 text-[#d1fae5]",
                  tone === "error" &&
                    "border-[#fb7185]/35 bg-[#260912]/95 text-[#fecdd3]",
                  tone === "warning" &&
                    "border-[#fbbf24]/35 bg-[#1f1606]/95 text-[#fef3c7]",
                  tone === "info" &&
                    "border-[#00D9FF]/35 bg-[#06142b]/95 text-[#e2efff]"
                )}
              >
                <div className="flex items-start gap-2.5 text-xs">
                  {tone === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34d399]" />
                  ) : tone === "error" || tone === "warning" ? (
                    <AlertTriangle
                      className={cn(
                        "mt-0.5 h-4 w-4 shrink-0",
                        tone === "error" ? "text-[#fb7185]" : "text-[#fbbf24]"
                      )}
                    />
                  ) : (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#00D9FF]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-white">{item.title}</div>
                    {item.description ? (
                      <p className="mt-0.5 text-[11px] leading-relaxed opacity-90">
                        {item.description}
                      </p>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss notification"
                    onClick={() => dismiss(item.id)}
                    className="rounded-md p-0.5 text-[#8ea5ce] hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext);
  if (!ctx) {
    return {
      toast: () => {},
      dismiss: () => {},
    };
  }
  return ctx;
}
