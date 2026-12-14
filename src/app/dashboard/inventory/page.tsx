"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDkk, getErrorMessage } from "@/utils/format";
import { useIsMobile } from "@/hooks/useMediaQuery";
import Pagination from "@/components/ui/Pagination";
import { useLatched } from "@/components/ui/presence";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import { Badge, Button, CardSkeleton, EmptyState, Input, Section, Select, StatCard, TableSkeleton } from "@/components/ui/primitives";
import StockDrawer, { formatQty } from "@/components/inventory/StockDrawer";
import { useRefreshKey } from "@/components/dashboard/RefreshContext";
import { useT } from "@/i18n";
import { useCanEditStockSettings } from "@/context/AuthContext";
import type { InventoryItem, InventoryListResponse, StockStatus } from "@/types/api";

type Filter = "all" | "tracked" | "untracked" | "low" | "critical" | "out";

const STATUS: Record<StockStatus, { tone: "neutral" | "success" | "warning" | "error"; label: string }> = {
  untracked: { tone: "neutral", label: "Not tracked" },
  ok: { tone: "success", label: "In stock" },
  low: { tone: "warning", label: "Low" },
  critical: { tone: "error", label: "Critical" },
  out: { tone: "error", label: "Out of stock" },
};

export default function InventoryPage() {
  const { t } = useT();
  const canEditSettings = useCanEditStockSettings();
  const refreshKey = useRefreshKey();
  const isMobile = useIsMobile();
  const [data, setData] = useState<InventoryListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<InventoryItem | null>(null);
  // Stays rendered while the drawer slides out after `selected` is cleared.
  const stockPanel = useLatched(selected !== null, selected);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [bulkLevel, setBulkLevel] = useState("");
  const [bulkCritical, setBulkCritical] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  // Search as you type, without a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    api.inventory
      .list({ search: query, filter, page, limit: pageSize })
      .then((res) => {
        if (!active) return;
        setData(res.data);
        // Keep only ticks for rows still on screen.
        const visible = new Set(res.data.items.map((i) => i.productId));
        setChecked((prev) => new Set([...prev].filter((id) => visible.has(id))));
      })
      .catch((err: unknown) => active && setToast({ type: "error", message: getErrorMessage(err, t("Could not load the inventory.")) }))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [query, filter, page, pageSize, reloadKey, refreshKey, t]);

  const onChanged = useCallback((item: InventoryItem) => {
    setData((prev) => (prev ? { ...prev, items: prev.items.map((i) => (i.productId === item.productId ? item : i)) } : prev));
  }, []);

  const closeDrawer = () => {
    setSelected(null);
    // Refresh counters (low/out/value) after changes made in the drawer.
    setReloadKey((k) => k + 1);
  };

  const items = data?.items ?? [];
  const allChecked = items.length > 0 && items.every((i) => checked.has(i.productId));
  const someChecked = !allChecked && items.some((i) => checked.has(i.productId));
  const toggleAll = () => setChecked(allChecked ? new Set() : new Set(items.map((i) => i.productId)));
  const toggleOne = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const applyBulk = async (change: { trackStock?: boolean; lowStockThreshold?: number; criticalStockThreshold?: number }) => {
    if (checked.size === 0) return;
    setBulkBusy(true);
    try {
      const res = await api.inventory.bulkSettings({ productIds: [...checked], ...change });
      setToast({ type: "success", message: t("Updated {updated} of {selected} selected products.", { updated: res.data.updated, selected: res.data.selected }) });
      setChecked(new Set());
      setBulkLevel("");
      setBulkCritical("");
      setReloadKey((k) => k + 1);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not update the selected products.")) });
    } finally {
      setBulkBusy(false);
    }
  };

  const applyBulkLevel = () => {
    const change: { lowStockThreshold?: number; criticalStockThreshold?: number } = {};
    for (const [raw, key] of [[bulkLevel, "lowStockThreshold"], [bulkCritical, "criticalStockThreshold"]] as const) {
      if (raw.trim() === "") continue;
      const level = Number(raw.replace(",", "."));
      if (!Number.isFinite(level) || level < 0) {
        setToast({ type: "error", message: t("Enter a stock level of 0 or more.") });
        return;
      }
      change[key] = level;
    }
    if (change.lowStockThreshold !== undefined && change.criticalStockThreshold !== undefined && change.criticalStockThreshold >= change.lowStockThreshold) {
      setToast({ type: "error", message: t("The critical level must be below the low-stock level.") });
      return;
    }
    void applyBulk(change);
  };
  const summary = data?.summary;
  const statusBadge = (s: StockStatus) => <Badge tone={STATUS[s].tone}>{t(STATUS[s].label)}</Badge>;

  const empty = (
    <EmptyState
      icon="📦"
      title={filter === "all" && !query ? t("No products yet") : t("Nothing matches this view")}
      description={filter === "all" && !query ? t("Add products to the catalog, then turn on stock tracking for the ones you count.") : t("Try another filter or search.")}
    />
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label={t("Tracked products")} value={summary?.trackedCount ?? 0} loading={!data} />
        <StatCard label={t("Low stock")} value={summary?.lowCount ?? 0} loading={!data} tone={summary?.lowCount ? "warning" : "default"} />
        <StatCard label={t("Critical stock")} value={summary?.criticalCount ?? 0} loading={!data} tone={summary?.criticalCount ? "error" : "default"} />
        <StatCard label={t("Out of stock")} value={summary?.outCount ?? 0} loading={!data} tone={summary?.outCount ? "error" : "default"} />
        <StatCard label={t("Stock value (cost)")} value={formatDkk(summary?.stockValue ?? 0)} loading={!data} hint={t("Units in stock × purchase price")} />
      </div>

      <Section
        title={t("Stock levels")}
        description={t("Live sales take stock off automatically and refunds put it back. Training sales never touch stock.")}
        actions={
          <>
            <Input type="search" aria-label={t("Search products")} placeholder={t("Search name or barcode")} value={search} onChange={(e) => setSearch(e.target.value)} className="!w-56 !py-1.5" />
            <Select
              aria-label={t("Filter by stock status")}
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value as Filter);
                setPage(1);
                setLoading(true);
              }}
              className="!w-auto !py-1.5 font-semibold"
            >
              <option value="all">{t("All products")}</option>
              <option value="tracked">{t("Tracked")}</option>
              <option value="low">{t("Low stock")}</option>
              <option value="critical">{t("Critical stock")}</option>
              <option value="out">{t("Out of stock")}</option>
              <option value="untracked">{t("Not tracked")}</option>
            </Select>
          </>
        }
      >
        {canEditSettings && checked.size > 0 ? (
          <div role="region" aria-label={t("Bulk stock actions")} className="flex flex-wrap items-center gap-2 border-t border-border bg-accent/5 px-4 py-2.5 text-xs">
            <span className="font-semibold text-foreground">{t("{count} selected", { count: checked.size })}</span>
            <Button size="sm" variant="secondary" disabled={bulkBusy} onClick={() => void applyBulk({ trackStock: true })}>
              {t("Start tracking")}
            </Button>
            <Button size="sm" variant="secondary" disabled={bulkBusy} onClick={() => void applyBulk({ trackStock: false })}>
              {t("Stop tracking")}
            </Button>
            <span className="flex items-center gap-1.5">
              <Input
                type="text"
                inputMode="decimal"
                aria-label={t("Low-stock level for selected")}
                placeholder={t("Low-stock level")}
                value={bulkLevel}
                onChange={(e) => setBulkLevel(e.target.value)}
                className="!w-32 !py-1"
              />
              <Input
                type="text"
                inputMode="decimal"
                aria-label={t("Critical level for selected")}
                placeholder={t("Critical level")}
                value={bulkCritical}
                onChange={(e) => setBulkCritical(e.target.value)}
                className="!w-32 !py-1"
              />
              <Button size="sm" variant="secondary" disabled={bulkBusy || (bulkLevel.trim() === "" && bulkCritical.trim() === "")} onClick={applyBulkLevel}>
                {t("Set levels")}
              </Button>
            </span>
            <button type="button" onClick={() => setChecked(new Set())} className="ml-auto font-semibold text-foreground-muted hover:text-foreground">
              {t("Clear selection")}
            </button>
          </div>
        ) : null}
        <div className="border-t border-border">
          {isMobile ? (
            loading && !data ? (
              <div className="p-4">
                <CardSkeleton count={4} className="h-16" />
              </div>
            ) : items.length === 0 ? (
              empty
            ) : (
              <ul className="divide-y divide-border">
                {items.map((i) => (
                  <li key={i.productId}>
                    <button type="button" onClick={() => setSelected(i)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-background-subtle">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-foreground">{i.name}</div>
                        <div className="mt-1">{statusBadge(i.status)}</div>
                      </div>
                      <div className="shrink-0 text-right font-mono text-sm font-bold text-foreground">{i.trackStock ? `${formatQty(i.stockQuantity)} ${i.unit}` : "—"}</div>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <caption className="sr-only">{t("Stock levels")}</caption>
                <thead>
                  <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                    <th scope="col" className="w-10 p-3.5">
                      <input
                        type="checkbox"
                        aria-label={t("Select all on this page")}
                        checked={allChecked}
                        ref={(el) => {
                          if (el) el.indeterminate = someChecked;
                        }}
                        onChange={toggleAll}
                        disabled={items.length === 0 || !canEditSettings}
                        className="h-4 w-4 accent-accent"
                      />
                    </th>
                    <th scope="col" className="p-3.5">{t("Product")}</th>
                    <th scope="col" className="p-3.5">{t("Status")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("In stock")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("Low-stock level")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("Critical level")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("Stock value")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loading && !data ? (
                    <TableSkeleton rows={6} cols={8} />
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={8}>{empty}</td>
                    </tr>
                  ) : (
                    items.map((i) => (
                      <tr key={i.productId} className={checked.has(i.productId) ? "bg-accent/5" : "hover:bg-background-subtle"}>
                        <td className="p-3.5">
                          <input
                            type="checkbox"
                            aria-label={t("Select {name}", { name: i.name })}
                            checked={checked.has(i.productId)}
                            onChange={() => toggleOne(i.productId)}
                            disabled={!canEditSettings}
                            className="h-4 w-4 accent-accent"
                          />
                        </td>
                        <td className="p-3.5">
                          <div className="font-semibold text-foreground">{i.name}</div>
                          <div className="font-mono text-[11px] text-foreground-subtle">{i.barcode}</div>
                        </td>
                        <td className="p-3.5">{statusBadge(i.status)}</td>
                        <td
                          className={`p-3.5 text-right font-mono font-bold ${
                            i.status === "out" || i.status === "critical" ? "text-error" : i.status === "low" ? "text-warning-foreground" : "text-foreground"
                          }`}
                        >
                          {i.trackStock ? `${formatQty(i.stockQuantity)} ${i.unit}` : "—"}
                        </td>
                        <td className="p-3.5 text-right font-mono text-warning-foreground">{formatQty(i.lowStockThreshold)}</td>
                        <td className="p-3.5 text-right font-mono text-error">{formatQty(i.criticalStockThreshold ?? null)}</td>
                        <td className="p-3.5 text-right font-mono text-foreground-muted">{i.trackStock ? formatDkk(i.stockValue) : "—"}</td>
                        <td className="p-3.5 text-right">
                          <Button size="sm" variant={i.trackStock ? "secondary" : "primary"} onClick={() => setSelected(i)} aria-label={t("Manage stock for {name}", { name: i.name })}>
                            {i.trackStock ? t("Manage") : t("Track stock")}
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {data ? (
          <Pagination
            page={data.pagination.page}
            totalPages={data.pagination.totalPages}
            total={data.pagination.total}
            limit={pageSize}
            onPageChange={(p) => {
              setPage(p);
            }}
            onLimitChange={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        ) : null}
      </Section>

      {stockPanel.mounted && stockPanel.value ? (
        <StockDrawer key={`${stockPanel.session}-${stockPanel.value.productId}`} open={stockPanel.open} item={stockPanel.value} onClose={closeDrawer} onChanged={onChanged} />
      ) : null}
    </div>
  );
}
