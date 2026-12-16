"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDkk, getErrorMessage } from "@/utils/format";
import { danishDay, monthStart, weekStart } from "@/utils/danishDate";
import { Section, TableSkeleton } from "@/components/ui/primitives";
import { useT } from "@/i18n";
import type { PaymentMethod, SalesAnalyticsReport, SalesAnalyticsRow } from "@/types/api";

type Period = "today" | "week" | "month" | "custom";

const PERIODS: { id: Period; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "custom", label: "Custom" },
];

function periodRange(p: Exclude<Period, "custom">, today = danishDay()) {
  const from = p === "today" ? today : p === "week" ? weekStart(today) : monthStart(today);
  return { from, to: today };
}

interface MethodRow {
  key: string;
  label: string;
  isActive: boolean;
  saleCount: number;
  saleAmount: number;
  refundCount: number;
  refundAmount: number;
  net: number;
}

/**
 * Every configured payment method, also those without sales in the period, merged with the
 * period's live sales and refunds per method. Methods no longer configured but present in the
 * figures (e.g. a deleted one) are kept so the total always matches.
 */
function mergeRows(methods: PaymentMethod[] | null, rows: SalesAnalyticsRow[]): MethodRow[] {
  const byCode = new Map(rows.map((r) => [String(r.code ?? r.key).toUpperCase(), r]));
  const fromRow = (key: string, label: string, isActive: boolean, r?: SalesAnalyticsRow): MethodRow => ({
    key,
    label,
    isActive,
    saleCount: r?.saleCount ?? 0,
    saleAmount: r?.saleAmount ?? 0,
    refundCount: r?.refundCount ?? 0,
    refundAmount: r?.refundAmount ?? 0,
    net: r?.grossAmount ?? 0,
  });
  if (!methods) return rows.map((r) => fromRow(r.key, r.label, true, r));
  const out = methods.map((m) => {
    const code = m.code.toUpperCase();
    const r = byCode.get(code);
    byCode.delete(code);
    return fromRow(m.id, r?.label ?? `${m.description} (${m.code})`, m.isActive, r);
  });
  for (const r of byCode.values()) out.push(fromRow(r.key, r.label, false, r));
  return out;
}

