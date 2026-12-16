"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { useT } from "@/i18n";
import { usePresence } from "./presence";

interface ModalDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  variant?: "drawer" | "modal";
  size?: "md" | "lg" | "xl";
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Ask before Escape, the cross or a click outside throws away what was typed (Cancel does not ask). */
  guardUnsaved?: boolean;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Open dialogs, innermost last: only the top one reacts to Escape/Tab (a confirm over a drawer).
const dialogStack: symbol[] = [];

/**
 * Accessible dialog: labelled by its title, moves focus inside on open, keeps Tab inside, closes on
 * Escape, returns focus to the element that opened it, and stops the page behind from scrolling.
 */
export default function ModalDrawer({ open, onClose: closeNow, guardUnsaved = false, ...props }: ModalDrawerProps) {
  const { t } = useT();
  // While it slides out, the dialog keeps showing what it showed while open (the page may already
  // have cleared the selected record).
  const presence = usePresence([props.title, props.subtitle, props.children, props.footer] as const, open);
  const [title, subtitle, children, footer] = presence.value;
  const { variant = "drawer", size = "lg" } = props;
  const state = presence.closing ? "closed" : "open";
  const titleId = useId();
  const subtitleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const edited = useRef(false);
  const [asking, setAsking] = useState(false);
  const onClose = useCallback(() => {
    if (guardUnsaved && edited.current) setAsking(true);
    else closeNow();
  }, [guardUnsaved, closeNow]);
  const discard = () => {
    edited.current = false;
    setAsking(false);
    closeNow();
  };
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    edited.current = false;
    const token = Symbol("dialog");
    dialogStack.push(token);
    const opener = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Focus the first form control (or the first button) in the body, falling back to the panel.
    const body = panel?.querySelector<HTMLElement>("[data-dialog-body]");
    const first =
      body?.querySelector<HTMLElement>("input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled])") ||
      panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first || panel)?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== token) return;
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (items.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === firstItem || document.activeElement === panel)) {
        e.preventDefault();
        lastItem.focus();
      } else if (!e.shiftKey && document.activeElement === lastItem) {
        e.preventDefault();
        firstItem.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      dialogStack.splice(dialogStack.indexOf(token), 1);
      if (dialogStack.length === 0) document.body.style.overflow = previousOverflow;
      setAsking(false);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [open]);

  if (!presence.mounted) return null;

  const sizeClass = size === "md" ? "max-w-md" : size === "xl" ? "max-w-3xl" : "max-w-xl";
  const isDrawer = variant === "drawer";

  const header = (
    <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
      <div className="min-w-0">
        <h2 id={titleId} className="line-clamp-2 break-words text-base font-bold text-foreground">
          {title}
        </h2>
        {subtitle ? (
          <p id={subtitleId} className="mt-0.5 line-clamp-2 break-words text-xs text-foreground-muted">
            {subtitle}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="rounded-lg p-1.5 text-foreground-muted transition-colors hover:bg-card-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        aria-label={isDrawer ? t("Close panel") : t("Close dialog")}
      >
        <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );

  const content = (
    <>
      {header}
      <div data-dialog-body className="flex-1 overflow-y-auto px-5 py-5 sm:px-6" onInput={() => (edited.current = true)}>
        {children}
      </div>
      {asking ? (
        <div role="alertdialog" aria-label={t("Discard your changes?")} className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-warning/40 bg-warning-subtle px-5 py-3 text-xs sm:px-6">
          <span className="font-semibold text-warning-foreground">{t("You have changes that are not saved.")}</span>
          <div className="flex gap-2">
            <button type="button" onClick={discard} className="rounded-xl border border-border bg-card px-3 py-1.5 font-semibold text-foreground hover:bg-card-hover">
              {t("Discard changes")}
            </button>
            <button type="button" autoFocus onClick={() => setAsking(false)} className="rounded-xl bg-accent px-3 py-1.5 font-semibold text-white hover:bg-accent/90">
              {t("Keep editing")}
            </button>
          </div>
        </div>
      ) : null}
      {footer ? <div className="shrink-0 border-t border-border bg-background-subtle px-5 py-4 sm:px-6">{footer}</div> : null}
    </>
  );

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center sm:justify-end ${presence.closing ? "pointer-events-none" : ""}`}
      inert={presence.closing || undefined}
    >
      <div data-state={state} className="sp-overlay fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={onClose} aria-hidden="true" />
      {isDrawer ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={subtitle ? subtitleId : undefined}
          tabIndex={-1}
          data-state={state}
          className={`sp-drawer relative z-10 flex h-full w-full ${sizeClass} flex-col border-l border-border bg-card shadow-2xl outline-none`}
        >
          {content}
        </div>
      ) : (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center p-4">
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={subtitle ? subtitleId : undefined}
            tabIndex={-1}
            data-state={state}
            className={`sp-modal pointer-events-auto flex max-h-[90dvh] w-full ${sizeClass} flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl outline-none`}
          >
            {content}
          </div>
        </div>
      )}
    </div>
  );
}
