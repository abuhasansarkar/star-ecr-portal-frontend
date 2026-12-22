"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { DEMO_TOOLS_ENABLED } from "@/lib/features";
import { formatDkk, getErrorMessage, parseMoneyInput } from "@/utils/format";
import Pagination from "@/components/ui/Pagination";
import { usePresence } from "@/components/ui/presence";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ProductFormDrawer, { TaxChangeDialog, taxChangeBlockOf, type TaxChangeBlock } from "@/components/catalog/ProductFormDrawer";
import ProductImportModal from "@/components/catalog/ProductImportModal";
import LowMarginSetting from "@/components/catalog/LowMarginSetting";
import type {
  Branch,
  BulkUpdateOperation,
  Product,
  ProductCategory,
  ProductImportResponse,
  ProductListResponse,
  ProductPayload,
  ProductSyncDeltaResponse,
  RegisterSyncStatus,
  RevenueAccount,
  TaxRate,
} from "@/types/api";

import { useT } from "@/i18n";
import { TableSkeleton } from "@/components/ui/primitives";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { usePermissions } from "@/context/AuthContext";
import { createLoader } from "@/utils/loadEach";

type InlineDraft = { salePrice: string; purchasePrice: string; sequence: string };

/** Prices are entered as amounts, changes as percentages: never carry one over as the other. */
const bulkStartValue = (type: BulkUpdateOperation["type"]) => (type.endsWith("_percent") ? "10" : "");

