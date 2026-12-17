"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, formatDkk, getErrorMessage } from "@/utils/format";
import { danishDay } from "@/utils/danishDate";
import { createLoader } from "@/utils/loadEach";
import { useRefreshKey } from "@/components/dashboard/RefreshContext";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import type {
  Branch,
  ConfigAuditLog,
  ElectronicJournalEvent,
  JournalVerifyResult,
  OutboundSyncItem,
  SaftExportRecord,
} from "@/types/api";

import SkatRecords from "@/components/compliance/SkatRecords";
import { useT } from "@/i18n";
function validationLabel(status: string) {
  return status === "passed" ? "Check passed" : status === "failed" ? "Check failed" : "Unverified";
}

/** Pretty-prints a JSON string stored by the backend; falls back to the raw text. */
function prettyJson(raw: string | null | undefined): string {
  if (!raw) return "";
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

const firstOfYear = () => `${danishDay().slice(0, 4)}-01-01`;

const EXPORT_TYPES = { PERIODIC: "Period", ANNUAL: "Full year", AUDIT: "For an audit" } as const;
const SYNC_STATUS = { pending: "Pending", sent: "Sent", failed: "Failed" } as const;

export default function CompliancePage() {
  const { t } = useT();
  const refreshKey = useRefreshKey();
  const [tab, setTab] = useState<"saft" | "skat" | "journal" | "audit" | "sync">("saft");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [exportsList, setExportsList] = useState<SaftExportRecord[]>([]);
  const [journal, setJournal] = useState<ElectronicJournalEvent[]>([]);
  const [auditLogs, setAuditLogs] = useState<ConfigAuditLog[]>([]);
  const [syncQueue, setSyncQueue] = useState<OutboundSyncItem[]>([]);
  const [syncStatusFilter, setSyncStatusFilter] = useState<"pending" | "sent" | "failed">("pending");
  const [journalEventFilter, setJournalEventFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [verifyResult, setVerifyResult] = useState<JournalVerifyResult | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // SAF-T export form, defaulting to year-to-date. Safe to read the clock: PortalShell renders
  // dashboard pages only after mount, so this never runs during prerendering.
  const [saftBranchId, setSaftBranchId] = useState("");
  const [exportType, setExportType] = useState<"PERIODIC" | "ANNUAL" | "AUDIT">("PERIODIC");
  const [periodStart, setPeriodStart] = useState(firstOfYear);
  const [periodEnd, setPeriodEnd] = useState(() => danishDay());
  const [generating, setGenerating] = useState(false);

  const loadAll = useCallback(
    (isActive: () => boolean = () => true) => {
      const load = createLoader(isActive, (err) => setToast({ type: "error", message: getErrorMessage(err, t("Some compliance records could not be loaded.")) }));
      return Promise.all([
        load(api.branches.list(), (res) => setBranches(res.data || [])),
        load(api.compliance.listSaftExports(), (res) => setExportsList(res.data || [])),
        load(api.compliance.journal({ eventType: journalEventFilter || undefined, limit: 50 }), (res) => setJournal(res.data || [])),
        load(api.compliance.auditLogs(), (res) => setAuditLogs(res.data || [])),
        load(api.compliance.outboundSync({ status: syncStatusFilter, limit: 100 }), (res) => setSyncQueue(res.data || [])),
      ]);
    },
    [journalEventFilter, syncStatusFilter, t]
  );

  useEffect(() => {
    let active = true;
    loadAll(() => active).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [loadAll, refreshKey]);

  const handleVerifyJournal = async () => {
    setVerifying(true);
    try {
      const res = await api.compliance.verifyJournal();
      setVerifyResult(res.data);
      setToast(
        res.data.valid
          ? { type: "success", message: t("Journal chain intact: {checkedEvents} event(s) verified.", { checkedEvents: res.data.checkedEvents }) }
          : { type: "error", message: t("Journal chain BROKEN at event #{id}: {reason}.", { id: res.data.brokenAt?.id, reason: res.data.brokenAt?.reason }) }
      );
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Journal verification failed.")) });
    } finally {
      setVerifying(false);
    }
  };

  const handleDownloadSaft = async (id: string) => {
    setDownloadingId(id);
    try {
      await api.compliance.downloadSaftExport(id);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Download failed.")) });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleGenerateSaft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (periodEnd < periodStart) {
      setToast({ type: "error", message: t("Period end must be on or after period start.") });
      return;
    }
    setGenerating(true);
    try {
      const res = await api.compliance.generateSaftExport({
        branchId: saftBranchId || null,
        exportType,
        // Whole days; the server reads them as Danish days.
        periodStart,
        periodEnd,
      });
      setToast({
        type: res.data.summaryJson.warnings?.length ? "error" : "success",
        message: res.data.summaryJson.warnings?.length
          ? t("SAF-T generated with warnings. Review the export before sharing it.")
          : t("SAF-T {exportType} export generated ({transactionCount} receipts).", { exportType: t(EXPORT_TYPES[exportType]).toLowerCase(), transactionCount: res.data.summaryJson.transactionCount }),
      });
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("SAF-T export failed.")) });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Section Switcher */}
      <div role="tablist" aria-label={t("Compliance sections")} className="inline-flex flex-wrap rounded-xl border border-border bg-card p-1">
        {[
          { id: "saft", label: t("SAF-T exports ({length})", { length: exportsList.length }) },
          { id: "skat", label: t("Signed till records") },
          { id: "journal", label: t("Electronic Journal ({length})", { length: journal.length }) },
          { id: "audit", label: t("Config Audit Logs ({length})", { length: auditLogs.length }) },
          { id: "sync", label: t("Outbound Sync Queue ({length})", { length: syncQueue.length }) },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id as typeof tab)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              tab === item.id ? "bg-accent text-white shadow-xs" : "text-foreground-muted hover:text-foreground"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center text-xs text-foreground-muted">
          {t("Loading SAF-T exports and journal...")}
        </div>
      ) : tab === "saft" ? (
        <div className="space-y-5">
          {/* SAF-T Export Generator */}
          <form
            onSubmit={handleGenerateSaft}
            className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4 text-xs"
          >
            <div>
              <h2 className="text-base font-bold text-foreground">{t("Generate Danish SAF-T Export")}</h2>
              <p className="text-foreground-muted">
                {t("Collects the live sales and VAT of a period in a SAF-T Cash Register XML file, sealed with a SHA-256 hash. Training receipts are left out.")}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
              <div>
                <label htmlFor="saft-branch" className="block font-semibold text-foreground mb-1">{t("Branch")}</label>
                <select
                  id="saft-branch"
                  value={saftBranchId}
                  onChange={(e) => setSaftBranchId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                >
                  <option value="">{t("All Branches")}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="compliance-export-type" className="block font-semibold text-foreground mb-1">{t("Export Type")}</label>
                <select id="compliance-export-type"
                  value={exportType}
                  onChange={(e) => setExportType(e.target.value as "PERIODIC" | "ANNUAL" | "AUDIT")}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                >
                  <option value="PERIODIC">{t(EXPORT_TYPES.PERIODIC)}</option>
                  <option value="ANNUAL">{t(EXPORT_TYPES.ANNUAL)}</option>
                  <option value="AUDIT">{t(EXPORT_TYPES.AUDIT)}</option>
                </select>
              </div>
              <div>
                <label htmlFor="compliance-period-start" className="block font-semibold text-foreground mb-1">{t("Period Start")}</label>
                <input id="compliance-period-start"
                  type="date"
                  required
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label htmlFor="compliance-period-end" className="block font-semibold text-foreground mb-1">{t("Period End")}</label>
                <input id="compliance-period-end"
                  type="date"
                  required
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={generating}
                className="rounded-xl bg-accent px-4 py-2 font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
              >
                {generating ? t("Generating...") : t("Generate SAF-T Export")}
              </button>
            </div>
          </form>

          {/* SAF-T Export History */}
          <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase text-foreground-muted">
                    <th className="p-3.5">{t("Generated")}</th>
                    <th className="p-3.5">{t("Type / Version")}</th>
                    <th className="p-3.5">{t("Period")}</th>
                    <th className="p-3.5">{t("Receipts")}</th>
                    <th className="p-3.5">{t("Net / VAT / Gross")}</th>
                    <th className="p-3.5">{t("SHA-256 Hash")}</th>
                    <th className="p-3.5 text-right">{t("File")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {exportsList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-foreground-muted">
                        {t("No SAF-T exports generated yet.")}
                      </td>
                    </tr>
                  ) : (
                    exportsList.map((ex) => (
                      <tr key={ex.id} className="hover:bg-background-subtle">
                        <td className="p-3.5 text-foreground-muted">{formatDateTime(ex.generatedAt)}</td>
                        <td className="p-3.5 font-mono font-bold text-foreground">
                          {t(EXPORT_TYPES[ex.exportType as keyof typeof EXPORT_TYPES] ?? ex.exportType)} (v{ex.saftVersion})
                          <div className="mt-1 font-sans text-xs font-medium text-foreground-muted">
                            {ex.summaryJson.validation ? (
                              <>
                                <div>XML · {t(validationLabel(ex.summaryJson.validation.schemaStatus))}</div>
                                <div>{t("Receipt signatures")} · {t(validationLabel(ex.summaryJson.validation.signatureStatus))}</div>
                                <div>{t("Financial reconciliation")} · {t(validationLabel(ex.summaryJson.validation.reconciliationStatus))}</div>
                                <time dateTime={ex.summaryJson.validation.validatedAt}>{formatDateTime(ex.summaryJson.validation.validatedAt)}</time>
                              </>
                            ) : <>{t("Validation")} · {t("Unverified")}</>}
                          </div>
                          {!!ex.summaryJson.warnings?.length && (
                            <ul className="mt-2 min-w-52 list-disc space-y-1 whitespace-normal pl-4 font-sans text-sm font-medium text-amber-800 dark:text-amber-300">
                              {ex.summaryJson.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
                            </ul>
                          )}
                        </td>
                        <td className="p-3.5 font-mono text-foreground-muted">
                          {danishDay(new Date(ex.periodStart))} → {danishDay(new Date(ex.periodEnd))}
                        </td>
                        <td className="p-3.5 font-mono">{ex.summaryJson.transactionCount}</td>
                        <td className="p-3.5 font-mono">
                          {formatDkk(ex.summaryJson.netAmount)} / {formatDkk(ex.summaryJson.vatAmount)} /{" "}
                          <strong className="text-foreground">{formatDkk(ex.summaryJson.grossAmount)}</strong>
                        </td>
                        <td className="p-3.5 font-mono text-[11px] text-foreground-muted" title={ex.fileHash}>
                          {ex.fileHash.slice(0, 16)}…
                        </td>
                        <td className="p-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDownloadSaft(ex.id)}
                            disabled={downloadingId === ex.id}
                            className="rounded-lg border border-border px-3 py-1 font-semibold text-accent hover:bg-card-hover disabled:opacity-50"
                          >
                            {downloadingId === ex.id ? t("Downloading…") : "XML"}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === "skat" ? (
        <SkatRecords />
      ) : tab === "journal" ? (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-foreground">{t("Immutable Electronic Journal")}</h3>
              <p className="text-[11px] text-foreground-muted">
                {t("Append-only, SHA-256 hash-chained. Showing the latest 50 events.")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleVerifyJournal}
              disabled={verifying}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
            >
              {verifying ? t("Verifying chain…") : t("Verify integrity")}
            </button>
            <select
              aria-label={t("Filter by event type")}
              value={journalEventFilter}
              onChange={(e) => setJournalEventFilter(e.target.value)}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold"
            >
              <option value="">{t("All Event Types")}</option>
              <option value="SALE">SALE</option>
              <option value="REFUND">REFUND</option>
              <option value="TRAINING_SALE">TRAINING_SALE</option>
              <option value="SHIFT_OPEN">SHIFT_OPEN</option>
              <option value="SHIFT_CLOSE">SHIFT_CLOSE</option>
              <option value="CASH_IN">CASH_IN</option>
              <option value="CASH_OUT">CASH_OUT</option>
              <option value="STAFF_LOGIN">STAFF_LOGIN</option>
              <option value="STAFF_LOGOUT">STAFF_LOGOUT</option>
              <option value="TRAINING_REFUND">TRAINING_REFUND</option>
              <option value="SAFT_EXPORT">SAFT_EXPORT</option>
              <option value="Z_REPORT">Z_REPORT</option>
              <option value="RECEIPT_COPY">RECEIPT_COPY</option>
              <option value="RECEIPT_EMAIL">RECEIPT_EMAIL</option>
            </select>
            </div>
          </div>
          {verifyResult && (
            <div
              role="status"
              className={`border-b border-border px-5 py-3 text-xs ${
                verifyResult.valid ? "bg-success-subtle text-success-foreground" : "bg-error-subtle text-error-foreground"
              }`}
            >
              <div className="font-bold">
                {verifyResult.valid ? t("Chain intact") : t("Chain broken: possible tampering")}
              </div>
              <div className="mt-0.5 font-mono text-[11px]">
                {t("{count} chained events checked", { count: verifyResult.checkedEvents })}
                {verifyResult.legacyUnchainedEvents > 0 &&
                  ` • ${t("{count} older events from before the chain started", { count: verifyResult.legacyUnchainedEvents })}`}
                {verifyResult.valid && verifyResult.headHash && ` • ${t("latest hash")} ${verifyResult.headHash.slice(0, 16)}…`}
                {!verifyResult.valid && verifyResult.brokenAt &&
                  ` • ${t("event #{id} (no. {seq}): {reason}", { id: verifyResult.brokenAt.id, seq: verifyResult.brokenAt.chainSeq ?? "?", reason: verifyResult.brokenAt.reason })}`}
              </div>
            </div>
          )}
          <div className="divide-y divide-border">
            {journal.length === 0 ? (
              <div className="p-8 text-center text-xs text-foreground-muted">{t("No journal events found.")}</div>
            ) : (
              journal.map((ev) => (
                <div key={ev.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-accent-subtle px-2 py-0.5 font-mono text-[10px] font-bold text-accent">
                        {ev.eventType}
                      </span>
                      <span className="font-mono text-foreground-muted">
                        {ev.chainSeq ? t("no. {seq}", { seq: ev.chainSeq }) : `#${ev.id}`}
                      </span>
                      <span className="text-foreground-subtle">{formatDateTime(ev.eventDatetime)}</span>
                      {ev.hash && (
                        <span className="hidden sm:inline font-mono text-[10px] text-foreground-subtle" title={ev.hash}>
                          {ev.hash.slice(0, 12)}…
                        </span>
                      )}
                    </div>
                    {ev.data && (
                      <pre className="max-h-40 overflow-auto font-mono text-[11px] text-foreground-muted whitespace-pre-wrap break-all">
                        {prettyJson(ev.data)}
                      </pre>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : tab === "audit" ? (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden divide-y divide-border">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-foreground-muted">{t("No configuration audit entries yet.")}</div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-4 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="rounded bg-background-subtle border border-border px-2 py-0.5 font-mono font-bold text-foreground uppercase">
                      {log.entityType}:{log.action}
                    </span>
                    <span className="truncate font-mono text-foreground-muted">{log.entityId}</span>
                  </div>
                  <span className="text-foreground-subtle shrink-0">{formatDateTime(log.changeDatetime)}</span>
                </div>
                {(log.oldValues || log.newValues) && (
                  <details className="rounded-lg bg-background-subtle p-2">
                    <summary className="cursor-pointer text-[11px] font-semibold text-foreground-muted">
                      {t("View change details")}
                    </summary>
                    <div className="mt-2 grid gap-2 md:grid-cols-2">
                      {log.oldValues && (
                        <div>
                          <div className="text-[10px] font-bold uppercase text-foreground-subtle">{t("Before")}</div>
                          <pre className="max-h-56 overflow-auto font-mono text-[11px] text-foreground-muted whitespace-pre-wrap break-all">
                            {prettyJson(log.oldValues)}
                          </pre>
                        </div>
                      )}
                      {log.newValues && (
                        <div>
                          <div className="text-[10px] font-bold uppercase text-foreground-subtle">{t("After")}</div>
                          <pre className="max-h-56 overflow-auto font-mono text-[11px] text-foreground-muted whitespace-pre-wrap break-all">
                            {prettyJson(log.newValues)}
                          </pre>
                        </div>
                      )}
                    </div>
                  </details>
                )}
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <select
                aria-label={t("Filter by sync status")}
                value={syncStatusFilter}
                onChange={(e) => setSyncStatusFilter(e.target.value as "pending" | "sent" | "failed")}
                className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold"
              >
                <option value="pending">{t("Pending")}</option>
                <option value="sent">{t("Sent")}</option>
                <option value="failed">{t("Failed")}</option>
              </select>
              <span className="text-xs text-foreground-muted">{t("{count} events", { count: syncQueue.length })}</span>
            </div>

          </div>

          <div className="divide-y divide-border">
            {syncQueue.length === 0 ? (
              <div className="p-8 text-center text-xs text-foreground-muted">
                {t("No records with this status.")}
              </div>
            ) : (
              syncQueue.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-mono font-bold text-foreground">
                      #{item.id} • {item.entityType} ({item.operation})
                    </div>
                    <div className="font-mono text-[11px] text-foreground-muted truncate max-w-2xl">
                      {item.payload}
                    </div>
                  </div>
                  <span className="rounded-full bg-background-subtle border border-border px-2.5 py-0.5 text-[10px] font-bold uppercase shrink-0">
                    {t(SYNC_STATUS[item.status as keyof typeof SYNC_STATUS] ?? item.status)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
