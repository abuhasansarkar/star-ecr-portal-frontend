"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { DEMO_TOOLS_ENABLED } from "@/lib/features";
import { formatDkk, getErrorMessage, parseMoneyInput } from "@/utils/format";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ProductFormDrawer from "@/components/catalog/ProductFormDrawer";
import ProductImportModal from "@/components/catalog/ProductImportModal";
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
export default function ProductsCatalogPage() {
  const { t } = useT();
  const [data, setData] = useState<ProductListResponse | null>(null);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [taxes, setTaxes] = useState<TaxRate[]>([]);
  const [revenueAccounts, setRevenueAccounts] = useState<RevenueAccount[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [syncStatus, setSyncStatus] = useState<RegisterSyncStatus | null>(null);

  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [starredOnly, setStarredOnly] = useState(false);
  const [lowMarginOnly, setLowMarginOnly] = useState(false);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [sortBy, setSortBy] = useState<"sequence" | "name" | "barcode" | "salePrice" | "purchasePrice" | "updatedAt">("sequence");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Inline edits keyed by productId
  const [inlineDrafts, setInlineDrafts] = useState<
    Record<string, { salePrice: string; purchasePrice: string; sequence: string }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);

  // Selection & Bulk Update
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkType, setBulkType] = useState<BulkUpdateOperation["type"]>("sale_price_percent");
  const [bulkValue, setBulkValue] = useState("10");
  const [bulkSelectId, setBulkSelectId] = useState("");
  const [bulkBool, setBulkBool] = useState(true);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Drawer, Import Modal, Export Menu & Delta Sync Modal
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [sinceVersion, setSinceVersion] = useState("0");
  const [deltaResult, setDeltaResult] = useState<ProductSyncDeltaResponse | null>(null);

  const loadMeta = useCallback(async () => {
    try {
      const [catRes, taxRes, acctRes, branchRes, regRes] = await Promise.all([
        api.categories.list({ includeInactive: true }),
        api.taxes.list(),
        api.revenueAccounts.list(),
        api.branches.list(),
        api.registers.syncStatus(),
      ]);
      setCategories(catRes.data || []);
      setTaxes(taxRes.data || []);
      setRevenueAccounts(acctRes.data || []);
      setBranches(branchRes.data || []);
      setSyncStatus(regRes.data || null);
    } catch {
      // ignore meta errors here; product call shows main feedback
    }
  }, []);

  const loadProducts = useCallback(async () => {
    try {
      const res = await api.products.list({
        q: q.trim() || undefined,
        categoryId: categoryId || undefined,
        starredOnly: starredOnly || undefined,
        lowMarginOnly: lowMarginOnly || undefined,
        includeInactive: includeInactive || undefined,
        sortBy,
        sortDir,
        page,
        limit: 50,
      });
      setData(res.data);

      const drafts: Record<string, { salePrice: string; purchasePrice: string; sequence: string }> = {};
      for (const item of res.data.items) {
        drafts[item.id] = {
          salePrice: item.salePrice.toFixed(2),
          purchasePrice: item.purchasePrice.toFixed(2),
          sequence: String(item.sequence),
        };
      }
      setInlineDrafts(drafts);
      setSelectedIds([]);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to load catalog.")) });
    } finally {
      setLoading(false);
    }
  }, [q, categoryId, starredOnly, lowMarginOnly, includeInactive, sortBy, sortDir, page, t]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.categories.list({ includeInactive: true }),
      api.taxes.list(),
      api.revenueAccounts.list(),
      api.branches.list(),
      api.registers.syncStatus(),
    ])
      .then(([catRes, taxRes, acctRes, branchRes, regRes]) => {
        if (!active) return;
        setCategories(catRes.data || []);
        setTaxes(taxRes.data || []);
        setRevenueAccounts(acctRes.data || []);
        setBranches(branchRes.data || []);
        setSyncStatus(regRes.data || null);
      })
      .catch(() => {
        // ignore meta errors here; product call shows main feedback
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    api.products
      .list({
        q: q.trim() || undefined,
        categoryId: categoryId || undefined,
        starredOnly: starredOnly || undefined,
        lowMarginOnly: lowMarginOnly || undefined,
        includeInactive: includeInactive || undefined,
        sortBy,
        sortDir,
        page,
        limit: 50,
      })
      .then((res) => {
        if (!active) return;
        setData(res.data);
        const drafts: Record<string, { salePrice: string; purchasePrice: string; sequence: string }> = {};
        for (const item of res.data.items) {
          drafts[item.id] = {
            salePrice: item.salePrice.toFixed(2),
            purchasePrice: item.purchasePrice.toFixed(2),
            sequence: String(item.sequence),
          };
        }
        setInlineDrafts(drafts);
        setSelectedIds([]);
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
  }, [q, categoryId, starredOnly, lowMarginOnly, includeInactive, sortBy, sortDir, page, t]);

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

  const handleInlinePatch = async (product: Product, patch: Partial<ProductPayload>) => {
    setSavingId(product.id);
    try {
      await api.products.update(product.id, {
        ...patch,
        version: product.version,
      });
      setToast({
        type: "success",
        message: `Updated ${product.name}`,
        actionLabel: t("Undo"),
        onAction: handleUndo,
      });
      await Promise.all([loadProducts(), loadMeta()]);
    } catch (err: unknown) {
      const statusCode = err instanceof ApiError ? err.statusCode : undefined;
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
    const draft = inlineDrafts[product.id];
    if (!draft) return;

    if (field === "sequence") {
      const rawSeq = draft.sequence.trim();
      const parsedSeq = Number(rawSeq);
      if (!rawSeq || !Number.isFinite(parsedSeq) || parsedSeq < 0) {
        setInlineDrafts((prev) => ({
          ...prev,
          [product.id]: { ...draft, sequence: String(product.sequence) },
        }));
        return;
      }
      const nextSeq = Math.trunc(parsedSeq);
      if (nextSeq === product.sequence) return;
      handleInlinePatch(product, { sequence: nextSeq });
      return;
    }

    const parsed = parseMoneyInput(draft[field]);
    if (parsed === null || parsed < 0) {
      setInlineDrafts((prev) => ({
        ...prev,
        [product.id]: { ...draft, [field]: product[field].toFixed(2) },
      }));
      return;
    }
    if (Math.abs(parsed - product[field]) < 0.0001) return;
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
        includeInactive: includeInactive || undefined,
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

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;

    let operation: BulkUpdateOperation;
    switch (bulkType) {
      case "sale_price_percent":
        operation = { type: "sale_price_percent", percent: Number(bulkValue) };
        break;
      case "purchase_price_percent":
        operation = { type: "purchase_price_percent", percent: Number(bulkValue) };
        break;
      case "sale_price_fixed":
        operation = { type: "sale_price_fixed", salePrice: bulkValue };
        break;
      case "category":
        if (!bulkSelectId) return;
        operation = { type: "category", categoryId: bulkSelectId };
        break;
      case "tax":
        operation = { type: "tax", taxId: bulkSelectId || null };
        break;
      case "revenue_account":
        operation = { type: "revenue_account", revenueAccountId: bulkSelectId || null };
        break;
      case "is_tax_inclusive":
        operation = { type: "is_tax_inclusive", isTaxInclusive: bulkBool };
        break;
      case "is_starred":
        operation = { type: "is_starred", isStarred: bulkBool };
        break;
      case "is_active":
        operation = { type: "is_active", isActive: bulkBool };
        break;
    }

    setBulkBusy(true);
    try {
      const res = await api.products.bulkUpdate(selectedIds, operation);
      setToast({
        type: "success",
        message: t("Bulk updated {updatedCount} product(s).", { updatedCount: res.data.updatedCount }),
        actionLabel: t("Undo Bulk Change"),
        onAction: handleUndo,
      });
      await Promise.all([loadProducts(), loadMeta()]);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Bulk update failed.")) });
    } finally {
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
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
            {t("Avg Ex-VAT Margin")}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-foreground">
            {data?.summary.avgGrossMargin ?? 0}%
          </div>
          <div className="text-xs text-foreground-subtle mt-0.5">{t("Low-margin alert below 60%")}</div>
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
            {syncStatus ? `${syncStatus.syncRatePct}%` : "100%"}
          </div>
          <button
            type="button"
            onClick={() => {
              setSyncModalOpen(true);
              runSyncDelta();
            }}
            className="mt-0.5 text-xs font-semibold text-accent hover:underline"
          >
            {t("Inspect Delta Feed (v")}{syncStatus?.latestCatalogVersion ?? 0}) →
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
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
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
              Low Margin (&lt;60%)
            </label>

            <label className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background-subtle px-3 py-2 text-xs font-semibold text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => {
                  setIncludeInactive(e.target.checked);
                  setPage(1);
                }}
                className="accent-accent"
              />
              {t("Include Inactive")}
            </label>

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
              className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors"
            >
              {t("↶ Undo Last")}
            </button>
            {DEMO_TOOLS_ENABLED && (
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
                className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors disabled:opacity-50"
              >
                {exporting ? t("Exporting...") : t("↓ Export ▾")}
              </button>
              {exportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setExportMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 z-30 mt-1.5 w-56 rounded-xl border border-border bg-card p-1.5 shadow-xl text-xs">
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
                      CSV (.csv, Danish ;) — Filtered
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
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-accent/90 transition-colors"
            >
              {t("+ New Product")}
            </button>
          </div>
        </div>

        {/* Sticky Bulk Update Bar */}
        {selectedIds.length > 0 && (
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
                onChange={(e) => setBulkType(e.target.value as BulkUpdateOperation["type"])}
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
                    type="number"
                    min={bulkType === "sale_price_fixed" ? 0 : -99}
                    step={bulkType === "sale_price_fixed" ? "0.01" : "0.1"}
                    value={bulkValue}
                    onChange={(e) => setBulkValue(e.target.value)}
                    placeholder={bulkType === "sale_price_fixed" ? "49.00" : "10"}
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
                  {taxes.map((tax) => (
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
                  {revenueAccounts.map((a) => (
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
                <th className="p-3">{t("Category")}</th>
                <th className="p-3">{t("Sale Price")}</th>
                <th className="p-3">{t("Purchase")}</th>
                <th className="p-3">{t("Tax / Incl.")}</th>
                <th className="p-3">{t("Margin")}</th>
                <th className="p-3 text-center">{t("POS ★")}</th>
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
                      Click &quot;+ New Product&quot; or import a spreadsheet to populate your POS catalog.
                    </div>
                  </td>
                </tr>
              ) : (
                items.map((p) => {
                  const draft = inlineDrafts[p.id] || {
                    salePrice: p.salePrice.toFixed(2),
                    purchasePrice: p.purchasePrice.toFixed(2),
                    sequence: String(p.sequence),
                  };
                  const busy = savingId === p.id;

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
                              [p.id]: { ...draft, sequence: e.target.value },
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
                          type="number"
                          min={0}
                          step="0.01"
                          value={draft.salePrice}
                          disabled={busy}
                          onChange={(e) =>
                            setInlineDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, salePrice: e.target.value },
                            }))
                          }
                          onBlur={() => handleInlineBlur(p, "salePrice")}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                          }}
                          className="w-24 rounded-lg border border-border bg-background px-2.5 py-1 font-mono font-semibold text-foreground focus:border-accent focus:outline-none"
                        />
                      </td>

                      <td className="p-3">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={draft.purchasePrice}
                          disabled={busy}
                          onChange={(e) =>
                            setInlineDrafts((prev) => ({
                              ...prev,
                              [p.id]: { ...draft, purchasePrice: e.target.value },
                            }))
                          }
                          onBlur={() => handleInlineBlur(p, "purchasePrice")}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                          }}
                          className="w-24 rounded-lg border border-border bg-background px-2.5 py-1 font-mono text-foreground focus:border-accent focus:outline-none"
                        />
                      </td>

                      <td className="p-3">
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label={t("Tax for {name}", { name: p.name })}
                            value={p.taxId || ""}
                            disabled={busy}
                            onChange={(e) => {
                              const nextTaxId = e.target.value || null;
                              if (nextTaxId !== (p.taxId || null)) {
                                const matched = taxes.find((tax) => tax.id === nextTaxId);
                                handleInlinePatch(p, {
                                  taxId: nextTaxId,
                                  ...(matched ? { taxRate: matched.rate } : {}),
                                });
                              }
                            }}
                            className="w-28 rounded-lg border border-border bg-background px-2 py-1 text-xs font-mono text-foreground focus:border-accent focus:outline-none disabled:opacity-50"
                          >
                            {!p.taxId && <option value="">{p.taxRate}{t("% Custom")}</option>}
                            {taxes.map((tax) => (
                              <option key={tax.id} value={tax.id}>
                                {tax.rate}% {tax.code || tax.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleInlinePatch(p, { isTaxInclusive: !p.isTaxInclusive })}
                            title={t("Toggle tax-inclusive pricing")}
                            className="rounded-lg border border-border bg-background-subtle px-2 py-1 text-[10px] font-bold text-foreground-muted hover:text-foreground"
                          >
                            {p.isTaxInclusive ? t("Incl") : t("Excl")}
                          </button>
                        </div>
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
                          title={t("Toggle POS quick-key star")}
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
        {data && data.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs">
            <span className="text-foreground-muted">
              {t("Page")} {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total} items)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-border px-3 py-1 font-semibold disabled:opacity-40"
              >
                {t("Previous")}
              </button>
              <button
                type="button"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-border px-3 py-1 font-semibold disabled:opacity-40"
              >
                {t("Next")}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Product Drawer */}
      <ProductFormDrawer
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
        onDeleted={(_id, hard) => {
          setToast({
            type: "info",
            message: hard ? t("Product permanently deleted.") : t("Product soft-deleted."),
            actionLabel: hard ? undefined : t("Undo"),
            onAction: hard ? undefined : handleUndo,
          });
          loadProducts();
          loadMeta();
        }}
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
        subtitle={t("Verify incremental updates returned to terminals (/api/v1/products/sync)")}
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
                <span className="font-mono">latestVersion = {deltaResult.latestVersion}</span>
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
