"use client";

import React, { useEffect } from "react";

interface ModalDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: "drawer" | "modal";
  size?: "md" | "lg" | "xl";
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export default function ModalDrawer({
  open,
  onClose,
  title,
  subtitle,
  variant = "drawer",
  size = "lg",
  children,
  footer,
}: ModalDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const sizeClass =
    size === "md"
      ? "max-w-md"
      : size === "xl"
      ? "max-w-3xl"
      : "max-w-xl";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center sm:justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {variant === "drawer" ? (
        <div
          role="dialog"
          aria-modal="true"
          className={`relative z-10 flex h-full w-full ${sizeClass} flex-col border-l border-border bg-card shadow-2xl`}
        >
          <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-foreground truncate">{title}</h2>
              {subtitle && <p className="text-xs text-foreground-muted mt-0.5 truncate">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-foreground-muted hover:bg-card-hover hover:text-foreground transition-colors"
              aria-label="Close panel"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

          {footer && (
            <div className="shrink-0 border-t border-border bg-background-subtle px-6 py-4">
              {footer}
            </div>
          )}
        </div>
      ) : (
        <div className="fixed inset-0 z-10 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            className={`flex max-h-[90vh] w-full ${sizeClass} flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden`}
          >
            <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-foreground truncate">{title}</h2>
                {subtitle && <p className="text-xs text-foreground-muted mt-0.5 truncate">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-foreground-muted hover:bg-card-hover hover:text-foreground transition-colors"
                aria-label="Close dialog"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

            {footer && (
              <div className="shrink-0 border-t border-border bg-background-subtle px-6 py-4">
                {footer}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
