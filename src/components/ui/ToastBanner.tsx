"use client";

import React, { useEffect, useRef, useState } from "react";

import { useT } from "@/i18n";
import { usePresence } from "./presence";
export interface ToastMessage {
  type: "success" | "error" | "info";
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** Success and info messages close by themselves; errors stay until dismissed, so none is missed. */
const AUTO_DISMISS_MS = 5000;
const AUTO_DISMISS_WITH_ACTION_MS = 10000;

const ICON_PATHS: Record<ToastMessage["type"], string> = {
  success: "M4.5 12.75l6 6 9-13.5",
  error: "M12 9v3.75m0 3.75h.008M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  info: "M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z",
};

export default function ToastBanner({
  toast: current,
  onDismiss,
}: {
  toast: ToastMessage | null;
  onDismiss: () => void;
}) {
  const { t } = useT();
  const onDismissRef = useRef(onDismiss);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);
  useEffect(() => {
    if (!current || current.type === "error" || paused) return;
    const timer = window.setTimeout(
      () => onDismissRef.current(),
      current.onAction ? AUTO_DISMISS_WITH_ACTION_MS : AUTO_DISMISS_MS
    );
    return () => window.clearTimeout(timer);
  }, [current, paused]);
  // The last message stays visible while it slides away after being dismissed.
  const presence = usePresence(current, current !== null);
  const toast = presence.value;
  if (!presence.mounted || !toast) return null;

  const tone =
    toast.type === "error"
      ? "border-error/40 bg-error-subtle text-error-foreground"
      : toast.type === "success"
      ? "border-success/40 bg-success-subtle text-success-foreground"
      : "border-accent/40 bg-accent-subtle text-foreground";

  return (
    <div
      // A new message replays the entrance animation.
      key={`${toast.type}:${toast.message}`}
      data-state={presence.closing ? "closed" : "open"}
      inert={presence.closing || undefined}
      role={toast.type === "error" ? "alert" : "status"}
      aria-live={toast.type === "error" ? "assertive" : "polite"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      // Sticky: a message about a save lower down the page must not appear off-screen at the top.
      className={`sp-toast sticky top-3 z-30 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold shadow-md ${tone}`}
    >
      <div className="flex items-start gap-2 min-w-0 flex-1">
        <svg aria-hidden="true" className="mt-px h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d={ICON_PATHS[toast.type]} />
        </svg>
        <span className="min-w-0 break-words">{toast.message}</span>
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
          className="rounded-lg p-1.5 opacity-75 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
          aria-label={t("Dismiss message")}
        >
          <svg aria-hidden="true" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  );
}
