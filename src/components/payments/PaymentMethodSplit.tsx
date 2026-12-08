"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDkk, getErrorMessage } from "@/utils/format";
import { Section, TableSkeleton } from "@/components/ui/primitives";
import { useT } from "@/i18n";
import type { SalesAnalyticsReport } from "@/types/api";

type Period = "today" | "week" | "month";

const PERIODS: { id: Period; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
];

/** Local calendar date as YYYY-MM-DD (the API reads it in Danish time). */
const isoDay = (d: Date) => d.toLocaleDateString("en-CA");

function periodRange(p: Period, now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth();
  if (p === "today") return { from: isoDay(now), to: isoDay(now) };
  if (p === "week") return { from: isoDay(new Date(y, m, now.getDate() - ((now.getDay() + 6) % 7))), to: isoDay(now) };
  return { from: isoDay(new Date(y, m, 1)), to: isoDay(now) };
}

/** Sales and refunds per payment method (live sales only), with the net per method. */
export default function PaymentMethodSplit({ refreshKey = 0 }: { refreshKey?: number }) {
  const { t } = useT();
  const [period, setPeriod] = useState<Period>("today");
  const [report, setReport] = useState<SalesAnalyticsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.reports
      .sales({ ...periodRange(period), groupBy: "payment" })
      .then((res) => {
        if (!active) return;
        setReport(res.data);
        setError(null);
      })
      .catch((err: unknown) => active && setError(getErrorMessage(err, t("Could not load the payment method totals."))))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [period, refreshKey, t]);

  const rows = report?.rows ?? [];
  const sum = (k: "saleCount" | "refundCount" | "saleAmount" | "refundAmount" | "grossAmount") => rows.reduce((s, r) => s + (r[k] ?? 0), 0);

  return (
    <Section
      title={t("Sales and refunds by payment method")}
      description={t("Live sales only. Refunds are shown as negative amounts; Net is what the method took in.")}
      actions={
        <div className="flex gap-1" role="group" aria-label={t("Period")}>
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={period === p.id}
              onClick={() => {
                setLoading(true);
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
      }
    >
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
            {loading && !report ? (
              <TableSkeleton rows={3} cols={6} />
            ) : error ? (
              <tr>
                <td colSpan={6} role="alert" className="p-6 text-center text-error">
                  {error}
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-foreground-muted">
                  {t("No live sales in this period.")}
                </td>
              </tr>
            ) : (
              <>
                {rows.map((r) => (
                  <tr key={r.key} className="hover:bg-background-subtle">
                    <td className="p-3.5 font-semibold text-foreground">{r.label}</td>
                    <td className="p-3.5 text-right font-mono">{r.saleCount ?? 0}</td>
                    <td className="p-3.5 text-right font-mono">{formatDkk(r.saleAmount ?? 0)}</td>
                    <td className="p-3.5 text-right font-mono">{r.refundCount ?? 0}</td>
                    <td className={`p-3.5 text-right font-mono ${r.refundAmount ? "text-error" : "text-foreground-muted"}`}>{formatDkk(r.refundAmount ?? 0)}</td>
                    <td className="p-3.5 text-right font-mono font-bold text-foreground">{formatDkk(r.grossAmount)}</td>
                  </tr>
                ))}
                <tr className="bg-background-subtle font-bold">
                  <td className="p-3.5 text-foreground">{t("Total")}</td>
                  <td className="p-3.5 text-right font-mono">{sum("saleCount")}</td>
                  <td className="p-3.5 text-right font-mono">{formatDkk(sum("saleAmount"))}</td>
                  <td className="p-3.5 text-right font-mono">{sum("refundCount")}</td>
                  <td className="p-3.5 text-right font-mono">{formatDkk(sum("refundAmount"))}</td>
                  <td className="p-3.5 text-right font-mono text-foreground">{formatDkk(sum("grossAmount"))}</td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
