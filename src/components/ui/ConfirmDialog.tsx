"use client";

import React from "react";
import ModalDrawer from "./ModalDrawer";

import { useT } from "@/i18n";
interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  destructive?: boolean;
  isBusy?: boolean;
  children?: React.ReactNode;
}

export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  destructive = false,
  isBusy = false,
  children,
}: ConfirmDialogProps) {
  const { t } = useT();
  return (
    <ModalDrawer
      open={open}
      onClose={onClose}
      title={title}
      variant="modal"
      size="md"
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors disabled:opacity-50"
          >
            {t("Cancel")}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isBusy}
            className={`rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50 ${
              destructive ? "bg-error hover:bg-error/90" : "bg-accent hover:bg-accent/90"
            }`}
          >
            {isBusy ? t("Processing...") : t(confirmLabel)}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-foreground-muted leading-relaxed">{description}</p>
        {children}
      </div>
    </ModalDrawer>
  );
}
