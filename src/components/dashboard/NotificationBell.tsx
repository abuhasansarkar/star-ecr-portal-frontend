"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, getApiBaseUrl } from "@/lib/api";
import { BrowserAlerts } from "./PushControls";
import { formatDateTime, formatDkk, getErrorStatus } from "@/utils/format";
import { useT } from "@/i18n";
import type { AppNotification } from "@/types/api";
import { usePresence } from "@/components/ui/presence";

const POLL_MS = 60_000;

type Translate = ReturnType<typeof useT>["t"];

/** Renders a notification in the user's language from its type and data (title is the fallback). */
export function notificationText(n: AppNotification, t: Translate): string {
  const d = n.data || {};
  const s = (k: string) => String(d[k] ?? "");
  switch (n.type) {
    case "low_stock":
      return t("{name} is running low: {quantity} {unit} left", { name: s("name"), quantity: s("quantity").replace(".", ","), unit: s("unit") });
    case "critical_stock":
      return t("{name} is at the critical stock level: {quantity} {unit} left", { name: s("name"), quantity: s("quantity").replace(".", ","), unit: s("unit") });
    case "out_of_stock":
      return t("{name} is out of stock", { name: s("name") });
    case "shift_difference":
      return t("Cash difference of {amount} at shift close", { amount: formatDkk(Number(d.difference ?? 0)) });
    case "register_offline":
      return t("Register {name} is offline", { name: s("name") });
    case "trial_ending":
      return t("Your free trial ends {date}", { date: formatDateTime(s("trialEndsAt")) });
    case "trial_expired":
      return t("Your free trial has ended. Choose a plan to keep growing.");
    case "invoice_issued":
      return t("Invoice {invoiceNumber} issued: {amount}", { invoiceNumber: s("invoiceNumber"), amount: formatDkk(Number(d.amount ?? 0)) });
    case "invoice_overdue":
      return t("Invoice {invoiceNumber} is overdue", { invoiceNumber: s("invoiceNumber") });
    case "low_margin":
      return t("Low margin on {name}: {margin} %", { name: s("name"), margin: Number(d.margin ?? 0).toFixed(1).replace(".", ",") });
    case "team_access_expired":
      return t("Access ended for {name}", { name: s("name") });
    case "device_inactive":
      return t("The device on {name} has not been used for 30 days", { name: s("name") });
    case "accounting_failed":
      if (s("provider") !== "dinero") {
        if (d.day) return d.blocked ? t("Stock adjustments of {day} were not booked: the period is closed in e-conomic", { day: s("day") }) : t("Stock adjustments of {day} were not sent to e-conomic", { day: s("day") });
        if (d.blocked) return t("Z-report {number} was not booked: the period is closed in e-conomic", { number: s("zNumber") });
        if (d.needsAccounts) return t("Choose e-conomic accounts for Z-report {number}", { number: s("zNumber") });
        return t("Z-report {number} was not sent to e-conomic", { number: s("zNumber") });
      }
      if (d.day) {
        if (d.unknown) return t("Check in Dinero whether the stock adjustments of {day} arrived", { day: s("day") });
        return d.blocked ? t("Stock adjustments of {day} were not booked: the period is closed in Dinero", { day: s("day") }) : t("Stock adjustments of {day} were not sent to Dinero", { day: s("day") });
      }
      if (d.unknown) return t("Check in Dinero whether Z-report {number} arrived", { number: s("zNumber") });
      if (d.blocked) return t("Z-report {number} was not booked: the period is closed in Dinero", { number: s("zNumber") });
      if (d.needsAccounts) return t("Choose Dinero accounts for Z-report {number}", { number: s("zNumber") });
      return t("Z-report {number} was not sent to Dinero", { number: s("zNumber") });
    case "accounting_disconnected":
      return s("provider") === "dinero" ? t("The connection to Dinero has stopped working") : t("The connection to e-conomic has stopped working");
    // Fixed sentences from StarPay; the reason or the ticket is in the body.
    case "support_notice":
      return t(n.title);
    default:
      return n.title;
  }
}

const SEVERITY_DOT: Record<AppNotification["severity"], string> = {
  info: "bg-accent",
  warning: "bg-warning",
  critical: "bg-error",
};

/** Topbar bell: unread count, a dropdown of recent alerts, mark read, and links to the right page. */
export default function NotificationBell() {
  const { t } = useT();
  const router = useRouter();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState(true);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menu = usePresence(null, open);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.notifications.list({ limit: 20 });
      setItems(res.data.items);
      setUnread(res.data.unreadCount);
      setAvailable(true);
    } catch (err: unknown) {
      // Accounts without a merchant profile (e.g. admins) have no notifications: hide the bell.
      // After a lost connection or a server error it stays, with what it showed.
      if ([401, 403, 404].includes(getErrorStatus(err))) setAvailable(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const tick = () => {
      if (!cancelled && document.visibilityState === "visible") void load();
    };
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, POLL_MS);
    const stream = typeof EventSource === "undefined" ? null :
      new EventSource(getApiBaseUrl() + "/api/v1/notifications/stream", {withCredentials:true});
    if (stream) stream.onmessage = tick;
    document.addEventListener("visibilitychange", tick);
    return () => {
      cancelled = true;
      stream?.close();
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!available) return null;

  const openItem = async (n: AppNotification) => {
    if (!n.readAt) {
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)));
      setUnread((u) => Math.max(0, u - 1));
      void api.notifications.markRead(n.id).catch(() => undefined);
    }
    setOpen(false);
    if (n.link) router.push(n.link);
  };

  const markAll = async () => {
    setItems((prev) => prev.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })));
    setUnread(0);
    await api.notifications.markAllRead().catch(() => undefined);
  };

  return (
    <div className="relative" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={unread ? t("Notifications ({count} unread)", { count: unread }) : t("Notifications")}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background-subtle text-foreground-muted transition-colors hover:bg-card-hover hover:text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
      >
        <svg aria-hidden="true" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        {unread > 0 ? (
          <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-[1.1rem] rounded-full bg-error px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>

      {menu.mounted ? (
        <div
          role="region"
          aria-label={t("Notifications")}
          data-state={menu.closing ? "closed" : "open"}
          inert={menu.closing || undefined}
          className="sp-popover origin-top-right absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <span className="text-xs font-bold text-foreground">{t("Notifications")}</span>
            {unread > 0 ? (
              <button type="button" onClick={markAll} className="text-[11px] font-semibold text-accent hover:underline">
                {t("Mark all as read")}
              </button>
            ) : null}
          </div>
          <BrowserAlerts />
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-foreground-muted">{t("No notifications yet.")}</p>
          ) : (
            <ul className="max-h-96 divide-y divide-border overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => openItem(n)}
                    className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-card-hover ${n.readAt ? "" : "bg-accent-subtle/40"}`}
                  >
                    <span aria-hidden="true" className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${SEVERITY_DOT[n.severity] ?? "bg-accent"}`} />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-xs ${n.readAt ? "text-foreground-muted" : "font-semibold text-foreground"}`}>{notificationText(n, t)}</span>
                      <span className="mt-0.5 block text-[10px] text-foreground-subtle">{formatDateTime(n.createdAt)}</span>
                    </span>
                    {!n.readAt ? <span className="sr-only">{t("Unread")}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
