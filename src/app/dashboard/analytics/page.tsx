"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDkk, getErrorMessage } from "@/utils/format";
import { addDays, danishDay, monthStart, weekStart } from "@/utils/danishDate";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import type { SalesAnalyticsReport, SalesGroupBy, VatReport } from "@/types/api";

import { useRefreshKey } from "@/components/dashboard/RefreshContext";
import { useT } from "@/i18n";
import { TableSkeleton } from "@/components/ui/primitives";
type Preset = "today" | "yesterday" | "week" | "month" | "lastMonth" | "quarter";
/** Longest period the report API accepts. */
const MAX_RANGE_DAYS = 400;

function presetRange(preset: Preset, today = danishDay()): { from: string; to: string } {
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday":
      return { from: addDays(today, -1), to: addDays(today, -1) };
    case "week":
      return { from: weekStart(today), to: today };
    case "month":
      return { from: monthStart(today), to: today };
    case "lastMonth":
      return { from: monthStart(today, -1), to: addDays(monthStart(today), -1) };
    case "quarter":
      return { from: monthStart(today, -((Number(today.slice(5, 7)) - 1) % 3)), to: today };
  }
}

const PRESETS: { id: Preset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "lastMonth", label: "Last month" },
  { id: "quarter", label: "This quarter" },
];

const GROUPS: { id: SalesGroupBy; label: string; column: string }[] = [
  { id: "product", label: "Products", column: "Product" },
  { id: "category", label: "Categories", column: "Category" },
  { id: "day", label: "Days", column: "Date" },
  { id: "hour", label: "Hours", column: "Hour of day" },
  { id: "staff", label: "Staff", column: "Staff member" },
  { id: "branch", label: "Branches", column: "Branch" },
  { id: "payment", label: "Payments", column: "Payment method" },
];

