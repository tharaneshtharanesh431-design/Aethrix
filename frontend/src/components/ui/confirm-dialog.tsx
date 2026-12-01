"use client";

import * as React from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm Action",
  cancelLabel = "Cancel",
  destructive = false,
  busy = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <ModalDialog
      open={open}
      onClose={busy ? () => {} : onClose}
      title={title}
      description={description}
      className="max-w-md"
    >
      <div className="space-y-4">
        {destructive ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#fb7185]/30 bg-[#2a0a14]/75 p-3 text-xs text-[#fda4af]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#fb7185]" />
            <span>
              This action enforces server-side RBAC, CSRF, and audit logging and may immediately terminate active access.
            </span>
          </div>
        ) : null}

        {children}

        <div className="flex items-center justify-end gap-2 border-t border-[#84b3ff]/14 pt-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl text-xs"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={destructive ? "secondary" : "default"}
            size="sm"
            disabled={busy}
            onClick={() => void onConfirm()}
            className={
              destructive
                ? "rounded-xl border border-[#fb7185]/40 bg-[#4c0f22] text-xs font-semibold text-[#fecdd3] hover:bg-[#6b1530]"
                : "rounded-xl text-xs font-semibold"
            }
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            <span>{confirmLabel}</span>
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