export default function ProductsCatalogPage() {
  const { t } = useT();
  const can = usePermissions();
  const [data, setData] = useState<ProductListResponse | null>(null);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [taxes, setTaxes] = useState<TaxRate[]>([]);
  const [revenueAccounts, setRevenueAccounts] = useState<RevenueAccount[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [syncStatus, setSyncStatus] = useState<RegisterSyncStatus | null>(null);

  // `search` is what is typed; `q` follows when typing pauses, so not every letter starts a request.
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  // Links from the overview and the categories open one category (?categoryId=...).
  const [categoryId, setCategoryId] = useState(() =>
    typeof window === "undefined" ? "" : (new URLSearchParams(window.location.search).get("categoryId") ?? "")
  );
  const [starredOnly, setStarredOnly] = useState(false);
  const [lowMarginOnly, setLowMarginOnly] = useState(false);
  const [lowMarginPct, setLowMarginPct] = useState(60);
  const [reloadKey, setReloadKey] = useState(0);
  // Products are never deleted, only paused, so paused ones are listed too unless filtered out.
  const [status, setStatus] = useState<"all" | "active" | "paused">("all");
  const [sortBy, setSortBy] = useState<"sequence" | "name" | "barcode" | "salePrice" | "purchasePrice" | "updatedAt">("sequence");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // What is being typed in the table, keyed by productId. Only cells that differ from the saved value.
  const [inlineDrafts, setInlineDrafts] = useState<Record<string, Partial<InlineDraft>>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  // Selection & Bulk Update
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkType, setBulkType] = useState<BulkUpdateOperation["type"]>("sale_price_percent");
  const [bulkValue, setBulkValue] = useState("10");
  const [bulkSelectId, setBulkSelectId] = useState("");
  const [bulkBool, setBulkBool] = useState(true);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkConfirm, setBulkConfirm] = useState<{ operation: BulkUpdateOperation; text: string } | null>(null);

  // Drawer, Import Modal, Export Menu & Delta Sync Modal
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const exportMenu = usePresence(null, exportMenuOpen);
  const [exporting, setExporting] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [sinceVersion, setSinceVersion] = useState("0");
  const [deltaResult, setDeltaResult] = useState<ProductSyncDeltaResponse | null>(null);

  const loadMeta = useCallback(
    async (isActive: () => boolean = () => true) => {
      const load = createLoader(isActive, (err) => setToast({ type: "error", message: getErrorMessage(err, t("Some of the page could not be loaded.")) }));
      await Promise.all([
        load(api.categories.list({ includeInactive: true }), (res) => setCategories(res.data || [])),
        load(api.taxes.list(), (res) => setTaxes(res.data || [])),
        load(api.revenueAccounts.list(), (res) => setRevenueAccounts(res.data || [])),
        load(api.branches.list(), (res) => setBranches(res.data || [])),
        load(api.registers.syncStatus(), (res) => setSyncStatus(res.data || null)),
      ]);
    },
    [t]
  );

  const fetchProducts = useCallback(
    () =>
      api.products.list({
        q: q.trim() || undefined,
        categoryId: categoryId || undefined,
        starredOnly: starredOnly || undefined,
        lowMarginOnly: lowMarginOnly || undefined,
        status,
        sortBy,
        sortDir,
        page,
        limit: pageSize,
      }),
    [q, categoryId, starredOnly, lowMarginOnly, status, sortBy, sortDir, page, pageSize]
  );

  const showProducts = useCallback((list: ProductListResponse) => {
    setData(list);
    if (typeof list.summary.lowMarginPct === "number") setLowMarginPct(list.summary.lowMarginPct);
    // What is being typed and what is ticked stays, as long as the product is still in view.
    setSelectedIds((prev) => prev.filter((id) => list.items.some((p) => p.id === id)));
  }, []);

  const loadProducts = useCallback(async () => {
    try {
      showProducts((await fetchProducts()).data);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to load catalog.")) });
    } finally {
      setLoading(false);
    }
  }, [fetchProducts, showProducts, t]);

  useEffect(() => {
    if (search === q) return;
    const timer = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, q]);

  useEffect(() => {
    let active = true;
    void loadMeta(() => active);
    return () => {
      active = false;
    };
  }, [loadMeta]);

  useEffect(() => {
    let active = true;
    fetchProducts()
      .then((res) => {
        if (active) showProducts(res.data);
      })
      .catch((err: unknown) => {
        if (active) {
          setToast({ type: "error", message: getErrorMessage(err, t("Failed to load catalog.")) });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchProducts, showProducts, t, reloadKey]);

  const handleUndo = async () => {
    try {
      const res = await api.products.undo();
      setToast({
        type: "info",
        message: t("Reverted \"{revertedAction}\" on {length} product(s).", { revertedAction: res.data.revertedAction, length: res.data.affectedIds.length }),
      });
      await Promise.all([loadProducts(), loadMeta()]);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Nothing to undo.")) });
    }
  };

  const [taxBlock, setTaxBlock] = useState<TaxChangeBlock | null>(null);

  /** Back to the saved value: for the given cells only, so another cell being typed in is left alone. */
  const clearDraft = (productId: string, fields: string[]) =>
    setInlineDrafts((prev) => ({
      ...prev,
      [productId]: Object.fromEntries(Object.entries(prev[productId] ?? {}).filter(([key]) => !fields.includes(key))),
    }));

  const handleInlinePatch = async (product: Product, patch: Partial<ProductPayload>) => {
    setSavingId(product.id);
    try {
      await api.products.update(product.id, {
        ...patch,
        version: product.version,
      });
      setToast({
        type: "success",
        message: t("Updated {name}", { name: product.name }),
        actionLabel: t("Undo"),
        onAction: handleUndo,
      });
      await Promise.all([loadProducts(), loadMeta()]);
      clearDraft(product.id, Object.keys(patch));
    } catch (err: unknown) {
      const statusCode = err instanceof ApiError ? err.statusCode : undefined;
      // e.g. a sequence already used by another product: show the reason and put the old value back.
      clearDraft(product.id, Object.keys(patch));
      setToast({
        type: "error",
        message: getErrorMessage(err, t("Update failed.")),
        actionLabel: statusCode === 409 ? t("Refresh") : undefined,
        onAction: statusCode === 409 ? () => loadProducts() : undefined,
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleInlineBlur = (product: Product, field: "salePrice" | "purchasePrice" | "sequence") => {
    const typed = inlineDrafts[product.id]?.[field];
    if (typed === undefined) return;

    if (field === "sequence") {
      const rawSeq = typed.trim();
      const parsedSeq = Number(rawSeq);
      if (!rawSeq || !Number.isFinite(parsedSeq) || parsedSeq < 0) {
        clearDraft(product.id, [field]);
        return;
      }
      const nextSeq = Math.trunc(parsedSeq);
      if (nextSeq === product.sequence) return clearDraft(product.id, [field]);
      handleInlinePatch(product, { sequence: nextSeq });
      return;
    }

    const parsed = parseMoneyInput(typed);
    if (parsed === null || parsed < 0 || Math.abs(parsed - product[field]) < 0.0001) return clearDraft(product.id, [field]);
    handleInlinePatch(product, { [field]: parsed });
  };

  const handleSeedDemo = async () => {
    try {
      await api.products.seedDemo();
      setToast({ type: "success", message: t("Demo catalog & POS fixtures seeded.") });
      await Promise.all([loadProducts(), loadMeta()]);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Demo seed failed.")) });
    }
  };

  const handleExport = async (
    format: "csv" | "xlsx",
    scope: "filtered" | "all" | "selected",
    delimiter: "comma" | "semicolon" = "comma"
  ) => {
    setExportMenuOpen(false);
    setExporting(true);
    try {
      await api.products.exportFile({
        format,
        delimiter,
        scope,
        ids: scope === "selected" ? selectedIds : undefined,
        q: q.trim() || undefined,
        categoryId: categoryId || undefined,
        starredOnly: starredOnly || undefined,
        lowMarginOnly: lowMarginOnly || undefined,
        status,
        sortBy,
        sortDir,
      });
      setToast({
        type: "success",
        message: scope === "selected" ? t("Exported {count} selected products as .{format}.", { count: selectedIds.length, format }) : scope === "all" ? t("Exported the full catalog as .{format}.", { format }) : t("Exported filtered products as .{format}.", { format }),
      });
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Product export failed.")) });
    } finally {
      setExporting(false);
    }
  };

  /** Reads the bulk form and asks for confirmation: one click here can change hundreds of prices. */
  const handleBulkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;

    const number = parseMoneyInput(bulkValue);
    const onOff = bulkBool ? t("Yes") : t("No");
    let operation: BulkUpdateOperation;
    let text: string;
    switch (bulkType) {
      case "sale_price_percent":
      case "purchase_price_percent": {
        if (number === null || number === 0) return setToast({ type: "error", message: t("Enter the change in percent, e.g. 10 or -5.") });
        operation = { type: bulkType, percent: number };
        const percent = `${number > 0 ? "+" : ""}${number.toLocaleString("da-DK")}`;
        text = bulkType === "sale_price_percent" ? t("Change the sale price by {percent}%.", { percent }) : t("Change the purchase price by {percent}%.", { percent });
        break;
      }
      case "sale_price_fixed":
        if (number === null || number < 0) return setToast({ type: "error", message: t("Enter the new sale price, e.g. 49,00.") });
        operation = { type: "sale_price_fixed", salePrice: number };
        text = t("Set the sale price to {price} on all of them.", { price: formatDkk(number) });
        break;
      case "category":
        if (!bulkSelectId) return setToast({ type: "error", message: t("Select a category first.") });
        operation = { type: "category", categoryId: bulkSelectId };
        text = t("Move them to {name}.", { name: categories.find((c) => c.id === bulkSelectId)?.name });
        break;
      case "tax":
        operation = { type: "tax", taxId: bulkSelectId || null };
        text = t("Set the VAT rate to {name}.", { name: taxes.find((tax) => tax.id === bulkSelectId)?.name ?? t("Default 25% Moms") });
        break;
      case "revenue_account":
        operation = { type: "revenue_account", revenueAccountId: bulkSelectId || null };
        text = t("Set the revenue account to {name}.", { name: revenueAccounts.find((a) => a.id === bulkSelectId)?.name ?? t("Unassigned") });
        break;
      case "is_tax_inclusive":
        operation = { type: "is_tax_inclusive", isTaxInclusive: bulkBool };
        text = t("Prices include VAT: {value}.", { value: onOff });
        break;
      case "is_starred":
        operation = { type: "is_starred", isStarred: bulkBool };
        text = t("Favourite key on the POS: {value}.", { value: onOff });
        break;
      case "is_active":
        operation = { type: "is_active", isActive: bulkBool };
        text = t("Active on the POS: {value}.", { value: onOff });
        break;
    }
    setBulkConfirm({ operation, text });
  };

  const applyBulk = async () => {
    if (!bulkConfirm) return;
    setBulkBusy(true);
    try {
      const res = await api.products.bulkUpdate(selectedIds, bulkConfirm.operation);
      setToast({
        type: "success",
        message: t("Bulk updated {updatedCount} product(s).", { updatedCount: res.data.updatedCount }),
        actionLabel: t("Undo Bulk Change"),
        onAction: handleUndo,
      });
      await Promise.all([loadProducts(), loadMeta()]);
    } catch (err: unknown) {
      const block = taxChangeBlockOf(err);
      if (block) setTaxBlock(block);
      else setToast({ type: "error", message: getErrorMessage(err, t("Bulk update failed.")) });
    } finally {
      setBulkConfirm(null);
      setBulkBusy(false);
    }
  };

  const runSyncDelta = async () => {
    try {
      const res = await api.products.syncDelta(Number(sinceVersion) || 0, 200);
      setDeltaResult(res.data);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Delta sync check failed.")) });
    }
  };

  const items = data?.items || [];
  const allChecked = items.length > 0 && selectedIds.length === items.length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-[1440px] mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
            {t("Total Active Items")}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-foreground">
            {data?.summary.totalActiveItems ?? 0}
          </div>
          <div className="text-xs text-foreground-subtle mt-0.5">
            {data?.pagination.total ?? 0} {t("matching current filter")}
            {data?.summary.pausedCount ? ` · ${t("{count} paused", { count: data.summary.pausedCount })}` : ""}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
            {t("Avg Ex-VAT Margin")}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-foreground">
            {data?.summary.avgGrossMargin ?? 0}%
          </div>
          <LowMarginSetting
            pct={lowMarginPct}
            onSaved={(pct) => {
              setLowMarginPct(pct);
              setReloadKey((k) => k + 1);
            }}
          />
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
            {t("Quick-Keys Assigned")}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-foreground">
            {data?.summary.starredCount ?? 0} / {data?.summary.quickKeyLimit ?? 20}
          </div>
          <div className="text-xs text-foreground-subtle mt-0.5">{t("Starred POS terminal buttons")}</div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
            {t("Register Sync Rate")}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-foreground">
            {syncStatus ? `${syncStatus.syncRatePct}%` : "—"}
          </div>
          <button
            type="button"
            onClick={() => {
              setSyncModalOpen(true);
              runSyncDelta();
            }}
            className="mt-0.5 text-xs font-semibold text-accent hover:underline"
          >
            {t("Show changes sent to the tills (v{version}) →", { version: syncStatus?.latestCatalogVersion ?? 0 })}
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setCategoryId("");
            setPage(1);
          }}
          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${categoryId === ""
            ? "border-accent bg-accent text-white"
            : "border-border bg-card text-foreground-muted hover:bg-card-hover hover:text-foreground"
            }`}
        >
          {t("All Categories (")}{data?.summary.totalActiveItems ?? 0})
        </button>
        {(data?.categoryCounts || []).map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setCategoryId(c.id);
              setPage(1);
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${categoryId === c.id
              ? "border-accent bg-accent text-white"
              : "border-border bg-card text-foreground-muted hover:bg-card-hover hover:text-foreground"
              }`}
          >
            {c.name} ({c.count})
          </button>
        ))}
      </div>

      {/* Action & Filter Toolbar */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("Search name, barcode, code or description...")}
              className="w-full sm:w-64 rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-foreground focus:border-accent focus:outline-none"
            />

            <select
              aria-label={t("Filter by category")}
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground focus:border-accent focus:outline-none"
            >
              <option value="">{t("All Categories (")}{data?.summary.totalActiveItems ?? 0})</option>
              {categories.map((c) => {
                const count =
                  data?.categoryCounts.find((cc) => cc.id === c.id)?.count ?? c.productCount ?? 0;
                return (
                  <option key={c.id} value={c.id}>
                    {c.name} ({count}){!c.isActive ? t(" — Inactive") : ""}
                  </option>
                );
              })}
            </select>

            <label className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background-subtle px-3 py-2 text-xs font-semibold text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={starredOnly}
                onChange={(e) => {
                  setStarredOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-accent"
              />
              {t("Starred")}
            </label>

            <label className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background-subtle px-3 py-2 text-xs font-semibold text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={lowMarginOnly}
                onChange={(e) => {
                  setLowMarginOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-warning"
              />
              {t("Low Margin (<{pct}%)", { pct: lowMarginPct })}
            </label>

            <div role="group" aria-label={t("Status")} className="inline-flex rounded-xl border border-border bg-background-subtle p-0.5 text-xs font-semibold">
              {([
                ["all", t("All")],
                ["active", t("Active")],
                ["paused", t("Paused ({count})", { count: data?.summary.pausedCount ?? 0 })],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={status === value}
                  onClick={() => {
                    setStatus(value);
                    setPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 ${status === value ? "bg-card text-foreground shadow-xs" : "text-foreground-muted hover:text-foreground"}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <select
              value={`${sortBy}:${sortDir}`}
              onChange={(e) => {
                const [by, dir] = e.target.value.split(":") as [typeof sortBy, typeof sortDir];
                setSortBy(by);
                setSortDir(dir);
              }}
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground focus:border-accent focus:outline-none"
            >
              <option value="sequence:asc">{t("Sort: Sequence (Asc)")}</option>
              <option value="name:asc">{t("Sort: Name (A–Z)")}</option>
              <option value="barcode:asc">{t("Sort: Barcode")}</option>
              <option value="salePrice:desc">{t("Sort: Price (High–Low)")}</option>
              <option value="salePrice:asc">{t("Sort: Price (Low–High)")}</option>
              <option value="updatedAt:desc">{t("Sort: Recently Updated")}</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              hidden={!can.catalog}
              className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors"
            >
              {t("↶ Undo Last")}
            </button>
            {DEMO_TOOLS_ENABLED && can.catalog && (
              <button
                type="button"
                onClick={handleSeedDemo}
                className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors"
              >
                {t("Seed Demo")}
              </button>
            )}
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              hidden={!can.catalog}
              className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors"
            >
              {t("↑ Import CSV / Excel")}
            </button>
            <div className="relative">
              <button
                type="button"
                disabled={exporting}
                onClick={() => setExportMenuOpen((prev) => !prev)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setExportMenuOpen(false);
                }}
                aria-expanded={exportMenuOpen}
                aria-haspopup="true"
                aria-controls="product-export-menu"
                className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors disabled:opacity-50"
              >
                {exporting ? t("Exporting...") : t("↓ Export ▾")}
              </button>
              {exportMenu.mounted && (
                <>
                  <div
                    className={`fixed inset-0 z-20 ${exportMenu.closing ? "pointer-events-none" : ""}`}
                    onClick={() => setExportMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    id="product-export-menu"
                    data-state={exportMenu.closing ? "closed" : "open"}
                    inert={exportMenu.closing || undefined}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setExportMenuOpen(false);
                        (e.currentTarget.parentElement?.querySelector("button[aria-controls]") as HTMLElement | null)?.focus();
                      }
                    }}
                    className="sp-popover origin-top-right absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-border bg-card p-1.5 shadow-xl text-xs"
                  >
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-foreground-muted">
                      {t("Filtered View")}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleExport("xlsx", "filtered")}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left font-medium text-foreground hover:bg-card-hover"
                    >
                      {t("Excel (.xlsx) — Filtered")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport("csv", "filtered", "comma")}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left font-medium text-foreground hover:bg-card-hover"
                    >
                      {t("CSV (.csv, comma) — Filtered")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport("csv", "filtered", "semicolon")}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left font-medium text-foreground hover:bg-card-hover"
                    >
                      {t("CSV (.csv, Danish ;) — Filtered")}
                    </button>
                    <div className="my-1 border-t border-border" />
                    <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-foreground-muted">
                      {t("Full Catalog")}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleExport("xlsx", "all")}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left font-medium text-foreground hover:bg-card-hover"
                    >
                      {t("Excel (.xlsx) — All Products")}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExport("csv", "all", "comma")}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left font-medium text-foreground hover:bg-card-hover"
                    >
                      {t("CSV (.csv) — All Products")}
                    </button>
                  </div>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setDrawerOpen(true);
              }}
              hidden={!can.catalog}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-accent/90 transition-colors"
            >
              {t("+ New Product")}
            </button>
          </div>
        </div>

        {/* Sticky Bulk Update Bar */}
        {selectedIds.length > 0 && can.catalog && (
          <form
            onSubmit={handleBulkSubmit}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent-subtle px-4 py-2.5"
          >
            <div className="text-xs font-bold text-foreground">
              {selectedIds.length} {t("product(s) selected")}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={bulkType}
                onChange={(e) => {
                  const type = e.target.value as BulkUpdateOperation["type"];
                  setBulkType(type);
                  setBulkValue(bulkStartValue(type));
                  setBulkSelectId("");
                  setBulkBool(true);
                }}
                className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-foreground"
              >
                <option value="sale_price_percent">{t("Sale Price (% Change)")}</option>
                <option value="sale_price_fixed">{t("Sale Price (Fixed DKK)")}</option>
                <option value="purchase_price_percent">{t("Purchase Price (% Change)")}</option>
                <option value="category">{t("Assign Category")}</option>
                <option value="tax">{t("Assign Tax")}</option>
                <option value="revenue_account">{t("Assign Revenue Account")}</option>
                <option value="is_tax_inclusive">{t("Set Tax Inclusive")}</option>
                <option value="is_starred">{t("Set POS Starred")}</option>
                <option value="is_active">{t("Set Active Status")}</option>
              </select>

              {(bulkType === "sale_price_percent" ||
                bulkType === "purchase_price_percent" ||
                bulkType === "sale_price_fixed") && (
                  <input
                    type="text"
                    // The decimal keypad on phones has no minus sign, which a price cut in percent needs.
                    inputMode={bulkType === "sale_price_fixed" ? "decimal" : "text"}
                    autoComplete="off"
                    value={bulkValue}
                    onChange={(e) => setBulkValue(e.target.value)}
                    placeholder={bulkType === "sale_price_fixed" ? "49,00" : "10"}
                    className="w-24 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-mono text-foreground"
                  />
                )}

              {bulkType === "category" && (
                <select
                  value={bulkSelectId}
                  onChange={(e) => setBulkSelectId(e.target.value)}
                  className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
                >
                  <option value="">{t("Select category...")}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}

              {bulkType === "tax" && (
                <select
                  value={bulkSelectId}
                  onChange={(e) => setBulkSelectId(e.target.value)}
                  className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
                >
                  <option value="">{t("Default 25% Moms")}</option>
                  {taxes.filter((tax) => tax.isActive !== false).map((tax) => (
                    <option key={tax.id} value={tax.id}>
                      {tax.name} ({tax.rate}%)
                    </option>
                  ))}
                </select>
              )}

              {bulkType === "revenue_account" && (
                <select
                  value={bulkSelectId}
                  onChange={(e) => setBulkSelectId(e.target.value)}
                  className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
                >
                  <option value="">{t("Unassigned")}</option>
                  {revenueAccounts.filter((a) => a.isActive !== false).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} · {a.name}
                    </option>
                  ))}
                </select>
              )}

              {(bulkType === "is_tax_inclusive" ||
                bulkType === "is_starred" ||
                bulkType === "is_active") && (
                  <select
                    value={bulkBool ? "true" : "false"}
                    onChange={(e) => setBulkBool(e.target.value === "true")}
                    className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
                  >
                    <option value="true">{t("True / Enabled")}</option>
                    <option value="false">{t("False / Disabled")}</option>
                  </select>
                )}

              <button
                type="submit"
                disabled={bulkBusy}
                className="rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-white hover:bg-accent/90 disabled:opacity-50"
              >
                {bulkBusy ? t("Applying...") : t("Apply Bulk")}
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport("xlsx", "selected")}
                className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
              >
                {t("↓ Export (.xlsx)")}
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport("csv", "selected")}
                className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
              >
                {t("↓ Export (.csv)")}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Spreadsheet Table */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                <th className="p-3 w-10">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? items.map((p) => p.id) : [])
                    }
                    className="accent-accent"
                  />
                </th>
                <th className="p-3 w-16">{t("Seq")}</th>
                <th className="p-3">{t("Barcode")}</th>
                <th className="p-3">{t("Product")}</th>
                <th className="p-3 text-center">{t("Linked")}</th>
                <th className="p-3">{t("Category")}</th>
                <th className="p-3 w-24">{t("Sale Price")}</th>
                <th className="p-3 w-24">{t("Purchase")}</th>
                <th className="p-3">{t("Margin")}</th>
                <th className="p-3 text-center">{t("FAV ★")}</th>
                <th className="p-3 text-center">{t("Active")}</th>
                <th className="p-3 text-right">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <TableSkeleton rows={8} cols={12} />
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={12} className="p-10 text-center space-y-2">
                    <div className="text-sm font-bold text-foreground">{t("No products match this view")}</div>
                    <div className="text-xs text-foreground-muted">
                      {t("Click \"+ New Product\" or import a spreadsheet to fill your catalog.")}
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((p) => {
                  const draft: InlineDraft = {
                    salePrice: p.salePrice.toFixed(2),
                    purchasePrice: p.purchasePrice.toFixed(2),
                    sequence: String(p.sequence),
                    ...inlineDrafts[p.id],
                  };
                  const busy = savingId === p.id || !can.catalog;

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-background-subtle/70 transition-colors ${!p.isActive ? "opacity-60" : ""
                        }`}
                    >
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(p.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                            )
                          }
                          className="accent-accent"
                        />
                      </td>

                      <td className="p-3">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          value={draft.sequence}
                          disabled={busy}
                          onChange={(e) =>
                            setInlineDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...prev[p.id], sequence: e.target.value },
                            }))
                          }
                          onBlur={() => handleInlineBlur(p, "sequence")}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                          }}
                          className="w-16 rounded-lg border border-border bg-background px-2 py-1 font-mono text-foreground focus:border-accent focus:outline-none"
                        />
                      </td>

                      <td className="p-3 font-mono font-medium text-foreground">{p.barcode}</td>

                      <td className="p-3 min-w-[200px]">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(p);
                            setDrawerOpen(true);
                          }}
                          className="font-bold text-foreground hover:text-accent text-left"
                        >
                          {p.name}
                        </button>
                        {p.description && (
                          <div className="text-[11px] text-foreground-muted truncate max-w-[240px]">
                            {p.description}
                          </div>
                        )}
                      </td>

                      <td className="p-3 text-center">
                        {/* Green dot: products added automatically with this one (e.g. bottle deposit). */}
                        <span
                          data-testid="linked-indicator"
                          role="img"
                          aria-label={
                            p.links && p.links.length
                              ? t("Linked: {names}", { names: p.links.map((l) => l.name).join(", ") })
                              : t("No linked products")
                          }
                          title={
                            p.links && p.links.length
                              ? t("Linked: {names}", { names: p.links.map((l) => l.name).join(", ") })
                              : t("No linked products")
                          }
                          className={`inline-block h-2.5 w-2.5 rounded-full ${p.links && p.links.length ? "bg-success" : "bg-foreground-subtle/40"}`}
                        />
                      </td>

                      <td className="p-3">
                        <select
                          aria-label={t("Category for {name}", { name: p.name })}
                          value={p.categoryId}
                          disabled={busy}
                          onChange={(e) => {
                            const nextCategoryId = e.target.value;
                            if (nextCategoryId && nextCategoryId !== p.categoryId) {
                              handleInlinePatch(p, { categoryId: nextCategoryId });
                            }
                          }}
                          className="min-w-[155px] w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground focus:border-accent focus:outline-none disabled:opacity-50"
                        >
                          {!categories.some((c) => c.id === p.categoryId) && p.category && (
                            <option value={p.categoryId}>{p.category.name}</option>
                          )}
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}{!c.isActive ? t(" (Inactive)") : ""}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td className="p-3">
                        <input
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          value={draft.salePrice}
                          disabled={busy}
                          onChange={(e) =>
                            setInlineDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...prev[p.id], salePrice: e.target.value },
                            }))
                          }
                          onBlur={() => handleInlineBlur(p, "salePrice")}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                          }}
                          className="w-20 rounded-lg border border-border bg-background px-2.5 py-1 font-mono font-semibold text-foreground focus:border-accent focus:outline-none"
                        />
                      </td>

                      <td className="p-3">
                        <input
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          value={draft.purchasePrice}
                          disabled={busy}
                          onChange={(e) =>
                            setInlineDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...prev[p.id], purchasePrice: e.target.value },
                            }))
                          }
                          onBlur={() => handleInlineBlur(p, "purchasePrice")}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                          }}
                          className="w-20 rounded-lg border border-border bg-background px-2.5 py-1 font-mono text-foreground focus:border-accent focus:outline-none"
                        />
                      </td>


                      <td className="p-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 font-mono font-bold ${p.isLowMargin
                            ? "bg-warning-subtle text-warning-foreground"
                            : "bg-success-subtle text-success-foreground"
                            }`}
                        >
                          {p.grossMarginPct.toFixed(1)}%
                        </span>
                      </td>

                      <td className="p-3 text-center">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleInlinePatch(p, { isStarred: !p.isStarred })}
                          title={t("Toggle FAV (favourite key on the POS)")}
                          className={`text-base transition-transform hover:scale-110 ${p.isStarred ? "text-warning" : "text-foreground-subtle"
                            }`}
                        >
                          {p.isStarred ? "★" : "☆"}
                        </button>
                      </td>

                      <td className="p-3 text-center">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleInlinePatch(p, { isActive: !p.isActive })}
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${p.isActive
                            ? "bg-success-subtle text-success-foreground"
                            : "bg-background-subtle text-foreground-muted border border-border"
                            }`}
                        >
                          {p.isActive ? t("Active") : t("Paused")}
                        </button>
                      </td>

                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProduct(p);
                            setDrawerOpen(true);
                          }}
                          className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-card-hover"
                        >
                          {t("Edit")}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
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
      </div>

      {/* Create / Edit Product Drawer */}
      <ProductFormDrawer
        lowMarginPct={lowMarginPct}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        product={editingProduct}
        categories={categories}
        taxes={taxes}
        revenueAccounts={revenueAccounts}
        branches={branches}
        defaultCategoryId={categoryId || undefined}
        onSaved={(saved, isNew) => {
          setToast({
            type: "success",
            message: `${isNew ? t("Created") : t("Updated")} "${saved.name}" (${formatDkk(saved.salePrice)})`,
            actionLabel: t("Undo"),
            onAction: handleUndo,
          });
          loadProducts();
          loadMeta();
        }}
      />
      <TaxChangeDialog block={taxBlock} onClose={() => setTaxBlock(null)} />
      <ConfirmDialog
        open={Boolean(bulkConfirm)}
        onClose={() => setBulkConfirm(null)}
        onConfirm={() => void applyBulk()}
        title={t("Change {count} products?", { count: selectedIds.length })}
        description={bulkConfirm?.text ?? ""}
        confirmLabel={t("Change products")}
        isBusy={bulkBusy}
      />

      {/* Import CSV / Excel Modal */}
      <ProductImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        categories={categories}
        onImported={(res: ProductImportResponse) => {
          const created = res.summary.createdCount ?? 0;
          const updated = res.summary.updatedCount ?? 0;
          const skipped = res.summary.skippedCount ?? 0;
          const errs = res.summary.errorCount ?? 0;
          setToast({
            type: errs > 0 ? "info" : "success",
            message: errs ? t("Imported \"{fileName}\": {created} created, {updated} updated, {skipped} skipped, {errs} failed.", { fileName: res.fileName, created, updated, skipped, errs }) : t("Imported \"{fileName}\": {created} created, {updated} updated, {skipped} skipped.", { fileName: res.fileName, created, updated, skipped }),
            actionLabel: created + updated > 0 ? t("Undo Import") : undefined,
            onAction: created + updated > 0 ? handleUndo : undefined,
          });
          void Promise.all([loadProducts(), loadMeta()]);
        }}
      />

      {/* Delta Sync Modal */}
      <ModalDrawer
        open={syncModalOpen}
        onClose={() => setSyncModalOpen(false)}
        title={t("POS Catalog Delta Sync Feed")}
        subtitle={t("The product changes the tills receive since a given version.")}
        variant="modal"
        size="lg"
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-center gap-2">
            <label htmlFor="products-since-version" className="font-semibold text-foreground">{t("Since Version:")}</label>
            <input id="products-since-version"
              type="number"
              min={0}
              value={sinceVersion}
              onChange={(e) => setSinceVersion(e.target.value)}
              className="w-24 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono"
            />
            <button
              type="button"
              onClick={runSyncDelta}
              className="rounded-lg bg-accent px-3 py-1.5 font-semibold text-white"
            >
              {t("Fetch Delta")}
            </button>
          </div>

          {deltaResult && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-foreground-muted">
                <span>
                  {t("Returned")} <strong className="text-foreground">{deltaResult.items.length}</strong> {t("changed SKU(s)")}
                </span>
                <span className="font-mono">{t("Latest version: {version}", { version: deltaResult.latestVersion })}</span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-border rounded-xl border border-border">
                {deltaResult.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between px-3 py-2">
                    <div>
                      <span className="font-semibold text-foreground">{item.name}</span>
                      <span className="ml-2 font-mono text-foreground-muted">#{item.barcode}</span>
                      {item.deletedAt && (
                        <span className="ml-2 rounded bg-error-subtle px-1.5 py-0.5 text-[10px] font-bold text-error">
                          {t("SOFT DELETED")}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-foreground-muted">v{item.version}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </ModalDrawer>
    </div>
  );
}
