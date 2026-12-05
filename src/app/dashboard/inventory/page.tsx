"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDkk, getErrorMessage } from "@/utils/format";
import { useIsMobile } from "@/hooks/useMediaQuery";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import { Badge, Button, CardSkeleton, EmptyState, Input, Section, Select, StatCard, TableSkeleton } from "@/components/ui/primitives";
import StockDrawer, { formatQty } from "@/components/inventory/StockDrawer";
import { useT } from "@/i18n";
import type { InventoryItem, InventoryListResponse, StockStatus } from "@/types/api";

type Filter = "all" | "tracked" | "untracked" | "low" | "out";

const STATUS: Record<StockStatus, { tone: "neutral" | "success" | "warning" | "error"; label: string }> = {
  untracked: { tone: "neutral", label: "Not tracked" },
  ok: { tone: "success", label: "In stock" },
  low: { tone: "warning", label: "Low" },
  out: { tone: "error", label: "Out of stock" },
};

export default function InventoryPage() {
  const { t } = useT();
  const isMobile = useIsMobile();
  const [data, setData] = useState<InventoryListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<InventoryItem | null>(null);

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
      .list({ search: query, filter, page, limit: 50 })
      .then((res) => active && setData(res.data))
      .catch((err: unknown) => active && setToast({ type: "error", message: getErrorMessage(err, t("Could not load the inventory.")) }))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [query, filter, page, reloadKey, t]);

  const onChanged = useCallback((item: InventoryItem) => {
    setData((prev) => (prev ? { ...prev, items: prev.items.map((i) => (i.productId === item.productId ? item : i)) } : prev));
  }, []);

  const closeDrawer = () => {
    setSelected(null);
    // Refresh counters (low/out/value) after changes made in the drawer.
    setReloadKey((k) => k + 1);
  };

  const items = data?.items ?? [];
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("Tracked products")} value={summary?.trackedCount ?? 0} loading={!data} />
        <StatCard label={t("Low stock")} value={summary?.lowCount ?? 0} loading={!data} tone={summary?.lowCount ? "warning" : "default"} />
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
              <option value="out">{t("Out of stock")}</option>
              <option value="untracked">{t("Not tracked")}</option>
            </Select>
          </>
        }
      >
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
                    <th scope="col" className="p-3.5">{t("Product")}</th>
                    <th scope="col" className="p-3.5">{t("Status")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("In stock")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("Low-stock level")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("Stock value")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loading && !data ? (
                    <TableSkeleton rows={6} cols={6} />
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={6}>{empty}</td>
                    </tr>
                  ) : (
                    items.map((i) => (
                      <tr key={i.productId} className="hover:bg-background-subtle">
                        <td className="p-3.5">
                          <div className="font-semibold text-foreground">{i.name}</div>
                          <div className="font-mono text-[11px] text-foreground-subtle">{i.barcode}</div>
                        </td>
                        <td className="p-3.5">{statusBadge(i.status)}</td>
                        <td className="p-3.5 text-right font-mono font-bold text-foreground">{i.trackStock ? `${formatQty(i.stockQuantity)} ${i.unit}` : "—"}</td>
                        <td className="p-3.5 text-right font-mono text-foreground-muted">{formatQty(i.lowStockThreshold)}</td>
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

        {data && data.pagination.totalPages > 1 ? (
          <nav aria-label={t("Pagination")} className="flex items-center justify-between border-t border-border px-4 py-3 text-xs">
            <span className="text-foreground-muted">{t("Page {page} of {totalPages}", { page: data.pagination.page, totalPages: data.pagination.totalPages })}</span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t("Previous")}
              </Button>
              <Button variant="secondary" size="sm" disabled={page >= data.pagination.totalPages} onClick={() => setPage((p) => p + 1)}>
                {t("Next")}
              </Button>
            </div>
          </nav>
        ) : null}
      </Section>

      {selected ? <StockDrawer key={selected.productId} item={selected} onClose={closeDrawer} onChanged={onChanged} notify={setToast} /> : null}
    </div>
  );
}
