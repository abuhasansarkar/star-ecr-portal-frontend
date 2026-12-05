"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, formatDkk, getErrorMessage } from "@/utils/format";
import { printHtml } from "@/utils/print";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ModalDrawer from "@/components/ui/ModalDrawer";
import type { CashRegisterReport, PosRegister, ZReportVerifyResult } from "@/types/api";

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
  const paymentsTotal = report.paymentBreakdown.reduce((sum, p) => sum + p.amount, 0);
  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Receipts" value={String(report.transactionCount)} hint={`${report.saleCount} sales · ${report.refundCount} refunds`} />
        <Stat label="Gross sales" value={formatDkk(report.grossSales)} />
        <Stat label="Refunds" value={formatDkk(report.refunds)} />
        <Stat label="Amount due" value={formatDkk(report.amountDue)} hint={`Incl. cash rounding ${formatDkk(report.rounding)}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-border">
          <table className="w-full text-left">
            <caption className="bg-background-subtle p-2.5 text-left text-[11px] font-bold uppercase text-foreground-muted">VAT (moms) by rate</caption>
            <thead>
              <tr className="border-y border-border text-[11px] text-foreground-muted">
                <th className="p-2.5">Rate</th>
                <th className="p-2.5 text-right">Net</th>
                <th className="p-2.5 text-right">VAT</th>
                <th className="p-2.5 text-right">Gross</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono">
              {report.vatBreakdown.length === 0 ? (
                <tr><td colSpan={4} className="p-3 text-center font-sans text-foreground-muted">No sales in this period.</td></tr>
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
                <td className="p-2.5 font-sans">Total</td>
                <td className="p-2.5 text-right">{formatDkk(report.netAmount, false)}</td>
                <td className="p-2.5 text-right">{formatDkk(report.vatAmount, false)}</td>
                <td className="p-2.5 text-right">{formatDkk(report.grossAmount, false)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="overflow-hidden rounded-xl border border-border">
          <table className="w-full text-left">
            <caption className="bg-background-subtle p-2.5 text-left text-[11px] font-bold uppercase text-foreground-muted">Payments by method</caption>
            <thead>
              <tr className="border-y border-border text-[11px] text-foreground-muted">
                <th className="p-2.5">Method</th>
                <th className="p-2.5 text-right">Count</th>
                <th className="p-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.paymentBreakdown.length === 0 ? (
                <tr><td colSpan={3} className="p-3 text-center text-foreground-muted">No payments in this period.</td></tr>
              ) : (
                report.paymentBreakdown.map((p) => (
                  <tr key={p.code}>
                    <td className="p-2.5">
                      <span className="font-semibold text-foreground">{p.description || p.code}</span>{" "}
                      <span className="font-mono text-[11px] text-foreground-muted">{p.code}{p.isDigital ? " · digital" : ""}</span>
                    </td>
                    <td className="p-2.5 text-right font-mono">{p.count}</td>
                    <td className="p-2.5 text-right font-mono">{formatDkk(p.amount, false)}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="border-t border-border font-bold">
                <td className="p-2.5" colSpan={2}>Total</td>
                <td className="p-2.5 text-right font-mono">{formatDkk(paymentsTotal, false)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Grand total sales" value={formatDkk(report.grandTotalSales)} hint="Cumulative since the first Z-report" />
        <Stat label="Grand total refunds" value={formatDkk(report.grandTotalRefunds)} />
        <Stat label="Grand total (net)" value={formatDkk(report.grandTotal)} />
      </div>

      {report.trainingCount > 0 ? (
        <p className="rounded-xl border border-border bg-background-subtle p-3 text-foreground-muted">
          {report.trainingCount} training receipt(s) totalling {formatDkk(report.trainingGross)} are listed separately and are not part of the totals.
        </p>
      ) : null}
    </div>
  );
}

export default function ReportsPage() {
  const [registers, setRegisters] = useState<PosRegister[]>([]);
  const [scope, setScope] = useState<string>(WEB_SCOPE);
  const [xReport, setXReport] = useState<CashRegisterReport | null>(null);
  const [history, setHistory] = useState<CashRegisterReport[]>([]);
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
    Promise.all([api.reports.x(scope), api.reports.listZ({ deviceId: scope, limit: 50 })])
      .then(([xRes, zRes]) => {
        if (!active) return;
        setXReport(xRes.data);
        setHistory(zRes.data.items);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (active) setLoadError(getErrorMessage(err, "Could not load the reports."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scope, reloadKey]);

  const handleCloseDay = async () => {
    setClosing(true);
    try {
      const res = await api.reports.createZ(scope === WEB_SCOPE ? null : scope);
      setConfirmOpen(false);
      setToast({ type: "success", message: `Z-report no. ${res.data.zNumber} closed (${res.data.transactionCount} receipts).` });
      setSelected(res.data);
      setVerifyResult(null);
      reload();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Could not close the day.") });
    } finally {
      setClosing(false);
    }
  };

  const handlePrint = async (key: string, load: () => Promise<string>) => {
    setPrinting(key);
    try {
      await printHtml(await load(), "Report");
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Could not print the report.") });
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
      setToast({ type: "error", message: getErrorMessage(err, "Verification failed.") });
    } finally {
      setVerifying(false);
    }
  };

  const scopeLabel =
    scope === WEB_SCOPE
      ? "Portal web terminal"
      : (() => {
          const r = registers.find((reg) => reg.id === scope);
          return r ? `${r.terminalId} (${r.name})` : "Register";
        })();

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-foreground-muted max-w-2xl">
            The X-report is a live preview of the current period. Closing the day creates a numbered Z-report that can never be changed or deleted,
            is chained to the previous one with a hash and is recorded in the electronic journal.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2 text-xs">
          <div>
            <label htmlFor="report-scope" className="block font-semibold text-foreground mb-1">Register</label>
            <select
              id="report-scope"
              value={scope}
              onChange={(e) => {
                setScope(e.target.value);
                setLoading(true);
                setXReport(null);
                setHistory([]);
                setVerifyResult(null);
              }}
              className="rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value={WEB_SCOPE}>Portal web terminal</option>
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
            {verifying ? "Verifying..." : "Verify Z-report chain"}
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
            ? `Z-report chain intact: ${verifyResult.checkedReports} report(s) checked.`
            : `Z-report chain BROKEN at Z no. ${verifyResult.brokenAt?.zNumber}: ${verifyResult.brokenAt?.reason}. Possible tampering, contact support.`}
        </div>
      ) : null}

      {loadError ? (
        <div role="alert" className="rounded-2xl border border-error/30 bg-error-subtle p-5 text-xs text-error">
          {loadError}{" "}
          <button type="button" onClick={reload} className="font-semibold underline">
            Try again
          </button>
        </div>
      ) : null}

      {/* Live X-report */}
      <section className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4" aria-labelledby="x-report-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="x-report-title" className="text-base font-bold text-foreground">
              X-report · {scopeLabel}
            </h2>
            <p className="text-xs text-foreground-muted">
              {xReport
                ? `Since ${xReport.periodStart ? formatDateTime(xReport.periodStart) : "the first sale"} · next Z-report will be no. ${xReport.zNumber}${
                    xReport.fromReceiptNumber ? ` · receipts ${xReport.fromReceiptNumber}–${xReport.toReceiptNumber}` : ""
                  }`
                : "Not closed yet."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={reload}
              disabled={loading}
              className="rounded-xl border border-border px-3 py-2 font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
            >
              Refresh
            </button>
            <button
              type="button"
              onClick={() => handlePrint("x", () => api.reports.xHtml(scope))}
              disabled={!xReport || printing === "x"}
              className="rounded-xl border border-border px-3 py-2 font-semibold text-accent hover:bg-card-hover disabled:opacity-50"
            >
              {printing === "x" ? "Preparing..." : "Print X-report"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              disabled={!xReport || loading}
              className="rounded-xl bg-accent px-4 py-2 font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
            >
              Close day (Z-report)
            </button>
          </div>
        </div>
        {loading && !xReport ? (
          <p className="p-8 text-center text-xs text-foreground-muted">Loading X-report...</p>
        ) : xReport ? (
          <ReportBreakdown report={xReport} />
        ) : null}
      </section>

      {/* Z-report history */}
      <section className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden" aria-labelledby="z-history-title">
        <div className="p-5 pb-3">
          <h2 id="z-history-title" className="text-base font-bold text-foreground">Z-report history · {scopeLabel}</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-y border-border bg-background-subtle text-[11px] font-bold uppercase text-foreground-muted">
                <th className="p-3.5">Z no.</th>
                <th className="p-3.5">Closed</th>
                <th className="p-3.5">Receipts</th>
                <th className="p-3.5 text-right">Amount due</th>
                <th className="p-3.5 text-right">VAT</th>
                <th className="p-3.5 text-right">Grand total</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-foreground-muted">
                    {loading ? "Loading..." : "No Z-reports for this register yet. Close the day to create the first one."}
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
                        View
                      </button>{" "}
                      <button
                        type="button"
                        onClick={() => z.id && handlePrint(z.id, () => api.reports.zHtml(z.id as string))}
                        disabled={!z.id || printing === z.id}
                        aria-label={`Print Z-report ${z.zNumber}`}
                        className="rounded-lg border border-border px-3 py-1 font-semibold text-accent hover:bg-card-hover disabled:opacity-50"
                      >
                        {printing === z.id ? "..." : "Print"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => !closing && setConfirmOpen(false)}
        onConfirm={handleCloseDay}
        isBusy={closing}
        title={`Close the day for ${scopeLabel}?`}
        description={
          xReport
            ? `This creates Z-report no. ${xReport.zNumber} with ${xReport.transactionCount} receipt(s) and an amount due of ${formatDkk(
                xReport.amountDue
              )}. A Z-report is permanent and cannot be undone. Sales after this moment go into the next report.`
            : "This creates a permanent Z-report."
        }
        confirmLabel="Close day"
      />

      <ModalDrawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Z-report no. ${selected.zNumber}` : "Z-report"}
        subtitle={selected ? `${selected.scopeLabel ?? scopeLabel} · closed ${formatDateTime(selected.periodEnd)}` : undefined}
        size="xl"
        footer={
          selected?.id ? (
            <button
              type="button"
              onClick={() => handlePrint(selected.id as string, () => api.reports.zHtml(selected.id as string))}
              disabled={printing === selected.id}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
            >
              {printing === selected.id ? "Preparing..." : "Print Z-report"}
            </button>
          ) : undefined
        }
      >
        {selected ? (
          <div className="space-y-4">
            <p className="text-xs text-foreground-muted">
              Period {selected.periodStart ? formatDateTime(selected.periodStart) : "start of trading"} → {formatDateTime(selected.periodEnd)}
            </p>
            <ReportBreakdown report={selected} />
            <div className="rounded-xl border border-border bg-background-subtle p-3 text-[11px]">
              <p className="font-semibold text-foreground">Integrity hash</p>
              <p className="break-all font-mono text-foreground-muted">{selected.hash}</p>
              <p className="mt-1 font-semibold text-foreground">Previous hash</p>
              <p className="break-all font-mono text-foreground-muted">{selected.prevHash}</p>
            </div>
          </div>
        ) : null}
      </ModalDrawer>
    </div>
  );
}