export default function AnalyticsPage() {
  const { t } = useT();
  const refreshKey = useRefreshKey();
  const [range, setRange] = useState(() => presetRange("month"));
  const [activePreset, setActivePreset] = useState<Preset | "custom">("month");
  const [groupBy, setGroupBy] = useState<SalesGroupBy>("product");
  const [sales, setSales] = useState<SalesAnalyticsReport | null>(null);
  const [vat, setVat] = useState<VatReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [downloading, setDownloading] = useState<"sales" | "vat" | null>(null);

  const rangeDays = Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000) + 1;
  const tooLong = rangeDays > MAX_RANGE_DAYS;
  const invalidRange = range.to < range.from || tooLong;

  useEffect(() => {
    if (invalidRange) return;
    let active = true;
    Promise.all([api.reports.sales({ ...range, groupBy }), api.reports.vat(range)])
      .then(([salesRes, vatRes]) => {
        if (!active) return;
        setSales(salesRes.data);
        setVat(vatRes.data);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        // Figures of another period must not stay on screen under the new dates.
        setSales(null);
        setVat(null);
        setLoadError(getErrorMessage(err, t("Could not load the reports.")));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range, groupBy, invalidRange, refreshKey, t]);

  const startLoading = () => {
    setLoading(true);
    setSales(null);
    setVat(null);
  };

  const choosePreset = (preset: Preset) => {
    if (preset === activePreset) return;
    setActivePreset(preset);
    startLoading();
    setRange(presetRange(preset));
  };

  const setBound = (key: "from" | "to", value: string) => {
    if (!value) return;
    setActivePreset("custom");
    startLoading();
    setRange((r) => ({ ...r, [key]: value }));
  };

  const download = async (kind: "sales" | "vat") => {
    setDownloading(kind);
    try {
      if (kind === "sales") await api.reports.downloadSalesCsv({ ...range, groupBy });
      else await api.reports.downloadVatCsv(range);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Download failed.")) });
    } finally {
      setDownloading(null);
    }
  };

  const group = GROUPS.find((g) => g.id === groupBy)!;
  const isPayment = groupBy === "payment";
  const hasQuantity = groupBy === "product" || groupBy === "category";
  // While another breakdown loads, the previous rows do not fit the new columns.
  const rows = sales && sales.groupBy === groupBy ? sales.rows : null;
  const hiddenRows = rows ? (sales?.rowCount ?? rows.length) - rows.length : 0;
  const totalGross = (hiddenRows > 0 ? sales?.totals.grossAmount : rows?.reduce((s, r) => s + r.grossAmount, 0)) ?? 0;
  const waiting = loading && !invalidRange;
  const figure = (value: string | null) => value ?? (waiting ? "…" : "—");

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Period */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs flex flex-wrap items-end gap-3 text-xs">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("Period presets")}>
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={activePreset === p.id}
              onClick={() => choosePreset(p.id)}
              className={`rounded-lg px-3 py-1.5 font-semibold ${
                activePreset === p.id ? "bg-accent text-white" : "border border-border text-foreground-muted hover:text-foreground"
              }`}
            >
              {t(p.label)}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={activePreset === "custom"}
            onClick={() => setActivePreset("custom")}
            className={`rounded-lg px-3 py-1.5 font-semibold ${
              activePreset === "custom" ? "bg-accent text-white" : "border border-border text-foreground-muted hover:text-foreground"
            }`}
          >
            {t("Custom")}
          </button>
        </div>
        {activePreset === "custom" ? (
        <div className="flex flex-wrap items-end gap-2 ml-auto">
          <div>
            <label htmlFor="an-from" className="block font-semibold text-foreground mb-1">{t("From")}</label>
            <input id="an-from" type="date" value={range.from} onChange={(e) => setBound("from", e.target.value)} className="rounded-xl border border-border bg-background px-3 py-1.5 font-mono" />
          </div>
          <div>
            <label htmlFor="an-to" className="block font-semibold text-foreground mb-1">{t("To")}</label>
            <input id="an-to" type="date" value={range.to} onChange={(e) => setBound("to", e.target.value)} className="rounded-xl border border-border bg-background px-3 py-1.5 font-mono" />
          </div>
          <p className="w-full text-right text-[11px] text-foreground-muted">{t("Up to {days} days per report.", { days: MAX_RANGE_DAYS })}</p>
        </div>
        ) : (
          <p className="ml-auto font-mono text-foreground-muted">
            {range.from === range.to ? range.from : `${range.from} – ${range.to}`}
          </p>
        )}
      </div>

      {invalidRange ? (
        <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs text-error">
          {tooLong ? t("Choose a period of at most {days} days.", { days: MAX_RANGE_DAYS }) : t("The end date must be on or after the start date.")}
        </p>
      ) : null}
      {loadError ? (
        <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs text-error">{loadError}</p>
      ) : null}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5 text-xs">
        {[
          { label: "Turnover incl. VAT", value: sales ? formatDkk(sales.totals.grossAmount) : null },
          { label: "Turnover excl. VAT", value: sales ? formatDkk(sales.totals.netAmount) : null },
          { label: "Sales", value: sales ? String(sales.totals.saleCount) : null },
          { label: "Refund receipts", value: sales ? String(sales.totals.refundCount) : null },
          { label: "Average sale", value: sales ? formatDkk(sales.totals.averageSale) : null },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl border border-border bg-card p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground-muted">{t(k.label)}</p>
            <p className="mt-1 font-mono text-lg font-bold text-foreground">{figure(k.value)}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Sales breakdown */}
        <section className="lg:col-span-2 rounded-2xl border border-border bg-card shadow-xs overflow-hidden" aria-labelledby="sales-title">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3">
            <h2 id="sales-title" className="text-base font-bold text-foreground">{t("Sales by")} {t(group.label).toLowerCase()}</h2>
            <button
              type="button"
              onClick={() => download("sales")}
              disabled={downloading === "sales" || invalidRange}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-accent hover:bg-card-hover disabled:opacity-50"
            >
              {downloading === "sales" ? t("Preparing...") : t("Download CSV")}
            </button>
          </div>
          <div role="tablist" aria-label={t("Group sales by")} className="flex flex-wrap gap-1 px-5 pb-3">
            {GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={groupBy === g.id}
                onClick={() => {
                  setLoading(true);
                  setGroupBy(g.id);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  groupBy === g.id ? "bg-accent-subtle text-accent" : "text-foreground-muted hover:text-foreground"
                }`}
              >
                {t(g.label)}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-y border-border bg-background-subtle text-[11px] font-bold uppercase text-foreground-muted">
                  <th className="p-3">{t(group.column)}</th>
                  {isPayment ? (
                    <>
                      <th className="p-3 text-right">{t("Sales")}</th>
                      <th className="p-3 text-right">{t("Sales amount")}</th>
                      <th className="p-3 text-right">{t("Refunds")}</th>
                      <th className="p-3 text-right">{t("Refund amount")}</th>
                      <th className="p-3 text-right">{t("Net")}</th>
                    </>
                  ) : (
                    <>
                      <th className="p-3 text-right">{t("Receipts")}</th>
                      {hasQuantity ? <th className="p-3 text-right">{t("Units")}</th> : null}
                      <th className="p-3 text-right">{t("Excl. VAT")}</th>
                      <th className="p-3 text-right">{t("VAT")}</th>
                      <th className="p-3 text-right">{t("Incl. VAT")}</th>
                    </>
                  )}
                  <th className="p-3 text-right">{t("Share")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {waiting && !rows ? (
                  <TableSkeleton rows={6} cols={7} />
                ) : !rows || rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-foreground-muted">
                      {loadError ? t("Could not load the reports.") : t("No live sales in this period.")}
                    </td>
                  </tr>
                ) : (
                  rows.map((r) => (
                    <tr key={r.key} className="hover:bg-background-subtle">
                      <td className="p-3 font-semibold text-foreground">{r.label}</td>
                      {isPayment ? (
                        <>
                          <td className="p-3 text-right font-mono">{r.saleCount ?? 0}</td>
                          <td className="p-3 text-right font-mono">{formatDkk(r.saleAmount ?? 0, false)}</td>
                          <td className="p-3 text-right font-mono">{r.refundCount ?? 0}</td>
                          <td className={`p-3 text-right font-mono ${r.refundAmount ? "text-error" : ""}`}>{formatDkk(r.refundAmount ?? 0, false)}</td>
                        </>
                      ) : (
                        <>
                          <td className="p-3 text-right font-mono">{r.transactionCount}</td>
                          {hasQuantity ? <td className="p-3 text-right font-mono">{r.quantity?.toLocaleString("da-DK")}</td> : null}
                          <td className="p-3 text-right font-mono">{formatDkk(r.netAmount ?? 0, false)}</td>
                          <td className="p-3 text-right font-mono">{formatDkk(r.vatAmount ?? 0, false)}</td>
                        </>
                      )}
                      <td className="p-3 text-right font-mono font-bold text-foreground">{formatDkk(r.grossAmount, false)}</td>
                      <td className="p-3 text-right font-mono text-foreground-muted">
                        {totalGross ? `${((r.grossAmount / totalGross) * 100).toLocaleString("da-DK", { maximumFractionDigits: 1 })} %` : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {rows && hiddenRows > 0 ? (
            <p className="border-t border-border p-3 text-[11px] text-foreground-muted">
              {t("Showing the {shown} largest of {total}. Download the CSV for all of them.", { shown: rows.length, total: rows.length + hiddenRows })}
            </p>
          ) : null}
        </section>

        {/* VAT */}
        <section className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4 text-xs" aria-labelledby="vat-title">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 id="vat-title" className="text-base font-bold text-foreground">{t("VAT (moms)")}</h2>
              <p className="text-foreground-muted">{t("Output VAT on live sales, after refunds.")}</p>
            </div>
            <button
              type="button"
              onClick={() => download("vat")}
              disabled={downloading === "vat" || invalidRange}
              className="rounded-lg border border-border px-3 py-1.5 font-semibold text-accent hover:bg-card-hover disabled:opacity-50"
            >
              {downloading === "vat" ? "..." : "CSV"}
            </button>
          </div>
          <div className="rounded-xl border border-accent/30 bg-accent-subtle p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground-muted">{t("Salgsmoms for the period")}</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-foreground" data-testid="vat-total">{figure(vat ? formatDkk(vat.totals.vatAmount) : null)}</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border text-[11px] text-foreground-muted">
                  <th className="py-2">{t("Rate")}</th>
                  <th className="py-2 text-right">{t("Turnover excl. VAT")}</th>
                  <th className="py-2 text-right">{t("VAT")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border font-mono">
                {!vat ? (
                  <tr><td colSpan={3} className="py-3 text-center font-sans text-foreground-muted">{figure(null)}</td></tr>
                ) : vat.rates.length === 0 ? (
                  <tr><td colSpan={3} className="py-3 text-center font-sans text-foreground-muted">{t("No VAT in this period.")}</td></tr>
                ) : (
                  vat.rates.map((r) => (
                    <tr key={r.rate}>
                      <td className="py-2">{r.rate.toLocaleString("da-DK")} %</td>
                      <td className="py-2 text-right">{formatDkk(r.netAmount, false)}</td>
                      <td className="py-2 text-right" title={t("Sales {sales} · refunds {refunds}", { sales: formatDkk(r.salesVat), refunds: formatDkk(r.refundVat) })}>{formatDkk(r.vatAmount, false)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {vat && vat.totals.zeroRatedNet !== 0 ? (
            <p className="text-foreground-muted">{t("VAT-free turnover (0 %):")} <span className="font-mono">{formatDkk(vat.totals.zeroRatedNet)}</span></p>
          ) : null}
          <p className="text-[11px] text-foreground-muted">
            {t("Use the figures as a basis for your VAT return. Purchase VAT (købsmoms) is not tracked in StarPay. Training receipts are excluded.")}
          </p>
        </section>
      </div>
    </div>
  );
}
