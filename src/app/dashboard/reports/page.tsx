"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, formatDkk, getErrorMessage } from "@/utils/format";
import { printHtml } from "@/utils/print";
import Pagination from "@/components/ui/Pagination";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ModalDrawer from "@/components/ui/ModalDrawer";
import type { CashRegisterReport, PosRegister, ZReportVerifyResult } from "@/types/api";

import { useRefreshKey } from "@/components/dashboard/RefreshContext";
import { usePermissions } from "@/context/AuthContext";
import { useT } from "@/i18n";
import { CardSkeleton, TableSkeleton } from "@/components/ui/primitives";
const WEB_SCOPE = "web";

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-foreground-muted">{label}</p>
      <p className="mt-1 font-mono text-base font-bold text-foreground">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-foreground-muted">{hint}</p> : null}
    </div>
  );
}

/** Totals, VAT and payment tables shared by the live X-report and a stored Z-report. */
function ReportBreakdown({ report }: { report: CashRegisterReport }) {
  const { t } = useT();
  const paymentsTotal = report.paymentBreakdown.reduce((sum, p) => sum + p.amount, 0);
  // Reports closed before the split was recorded only have the net per method.
  const hasSplit = report.paymentBreakdown.length > 0 && report.paymentBreakdown.every((p) => p.saleAmount != null && p.refundAmount != null);
  const splitTotal = (k: "saleAmount" | "refundAmount") => report.paymentBreakdown.reduce((sum, p) => sum + (p[k] ?? 0), 0);
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Receipts")} value={String(report.transactionCount)} hint={t("{sales} sales · {refunds} refunds", { sales: report.saleCount, refunds: report.refundCount })} />
        <Stat label={t("Gross sales")} value={formatDkk(report.grossSales)} />
        <Stat label={t("Refunds")} value={formatDkk(report.refunds)} />
        <Stat label={t("Amount due")} value={formatDkk(report.amountDue)} hint={t("Incl. cash rounding {amount}", { amount: formatDkk(report.rounding) })} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left">
            <caption className="bg-background-subtle p-2.5 text-left text-[11px] font-bold uppercase text-foreground-muted">{t("VAT (moms) by rate")}</caption>
            <thead>
              <tr className="border-y border-border text-[11px] text-foreground-muted">
                <th className="p-2.5">{t("Rate")}</th>
                <th className="p-2.5 text-right">{t("Net")}</th>
                <th className="p-2.5 text-right">{t("VAT")}</th>
                <th className="p-2.5 text-right">{t("Gross")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {report.vatBreakdown.length === 0 ? (
                <tr><td colSpan={4} className="p-3 text-center font-sans text-foreground-muted">{t("No sales in this period.")}</td></tr>
              ) : (
                report.vatBreakdown.map((v) => (
                  <tr key={v.rate}>
                    <td className="p-2.5">{v.rate.toLocaleString("da-DK")} %</td>
                    <td className="p-2.5 text-right">{formatDkk(v.net, false)}</td>
                    <td className="p-2.5 text-right">{formatDkk(v.vat, false)}</td>
                    <td className="p-2.5 text-right">{formatDkk(v.gross, false)}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t border-border font-mono font-bold">
                <td className="p-2.5 font-sans">{t("Total")}</td>
                <td className="p-2.5 text-right">{formatDkk(report.netAmount, false)}</td>
                <td className="p-2.5 text-right">{formatDkk(report.vatAmount, false)}</td>
                <td className="p-2.5 text-right">{formatDkk(report.grossAmount, false)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left">
            <caption className="bg-background-subtle p-2.5 text-left text-[11px] font-bold uppercase text-foreground-muted">{t("Payments by method")}</caption>
            <thead>
              <tr className="border-y border-border text-[11px] text-foreground-muted">
                <th className="p-2.5">{t("Method")}</th>
                <th className="p-2.5 text-right">{t("Count")}</th>
                {hasSplit ? <th className="p-2.5 text-right">{t("Sales")}</th> : null}
                {hasSplit ? <th className="p-2.5 text-right">{t("Refunds")}</th> : null}
                <th className="p-2.5 text-right">{hasSplit ? t("Net") : t("Amount")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.paymentBreakdown.length === 0 ? (
                <tr><td colSpan={hasSplit ? 5 : 3} className="p-3 text-center text-foreground-muted">{t("No payments in this period.")}</td></tr>
              ) : (
                report.paymentBreakdown.map((p) => (
                  <tr key={p.code}>
                    <td className="p-2.5">
                      <span className="font-semibold text-foreground">{p.description || p.code}</span>{" "}
                      <span className="font-mono text-[11px] text-foreground-muted">{p.code}{p.isDigital ? t(" · digital") : ""}</span>
                    </td>
                    <td className="p-2.5 text-right font-mono" title={hasSplit ? t("{sales} sales · {refunds} refunds", { sales: p.saleCount ?? 0, refunds: p.refundCount ?? 0 }) : undefined}>{p.count}</td>
                    {hasSplit ? <td className="p-2.5 text-right font-mono">{formatDkk(p.saleAmount ?? 0, false)}</td> : null}
                    {hasSplit ? <td className={`p-2.5 text-right font-mono ${p.refundAmount ? "text-error" : ""}`}>{formatDkk(p.refundAmount ?? 0, false)}</td> : null}
                    <td className="p-2.5 text-right font-mono">{formatDkk(p.amount, false)}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t border-border font-bold">
                <td className="p-2.5" colSpan={2}>{t("Total")}</td>
                {hasSplit ? <td className="p-2.5 text-right font-mono">{formatDkk(splitTotal("saleAmount"), false)}</td> : null}
                {hasSplit ? <td className="p-2.5 text-right font-mono">{formatDkk(splitTotal("refundAmount"), false)}</td> : null}
                <td className="p-2.5 text-right font-mono">{formatDkk(paymentsTotal, false)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label={t("Grand total sales")} value={formatDkk(report.grandTotalSales)} hint={t("Cumulative since the first Z-report")} />
        <Stat label={t("Grand total refunds")} value={formatDkk(report.grandTotalRefunds)} />
        <Stat label={t("Grand total (net)")} value={formatDkk(report.grandTotal)} />
      </div>

      {report.trainingCount > 0 ? (
        <p className="rounded-xl border border-border bg-background-subtle p-3 text-foreground-muted">
          {t("{count} training receipts ({amount}) are listed separately and are not part of the totals.", { count: report.trainingCount, amount: formatDkk(report.trainingGross) })}
        </p>
      ) : null}
    </div>
  );
}

export default function ReportsPage() {
  const { t } = useT();
  const can = usePermissions();
  const refreshKey = useRefreshKey();
  const [registers, setRegisters] = useState<PosRegister[]>([]);
  const [scope, setScope] = useState<string>(WEB_SCOPE);
  const [xReport, setXReport] = useState<CashRegisterReport | null>(null);
  const [history, setHistory] = useState<CashRegisterReport[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historySize, setHistorySize] = useState(25);
  const [historyPaging, setHistoryPaging] = useState<{ page: number; total: number; totalPages: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [printing, setPrinting] = useState<string | null>(null);
  const [selected, setSelected] = useState<CashRegisterReport | null>(null);
  const [verifyResult, setVerifyResult] = useState<ZReportVerifyResult | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  // "Go to Z-Report" from the product tax dialog links here with ?scope=<register id or "web">.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("scope");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the URL after hydration
    if (wanted) setScope(wanted);
  }, []);

  /** Re-fetches the X-report and Z history for the current scope. */
  const reload = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    api.registers
      .syncStatus()
      .then((res) => setRegisters(res.data.registers ?? []))
      .catch(() => setRegisters([]));
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([api.reports.x(scope), api.reports.listZ({ deviceId: scope, page: historyPage, limit: historySize })])
      .then(([xRes, zRes]) => {
        if (!active) return;
        setXReport(xRes.data);
        setHistory(zRes.data.items);
        setHistoryPaging(zRes.data.pagination);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (active) setLoadError(getErrorMessage(err, t("Could not load the reports.")));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scope, historyPage, historySize, reloadKey, refreshKey, t]);

  const handleCloseDay = async () => {
    setClosing(true);
    try {
      const res = await api.reports.createZ(scope === WEB_SCOPE ? null : scope);
      setConfirmOpen(false);
      setToast({ type: "success", message: t("Z-report no. {zNumber} closed ({transactionCount} receipts).", { zNumber: res.data.zNumber, transactionCount: res.data.transactionCount }) });
      setSelected(res.data);
      setVerifyResult(null);
      reload();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not close the day.")) });
    } finally {
      setClosing(false);
    }
  };

  const handlePrint = async (key: string, load: () => Promise<string>) => {
    setPrinting(key);
    try {
      await printHtml(await load(), t("Report"));
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not print the report.")) });
    } finally {
      setPrinting(null);
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const res = await api.reports.verify();
      setVerifyResult(res.data);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Verification failed.")) });
    } finally {
      setVerifying(false);
    }
  };

  const scopeLabel =
    scope === WEB_SCOPE
      ? t("Portal web terminal")
      : (() => {
          const r = registers.find((reg) => reg.id === scope);
          return r ? `${r.terminalId} (${r.name})` : t("Register");
        })();

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-foreground-muted max-w-2xl">
            {t("The X-report is a live preview of the current period. Closing the day creates a numbered Z-report that can never be changed or deleted, is chained to the previous one with a hash and is recorded in the electronic journal.")}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2 text-xs">
          <div>
            <label htmlFor="report-scope" className="block font-semibold text-foreground mb-1">{t("Register")}</label>
            <select
              id="report-scope"
              value={scope}
              onChange={(e) => {
                setScope(e.target.value);
                setLoading(true);
                setXReport(null);
                setHistory([]);
                setHistoryPage(1);
                setHistoryPaging(null);
                setVerifyResult(null);
              }}
              className="rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value={WEB_SCOPE}>{t("Portal web terminal")}</option>
              {registers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.terminalId} ({r.name})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying}
            className="rounded-xl border border-border px-3 py-2 font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
          >
            {verifying ? t("Verifying...") : t("Verify Z-report chain")}
          </button>
        </div>
      </div>

      {verifyResult ? (
        <div
          role="status"
          className={`rounded-xl border p-3 text-xs ${
            verifyResult.valid ? "border-success/40 bg-success-subtle text-success-foreground" : "border-error/30 bg-error-subtle text-error"
          }`}
        >
          {verifyResult.valid
            ? t("Z-report chain intact: {checkedReports} report(s) checked.", { checkedReports: verifyResult.checkedReports })
            : t("Z-report chain BROKEN at Z no. {zNumber}: {reason}. Possible tampering, contact support.", { zNumber: verifyResult.brokenAt?.zNumber, reason: verifyResult.brokenAt?.reason })}
        </div>
      ) : null}

      {loadError ? (
        <div role="alert" className="rounded-2xl border border-error/30 bg-error-subtle p-5 text-xs text-error">
          {loadError}{" "}
          <button type="button" onClick={reload} className="font-semibold underline">
            {t("Try again")}
          </button>
        </div>
      ) : null}

      {/* Live X-report */}
      <section className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4" aria-labelledby="x-report-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="x-report-title" className="text-base font-bold text-foreground">
              {t("X-report ·")} {scopeLabel}
            </h2>
            <p className="text-xs text-foreground-muted">
              {xReport
                ? t("Since {start} · next Z-report will be no. {zNumber}", {
                    start: xReport.periodStart ? formatDateTime(xReport.periodStart) : t("the first sale"),
                    zNumber: xReport.zNumber,
                  }) +
                  (xReport.fromReceiptNumber
                    ? " · " + t("receipts {from}–{to}", { from: xReport.fromReceiptNumber, to: xReport.toReceiptNumber })
                    : "")
                : t("Not closed yet.")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => handlePrint("x", () => api.reports.xHtml(scope))}
              disabled={!xReport || printing === "x"}
              className="rounded-xl border border-border px-3 py-2 font-semibold text-accent hover:bg-card-hover disabled:opacity-50"
            >
              {printing === "x" ? t("Preparing...") : t("Print X-report")}
            </button>
            <button
              type="button"
              hidden={!can.sales}
              onClick={() => setConfirmOpen(true)}
              disabled={!xReport || loading}
              className="rounded-xl bg-accent px-4 py-2 font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
            >
              {t("Close day (Z-report)")}
            </button>
          </div>
        </div>
        {loading && !xReport ? (
          <div className="p-5 pt-0"><CardSkeleton count={2} className="h-24" /></div>
        ) : xReport ? (
          <ReportBreakdown report={xReport} />
        ) : null}
      </section>

      {/* Z-report history */}
      <section className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden" aria-labelledby="z-history-title">
        <div className="p-5 pb-3">
          <h2 id="z-history-title" className="text-base font-bold text-foreground">{t("Z-report history ·")} {scopeLabel}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-y border-border bg-background-subtle text-[11px] font-bold uppercase text-foreground-muted">
                <th className="p-3.5">{t("Z no.")}</th>
                <th className="p-3.5">{t("Closed")}</th>
                <th className="p-3.5">{t("Receipts")}</th>
                <th className="p-3.5 text-right">{t("Amount due")}</th>
                <th className="p-3.5 text-right">{t("VAT")}</th>
                <th className="p-3.5 text-right">{t("Grand total")}</th>
                <th className="p-3.5 text-right">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && history.length === 0 ? (
                <TableSkeleton rows={4} cols={7} />
              ) : history.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-foreground-muted">
                    {t("No Z-reports for this register yet. Close the day to create the first one.")}
                  </td>
                </tr>
              ) : (
                history.map((z) => (
                  <tr key={z.id ?? z.zNumber} className="hover:bg-background-subtle">
                    <td className="p-3.5 font-mono font-bold text-foreground">#{z.zNumber}</td>
                    <td className="p-3.5 text-foreground-muted">{formatDateTime(z.periodEnd)}</td>
                    <td className="p-3.5 font-mono">
                      {z.transactionCount}
                      {z.fromReceiptNumber ? <span className="text-foreground-muted"> ({z.fromReceiptNumber}–{z.toReceiptNumber})</span> : null}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-foreground">{formatDkk(z.amountDue)}</td>
                    <td className="p-3.5 text-right font-mono">{formatDkk(z.vatAmount)}</td>
                    <td className="p-3.5 text-right font-mono">{formatDkk(z.grandTotal)}</td>
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelected(z)}
                        className="rounded-lg border border-border px-3 py-1 font-semibold text-foreground hover:bg-card-hover"
                      >
                        {t("View")}
                      </button>{" "}
                      <button
                        type="button"
                        onClick={() => z.id && handlePrint(z.id, () => api.reports.zHtml(z.id as string))}
                        disabled={!z.id || printing === z.id}
                        aria-label={t("Print Z-report {zNumber}", { zNumber: z.zNumber })}
                        className="rounded-lg border border-border px-3 py-1 font-semibold text-accent hover:bg-card-hover disabled:opacity-50"
                      >
                        {printing === z.id ? "..." : t("Print")}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {historyPaging ? (
          <Pagination
            page={historyPaging.page}
            totalPages={historyPaging.totalPages}
            total={historyPaging.total}
            limit={historySize}
            disabled={loading}
            onPageChange={(p) => {
              setLoading(true);
              setHistoryPage(p);
            }}
            onLimitChange={(n) => {
              setLoading(true);
              setHistorySize(n);
              setHistoryPage(1);
            }}
          />
        ) : null}
      </section>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => !closing && setConfirmOpen(false)}
        onConfirm={handleCloseDay}
        isBusy={closing}
        title={t("Close the day for {scopeLabel}?", { scopeLabel })}
        description={
          xReport
            ? t("This creates Z-report no. {zNumber} with {count} receipt(s) and an amount due of {amount}. A Z-report is permanent and cannot be undone. Sales after this moment go into the next report.", {
                zNumber: xReport.zNumber,
                count: xReport.transactionCount,
                amount: formatDkk(xReport.amountDue),
              })
            : t("This creates a permanent Z-report.")
        }
        confirmLabel={t("Close day")}
      />

      <ModalDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? t("Z-report no. {zNumber}", { zNumber: selected.zNumber }) : "Z-report"}
        subtitle={selected ? t("{scope} · closed {date}", { scope: selected.scopeLabel ?? scopeLabel, date: formatDateTime(selected.periodEnd) }) : undefined}
        size="xl"
        footer={
          selected?.id ? (
            <button
              type="button"
              onClick={() => handlePrint(selected.id as string, () => api.reports.zHtml(selected.id as string))}
              disabled={printing === selected.id}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
            >
              {printing === selected.id ? t("Preparing...") : t("Print Z-report")}
            </button>
          ) : undefined
        }
      >
        {selected ? (
          <div className="space-y-4">
            <p className="text-xs text-foreground-muted">
              {t("Period")} {selected.periodStart ? formatDateTime(selected.periodStart) : t("start of trading")} → {formatDateTime(selected.periodEnd)}
            </p>
            <ReportBreakdown report={selected} />
            <div className="rounded-xl border border-border bg-background-subtle p-3 text-[11px]">
              <p className="font-semibold text-foreground">{t("Integrity hash")}</p>
              <p className="break-all font-mono text-foreground-muted">{selected.hash}</p>
              <p className="mt-1 font-semibold text-foreground">{t("Previous hash")}</p>
              <p className="break-all font-mono text-foreground-muted">{selected.prevHash}</p>
            </div>
          </div>
        ) : null}
      </ModalDrawer>
    </div>
  );
}
