"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, formatDkk, getErrorMessage } from "@/utils/format";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import type {
  Branch,
  ConfigAuditLog,
  ElectronicJournalEvent,
  OutboundSyncItem,
  SaftExportRecord,
} from "@/types/api";

export default function CompliancePage() {
  const [tab, setTab] = useState<"saft" | "journal" | "audit" | "sync">("saft");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [exportsList, setExportsList] = useState<SaftExportRecord[]>([]);
  const [journal, setJournal] = useState<ElectronicJournalEvent[]>([]);
  const [auditLogs, setAuditLogs] = useState<ConfigAuditLog[]>([]);
  const [syncQueue, setSyncQueue] = useState<OutboundSyncItem[]>([]);
  const [syncStatusFilter, setSyncStatusFilter] = useState<"pending" | "sent" | "failed">("pending");
  const [journalEventFilter, setJournalEventFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // SAF-T Export Generator Form (static initial date avoids Next.js prerender clock mismatch)
  const [saftBranchId, setSaftBranchId] = useState("");
  const [exportType, setExportType] = useState<"PERIODIC" | "ANNUAL" | "AUDIT">("PERIODIC");
  const [periodStart, setPeriodStart] = useState("2026-01-01");
  const [periodEnd, setPeriodEnd] = useState("2026-12-31");
  const [generating, setGenerating] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [brRes, exRes, jrRes, auRes, syRes] = await Promise.all([
        api.branches.list(),
        api.compliance.listSaftExports(),
        api.compliance.journal({ eventType: journalEventFilter || undefined, limit: 50 }),
        api.compliance.auditLogs(),
        api.compliance.outboundSync({ status: syncStatusFilter, limit: 100 }),
      ]);
      setBranches(brRes.data || []);
      setExportsList(exRes.data || []);
      setJournal(jrRes.data || []);
      setAuditLogs(auRes.data || []);
      setSyncQueue(syRes.data || []);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to load compliance telemetry.") });
    } finally {
      setLoading(false);
    }
  }, [journalEventFilter, syncStatusFilter]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.branches.list(),
      api.compliance.listSaftExports(),
      api.compliance.journal({ eventType: journalEventFilter || undefined, limit: 50 }),
      api.compliance.auditLogs(),
      api.compliance.outboundSync({ status: syncStatusFilter, limit: 100 }),
    ])
      .then(([brRes, exRes, jrRes, auRes, syRes]) => {
        if (!active) return;
        setBranches(brRes.data || []);
        setExportsList(exRes.data || []);
        setJournal(jrRes.data || []);
        setAuditLogs(auRes.data || []);
        setSyncQueue(syRes.data || []);
      })
      .catch((err: unknown) => {
        if (active) {
          setToast({ type: "error", message: getErrorMessage(err, "Failed to load compliance telemetry.") });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [journalEventFilter, syncStatusFilter]);

  const handleGenerateSaft = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await api.compliance.generateSaftExport({
        branchId: saftBranchId || null,
        exportType,
        periodStart: `${periodStart}T00:00:00.000Z`,
        periodEnd: `${periodEnd}T23:59:59.000Z`,
      });
      setToast({
        type: "success",
        message: `SAF-T ${res.data.exportType} export generated (${res.data.summaryJson.transactionCount} receipts).`,
      });
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "SAF-T export failed.") });
    } finally {
      setGenerating(false);
    }
  };

  const handleAckAllPending = async () => {
    const ids = syncQueue.map((item) => item.id);
    if (ids.length === 0) return;
    try {
      const res = await api.compliance.ackOutboundSync(ids);
      setToast({
        type: "success",
        message: `Acknowledged ${res.data.acknowledgedCount} outbound sync event(s).`,
      });
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Ack failed.") });
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Section Switcher */}
      <div className="inline-flex flex-wrap rounded-xl border border-border bg-card p-1">
        {[
          { id: "saft", label: `SAF-T Exports (${exportsList.length})` },
          { id: "journal", label: `Electronic Journal (${journal.length})` },
          { id: "audit", label: `Config Audit Logs (${auditLogs.length})` },
          { id: "sync", label: `Outbound Sync Queue (${syncQueue.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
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
          Loading SAF-T compliance &amp; journal logs...
        </div>
      ) : tab === "saft" ? (
        <div className="space-y-5">
          {/* SAF-T Export Generator */}
          <form
            onSubmit={handleGenerateSaft}
            className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4 text-xs"
          >
            <div>
              <h2 className="text-base font-bold text-foreground">Generate Danish SAF-T Export</h2>
              <p className="text-foreground-muted">
                Aggregates live POS sales &amp; VAT over a date window and seals the summary with a SHA-256 `fileHash`.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
              <div>
                <label className="block font-semibold text-foreground mb-1">Branch</label>
                <select
                  value={saftBranchId}
                  onChange={(e) => setSaftBranchId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                >
                  <option value="">All Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">Export Type</label>
                <select
                  value={exportType}
                  onChange={(e) => setExportType(e.target.value as "PERIODIC" | "ANNUAL" | "AUDIT")}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                >
                  <option value="PERIODIC">PERIODIC</option>
                  <option value="ANNUAL">ANNUAL</option>
                  <option value="AUDIT">AUDIT</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">Period Start</label>
                <input
                  type="date"
                  required
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">Period End</label>
                <input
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
                {generating ? "Generating..." : "Generate SAF-T Export"}
              </button>
            </div>
          </form>

          {/* SAF-T Export History */}
          <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase text-foreground-muted">
                    <th className="p-3.5">Generated</th>
                    <th className="p-3.5">Type / Version</th>
                    <th className="p-3.5">Period</th>
                    <th className="p-3.5">Receipts</th>
                    <th className="p-3.5">Net / VAT / Gross</th>
                    <th className="p-3.5">SHA-256 Hash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {exportsList.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-foreground-muted">
                        No SAF-T exports generated yet.
                      </td>
                    </tr>
                  ) : (
                    exportsList.map((ex) => (
                      <tr key={ex.id} className="hover:bg-background-subtle">
                        <td className="p-3.5 text-foreground-muted">{formatDateTime(ex.generatedAt)}</td>
                        <td className="p-3.5 font-mono font-bold text-foreground">
                          {ex.exportType} (v{ex.saftVersion})
                        </td>
                        <td className="p-3.5 font-mono text-foreground-muted">
                          {ex.periodStart.slice(0, 10)} → {ex.periodEnd.slice(0, 10)}
                        </td>
                        <td className="p-3.5 font-mono">{ex.summaryJson.transactionCount}</td>
                        <td className="p-3.5 font-mono">
                          {formatDkk(ex.summaryJson.netAmount)} / {formatDkk(ex.summaryJson.vatAmount)} /{" "}
                          <strong className="text-foreground">{formatDkk(ex.summaryJson.grossAmount)}</strong>
                        </td>
                        <td className="p-3.5 font-mono text-[11px] text-foreground-muted">
                          {ex.fileHash.slice(0, 16)}…
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === "journal" ? (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-foreground">Immutable Electronic Journal</h3>
            <select
              value={journalEventFilter}
              onChange={(e) => setJournalEventFilter(e.target.value)}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold"
            >
              <option value="">All Event Types</option>
              <option value="SALE">SALE</option>
              <option value="REFUND">REFUND</option>
              <option value="TRAINING_SALE">TRAINING_SALE</option>
              <option value="SHIFT_OPEN">SHIFT_OPEN</option>
              <option value="SHIFT_CLOSE">SHIFT_CLOSE</option>
              <option value="STAFF_LOGIN">STAFF_LOGIN</option>
              <option value="STAFF_LOGOUT">STAFF_LOGOUT</option>
            </select>
          </div>
          <div className="divide-y divide-border">
            {journal.length === 0 ? (
              <div className="p-8 text-center text-xs text-foreground-muted">No journal events found.</div>
            ) : (
              journal.map((ev) => (
                <div key={ev.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-accent-subtle px-2 py-0.5 font-mono text-[10px] font-bold text-accent">
                        {ev.eventType}
                      </span>
                      <span className="font-mono text-foreground-muted">#{ev.id}</span>
                      <span className="text-foreground-subtle">{formatDateTime(ev.eventDatetime)}</span>
                    </div>
                    <pre className="font-mono text-[11px] text-foreground-muted whitespace-pre-wrap break-all">
                      {ev.data}
                    </pre>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : tab === "audit" ? (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden divide-y divide-border">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-foreground-muted">No configuration audit entries yet.</div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-4 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-background-subtle border border-border px-2 py-0.5 font-mono font-bold text-foreground uppercase">
                      {log.entityType}:{log.action}
                    </span>
                    <span className="font-mono text-foreground-muted">{log.entityId}</span>
                  </div>
                  <span className="text-foreground-subtle">{formatDateTime(log.createdAt)}</span>
                </div>
                {log.newValues && (
                  <div className="rounded-lg bg-background-subtle p-2 font-mono text-[11px] text-foreground-muted truncate">
                    {log.newValues}
                  </div>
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
                value={syncStatusFilter}
                onChange={(e) => setSyncStatusFilter(e.target.value as "pending" | "sent" | "failed")}
                className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold"
              >
                <option value="pending">Pending</option>
                <option value="sent">Sent</option>
                <option value="failed">Failed</option>
              </select>
              <span className="text-xs text-foreground-muted">{syncQueue.length} event(s)</span>
            </div>

            {syncStatusFilter === "pending" && syncQueue.length > 0 && (
              <button
                type="button"
                onClick={handleAckAllPending}
                className="rounded-xl bg-accent px-4 py-1.5 text-xs font-semibold text-white"
              >
                Acknowledge All ({syncQueue.length})
              </button>
            )}
          </div>

          <div className="divide-y divide-border">
            {syncQueue.length === 0 ? (
              <div className="p-8 text-center text-xs text-foreground-muted">
                No {syncStatusFilter} outbound sync events.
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
                    {item.status}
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
