"use client";

import React, { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, getErrorMessage } from "@/utils/format";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import type { AuditLogFacets, AuditLogFilters, ConfigAuditLog } from "@/types/api";
import { useRefreshKey } from "@/components/dashboard/RefreshContext";
import { ACTION_LABELS, AREA_LABELS, auditDiff, humanize, type DiffRow } from "@/utils/auditDiff";
import { useT } from "@/i18n";

const PAGE_SIZE = 50;
const EMPTY: Required<AuditLogFilters> = { entityType: "", actorUserId: "", from: "", to: "", search: "" };

/** Only the filters that are set, so the URL stays short. */
const activeFilters = (f: AuditLogFilters): AuditLogFilters =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v === "string" && v.trim() !== "")) as AuditLogFilters;

/** One field: old value struck through → new value. */
function DiffLine({ row }: { row: DiffRow }) {
  return (
    <div className="grid grid-cols-[minmax(5rem,auto)_1fr] gap-2">
      <dt className="font-semibold text-foreground-muted">{row.field}</dt>
      <dd className="break-all">
        {row.before !== "" && <span className="text-error line-through decoration-error/40">{row.before}</span>}
        {row.before !== "" && row.after !== "" && <span className="text-foreground-subtle"> → </span>}
        {row.after !== "" && <span className="text-success-foreground">{row.after}</span>}
      </dd>
    </div>
  );
}

interface Loaded {
  key: string;
  logs: ConfigAuditLog[];
  error: string | null;
}