/** Sales and refunds per payment method (live sales only), with the net per method and in total. */
export default function PaymentMethodSplit({ refreshKey = 0 }: { refreshKey?: number }) {
  const { t } = useT();
  const [period, setPeriod] = useState<Period>("today");
  const [custom, setCustom] = useState(() => periodRange("month"));
  const [report, setReport] = useState<SalesAnalyticsReport | null>(null);
  const [methods, setMethods] = useState<PaymentMethod[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.paymentMethods
      .list()
      .then((res) => active && setMethods(res?.data ?? null))
      .catch(() => active && setMethods(null));
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const range = period === "custom" ? custom : periodRange(period);
  const rangeValid = Boolean(range.from && range.to && range.from <= range.to);

  useEffect(() => {
    if (!rangeValid) return;
    let active = true;
    api.reports
      .sales({ from: range.from, to: range.to, groupBy: "payment" })
      .then((res) => {
        if (!active) return;
        setReport(res.data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setReport(null);
        setError(getErrorMessage(err, t("Could not load the payment method totals.")));
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [range.from, range.to, rangeValid, refreshKey, t]);

  const rows = mergeRows(methods, report?.rows ?? []);
  // Never show another period's totals, or zeros, while the figures are missing.
  const figure = (value: string) => (report ? value : loading && rangeValid ? "…" : "—");
  const startLoading = () => {
    setLoading(true);
    setReport(null);
    setError(null);
  };
  const sum = (k: "saleCount" | "refundCount" | "saleAmount" | "refundAmount" | "net") => rows.reduce((s, r) => s + r[k], 0);

  return (
    <Section
      title={t("Sales and refunds by payment method")}
      description={t("Every configured payment method, live sales only. Refunds are shown as negative amounts; Net is what the method took in.")}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1" role="group" aria-label={t("Period")}>
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={period === p.id}
                onClick={() => {
                  if (p.id === period) return;
                  startLoading();
                  setPeriod(p.id);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  period === p.id ? "bg-accent text-white" : "border border-border text-foreground-muted hover:text-foreground"
                }`}
              >
                {t(p.label)}
              </button>
            ))}
          </div>
          {period === "custom" ? (
            <div className="flex items-center gap-1.5 text-xs">
              <label className="sr-only" htmlFor="pm-split-from">{t("From")}</label>
              <input
                id="pm-split-from"
                type="date"
                value={custom.from}
                max={custom.to}
                onChange={(e) => {
                  const from = e.target.value;
                  startLoading();
                  setCustom((c) => ({ ...c, from }));
                }}
                className="rounded-lg border border-border bg-background px-2 py-1"
              />
              <span aria-hidden>–</span>
              <label className="sr-only" htmlFor="pm-split-to">{t("To")}</label>
              <input
                id="pm-split-to"
                type="date"
                value={custom.to}
                min={custom.from}
                onChange={(e) => {
                  const to = e.target.value;
                  startLoading();
                  setCustom((c) => ({ ...c, to }));
                }}
                className="rounded-lg border border-border bg-background px-2 py-1"
              />
            </div>
          ) : null}
        </div>
      }
    >
      {/* Overview: one card per configured method plus the total. */}
      <div className="grid gap-3 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5" data-testid="payment-method-overview">
        {rows.map((r) => (
          <div key={r.key} className={`rounded-xl border border-border bg-background-subtle p-3 ${r.isActive ? "" : "opacity-70"}`}>
            <p className="truncate text-[11px] font-bold uppercase tracking-wide text-foreground-muted" title={r.label}>
              {r.label}
              {!r.isActive ? ` · ${t("inactive")}` : ""}
            </p>
            <p className="mt-1 font-mono text-lg font-extrabold text-foreground">{figure(formatDkk(r.net))}</p>
            <p className="text-[11px] text-foreground-subtle">
              {figure(t("{sales} sales · {refunds} refunds", { sales: r.saleCount, refunds: r.refundCount }))}
            </p>
          </div>
        ))}
        <div className="rounded-xl border border-accent/40 bg-accent/5 p-3">
          <p className="text-[11px] font-bold uppercase tracking-wide text-accent">{t("All payment methods")}</p>
          <p className="mt-1 font-mono text-lg font-extrabold text-foreground">{figure(formatDkk(sum("net")))}</p>
          <p className="text-[11px] text-foreground-subtle">
            {figure(t("{sales} sales · {refunds} refunds", { sales: sum("saleCount"), refunds: sum("refundCount") }))}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto border-t border-border">
        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">{t("Sales and refunds by payment method")}</caption>
          <thead>
            <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
              <th scope="col" className="p-3.5">{t("Payment method")}</th>
              <th scope="col" className="p-3.5 text-right">{t("Sales")}</th>
              <th scope="col" className="p-3.5 text-right">{t("Sales amount")}</th>
              <th scope="col" className="p-3.5 text-right">{t("Refunds")}</th>
              <th scope="col" className="p-3.5 text-right">{t("Refund amount")}</th>
              <th scope="col" className="p-3.5 text-right">{t("Net")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading && rangeValid && !report ? (
              <TableSkeleton rows={3} cols={6} />
            ) : error ? (
              <tr>
                <td colSpan={6} role="alert" className="p-6 text-center text-error">
                  {error}
                </td>
              </tr>
            ) : !rangeValid ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-foreground-muted">
                  {t("Choose a start date before the end date.")}
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-foreground-muted">
                  {t("No payment methods are set up yet.")}
                </td>
              </tr>
            ) : (
              <>
                {rows.map((r) => (
                  <tr key={r.key} className="hover:bg-background-subtle">
                    <td className="p-3.5 font-semibold text-foreground">
                      {r.label}
                      {!r.isActive ? <span className="ml-1.5 text-[10px] font-normal text-foreground-subtle">{t("inactive")}</span> : null}
                    </td>
                    <td className="p-3.5 text-right font-mono">{r.saleCount}</td>
                    <td className="p-3.5 text-right font-mono">{formatDkk(r.saleAmount)}</td>
                    <td className="p-3.5 text-right font-mono">{r.refundCount}</td>
                    <td className={`p-3.5 text-right font-mono ${r.refundAmount ? "text-error" : "text-foreground-muted"}`}>{formatDkk(r.refundAmount)}</td>
                    <td className="p-3.5 text-right font-mono font-bold text-foreground">{formatDkk(r.net)}</td>
                  </tr>
                ))}
                <tr className="bg-background-subtle font-bold">
                  <td className="p-3.5 text-foreground">{t("Total")}</td>
                  <td className="p-3.5 text-right font-mono">{sum("saleCount")}</td>
                  <td className="p-3.5 text-right font-mono">{formatDkk(sum("saleAmount"))}</td>
                  <td className="p-3.5 text-right font-mono">{sum("refundCount")}</td>
                  <td className="p-3.5 text-right font-mono">{formatDkk(sum("refundAmount"))}</td>
                  <td className="p-3.5 text-right font-mono text-foreground">{formatDkk(sum("net"))}</td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
