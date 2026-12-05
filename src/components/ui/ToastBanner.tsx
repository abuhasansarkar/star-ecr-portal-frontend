"use client";

import React from "react";

import { useT } from "@/i18n";
export interface ToastMessage {
  type: "success" | "error" | "info";
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function ToastBanner({
  toast,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  const { t } = useT();
  if (!toast) return null;

  const tone =
    toast.type === "error"
      ? "border-error/40 bg-error-subtle text-error-foreground"
      : toast.type === "success"
      ? "border-success/40 bg-success-subtle text-success-foreground"
      : "border-accent/40 bg-accent-subtle text-foreground";

  return (
    <div
      role={toast.type === "error" ? "alert" : "status"}
      aria-live={toast.type === "error" ? "assertive" : "polite"}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold shadow-xs ${tone}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="truncate">{toast.message}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            onClick={toast.onAction}
            className="rounded-lg bg-foreground px-2.5 py-1 text-[11px] font-bold text-background hover:opacity-90 transition-opacity"
          >
            {toast.actionLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg px-2 py-1 text-[11px] font-bold opacity-75 hover:opacity-100"
          aria-label={t("Dismiss message")}
        >
          ✕
        </button>
      </div>
    </div>
  );
}