/** Every change to the merchant's setup: who, when, what, before → after. Filters and CSV export. */
export default function ActivityLogPage() {
  const { t } = useT();
  const refreshKey = useRefreshKey();
  const [filters, setFilters] = useState<Required<AuditLogFilters>>(EMPTY);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const [loaded, setLoaded] = useState<Loaded>({ key: "", logs: [], error: null });
  const [facets, setFacets] = useState<AuditLogFacets>({ entityTypes: [], actors: [] });
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [downloading, setDownloading] = useState(false);

  const query = useMemo(() => activeFilters(filters), [filters]);
  const requestKey = JSON.stringify({ query, page, refreshKey });
  const dateError = filters.from && filters.to && filters.from > filters.to ? t("The start date must be on or before the end date.") : null;
  const loading = !dateError && loaded.key !== requestKey;

  // Search waits until typing pauses, so the log is not fetched on every key press.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((f) => (f.search === searchInput ? f : { ...f, search: searchInput }));
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (dateError) return;
    let active = true;
    api.compliance
      .auditLogs({ ...query, page, limit: PAGE_SIZE })
      .then((res) => active && setLoaded({ key: requestKey, logs: res.data ?? [], error: null }))
      .catch((err: unknown) => active && setLoaded({ key: requestKey, logs: [], error: getErrorMessage(err, t("Could not load the activity log.")) }));
    return () => {
      active = false;
    };
  }, [requestKey, query, page, dateError, t]);

  useEffect(() => {
    let active = true;
    api.compliance
      .auditLogFacets()
      .then((res) => active && setFacets(res.data))
      .catch(() => undefined); // the dropdowns then only offer "All"
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const setFilter = (key: keyof AuditLogFilters, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const reset = () => {
    setFilters(EMPTY);
    setSearchInput("");
    setPage(1);
  };
  const hasFilters = Object.keys(query).length > 0 || searchInput !== "";

  const downloadCsv = async () => {
    setDownloading(true);
    try {
      await api.compliance.downloadAuditLogsCsv({ ...query, search: searchInput.trim() || undefined });
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not download the CSV file.")) });
    } finally {
      setDownloading(false);
    }
  };

  const areaLabel = (type: string) => t(AREA_LABELS[type] ?? humanize(type));
  const actionLabel = (action: string) => t(ACTION_LABELS[action] ?? humanize(action));
  const logs = dateError ? [] : loaded.logs;
  const input = "w-full rounded-xl border border-border bg-background px-3 py-2 text-sm";

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-foreground">{t("Activity log")}</h1>
          <p className="text-sm text-foreground-muted">
            {t("Every change to products, prices, VAT, staff, team and settings: who made it, when, and what it was before and after.")}
          </p>
        </div>
        <button
          type="button"
          onClick={downloadCsv}
          disabled={downloading || Boolean(dateError)}
          className="shrink-0 rounded-xl border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground hover:bg-background-subtle disabled:opacity-50"
        >
          {downloading ? t("Downloading…") : t("Download CSV")}
        </button>
      </div>

      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="log-area" className="block text-xs font-semibold text-foreground mb-1">{t("Area")}</label>
            <select id="log-area" value={filters.entityType} onChange={(e) => setFilter("entityType", e.target.value)} className={input}>
              <option value="">{t("All areas")}</option>
              {facets.entityTypes.map((type) => (
                <option key={type} value={type}>{areaLabel(type)}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="log-user" className="block text-xs font-semibold text-foreground mb-1">{t("Changed by")}</label>
            <select id="log-user" value={filters.actorUserId} onChange={(e) => setFilter("actorUserId", e.target.value)} className={input}>
              <option value="">{t("Everyone")}</option>
              {facets.actors.map((a) => (
                <option key={a.id} value={a.id}>{a.name || a.id}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="log-from" className="block text-xs font-semibold text-foreground mb-1">{t("From")}</label>
            <input id="log-from" type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => setFilter("from", e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="log-to" className="block text-xs font-semibold text-foreground mb-1">{t("To")}</label>
            <input id="log-to" type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => setFilter("to", e.target.value)} className={input} />
          </div>
          <div>
            <label htmlFor="log-search" className="block text-xs font-semibold text-foreground mb-1">{t("Search")}</label>
            <input
              id="log-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("Name, value, id…")}
              maxLength={200}
              className={input}
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-foreground-muted">
          <span>{t("Dates are whole days in Danish time. The CSV contains every matching change (up to 10,000).")}</span>
          {hasFilters && (
            <button type="button" onClick={reset} className="font-semibold text-accent hover:underline">
              {t("Clear filters")}
            </button>
          )}
        </div>
        {dateError && (
          <p role="alert" className="mt-2 text-xs font-semibold text-error">{dateError}</p>
        )}
      </div>

      {loaded.error && !loading && (
        <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-sm text-error">{loaded.error}</p>
      )}

      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden" aria-busy={loading}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase text-foreground-muted">
                <th className="p-3">{t("When")}</th>
                <th className="p-3">{t("Changed by")}</th>
                <th className="p-3">{t("Area")}</th>
                <th className="p-3">{t("Action")}</th>
                <th className="p-3">{t("Change")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-foreground-muted">{t("Loading…")}</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-foreground-muted">
                    {hasFilters ? t("No changes match these filters.") : t("No changes have been logged yet.")}
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const rows = auditDiff(log.oldValues, log.newValues);
                  return (
                    <tr key={log.id} className={`align-top ${loading ? "opacity-60" : ""}`}>
                      <td className="p-3 whitespace-nowrap text-foreground-muted">{formatDateTime(log.changeDatetime)}</td>
                      <td className="p-3">
                        <span className="font-semibold text-foreground">{log.actorName || (log.actorUserId ? log.actorUserId : t("System or till"))}</span>
                      </td>
                      <td className="p-3">
                        <span className="block font-semibold text-foreground">{areaLabel(log.entityType)}</span>
                        <span className="block max-w-[14rem] truncate font-mono text-[10px] text-foreground-subtle" title={log.entityId}>{log.entityId}</span>
                      </td>
                      <td className="p-3 whitespace-nowrap">{actionLabel(log.action)}</td>
                      <td className="p-3 min-w-[16rem]">
                        {rows.length === 0 ? (
                          <span className="text-foreground-subtle">—</span>
                        ) : (
                          <div className="space-y-1">
                            <dl className="space-y-1">
                              {rows.slice(0, 6).map((r) => (
                                <DiffLine key={r.field} row={r} />
                              ))}
                            </dl>
                            {rows.length > 6 && (
                              <details>
                                <summary className="cursor-pointer text-[11px] font-semibold text-accent">{t("{count} more fields", { count: rows.length - 6 })}</summary>
                                <dl className="mt-1 space-y-1">
                                  {rows.slice(6).map((r) => (
                                    <DiffLine key={r.field} row={r} />
                                  ))}
                                </dl>
                              </details>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-border p-3 text-xs">
          <span className="text-foreground-muted">{t("Page {page}", { page })}</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1 || loading}
              className="rounded-lg border border-border px-3 py-1 font-semibold disabled:opacity-40"
            >
              {t("Previous")}
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              disabled={logs.length < PAGE_SIZE || loading}
              className="rounded-lg border border-border px-3 py-1 font-semibold disabled:opacity-40"
            >
              {t("Next")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
