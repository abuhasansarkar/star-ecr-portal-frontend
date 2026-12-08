"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDkk, getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import type { ProductCategory } from "@/types/api";

import { useT } from "@/i18n";
import { CardSkeleton } from "@/components/ui/primitives";
interface BatchRow {
  barcode: string;
  name: string;
  salePrice: string;
  purchasePrice: string;
  isStarred: boolean;
}

export default function CategoriesPage() {
  const { t } = useT();
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [includeInactive, setIncludeInactive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Category Form Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ProductCategory | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [catName, setCatName] = useState("");
  const [catCode, setCatCode] = useState("");
  const [catSeq, setCatSeq] = useState("1");
  const [catActive, setCatActive] = useState(true);
  const [savingCat, setSavingCat] = useState(false);

  // Batch Multi-Product Add Modal
  const [batchCategory, setBatchCategory] = useState<ProductCategory | null>(null);
  const [batchRows, setBatchRows] = useState<BatchRow[]>([
    { barcode: "", name: "", salePrice: "25.00", purchasePrice: "8.00", isStarred: false },
    { barcode: "", name: "", salePrice: "35.00", purchasePrice: "10.00", isStarred: false },
  ]);
  const [savingBatch, setSavingBatch] = useState(false);

  // Delete Category Dialog
  const [deleteTarget, setDeleteTarget] = useState<ProductCategory | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadCategories = useCallback(async () => {
    try {
      const res = await api.categories.list({ includeProducts: true, includeInactive });
      setCategories(res.data || []);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to load categories.")) });
    } finally {
      setLoading(false);
    }
  }, [includeInactive, t]);

  useEffect(() => {
    let active = true;
    api.categories
      .list({ includeProducts: true, includeInactive })
      .then((res) => {
        if (active) setCategories(res.data || []);
      })
      .catch((err: unknown) => {
        if (active) setToast({ type: "error", message: getErrorMessage(err, t("Failed to load categories.")) });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [includeInactive, t]);

  const openCreateCategory = () => {
    setEditingCategory(null);
    setCatName("");
    setCatCode("");
    setCatSeq(String(categories.length + 1));
    setCatActive(true);
    setCatModalOpen(true);
  };

  const openEditCategory = (cat: ProductCategory) => {
    setEditingCategory(cat);
    setCatName(cat.name);
    setCatCode(cat.categoryCode || "");
    setCatSeq(String(cat.sequence ?? 0));
    setCatActive(cat.isActive);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCat(true);
    try {
      if (editingCategory) {
        await api.categories.update(editingCategory.id, {
          name: catName.trim(),
          categoryCode: catCode.trim() || null,
          sequence: Number(catSeq) || 0,
          isActive: catActive,
        });
        setToast({ type: "success", message: `Category "${catName}" updated.` });
      } else {
        await api.categories.create({
          name: catName.trim(),
          categoryCode: catCode.trim() || null,
          sequence: Number(catSeq) || 0,
          isActive: catActive,
        });
        setToast({ type: "success", message: `Category "${catName}" created.` });
      }
      setCatModalOpen(false);
      await loadCategories();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to save category.")) });
    } finally {
      setSavingCat(false);
    }
  };

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchCategory) return;
    const valid = batchRows.filter((r) => r.barcode.trim() && r.name.trim());
    if (valid.length === 0) {
      setToast({ type: "error", message: t("Enter at least one product with barcode and name.") });
      return;
    }

    setSavingBatch(true);
    try {
      const res = await api.categories.batchCreateProducts(
        batchCategory.id,
        valid.map((r) => ({
          barcode: r.barcode.trim(),
          name: r.name.trim(),
          salePrice: r.salePrice,
          purchasePrice: r.purchasePrice,
          isStarred: r.isStarred,
          isTaxInclusive: true,
          isActive: true,
        }))
      );
      setToast({
        type: "success",
        message: t("Added {length} product(s) to \"{name}\".", { length: res.data.length, name: batchCategory.name }),
      });
      setBatchCategory(null);
      await loadCategories();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Batch product creation failed.")) });
    } finally {
      setSavingBatch(false);
    }
  };

  const handleToggleActive = async (cat: ProductCategory) => {
    setTogglingId(cat.id);
    try {
      await api.categories.update(cat.id, { isActive: !cat.isActive });
      setToast({
        type: "success",
        message: cat.isActive
          ? t("\"{name}\" is now inactive and hidden on the tills.", { name: cat.name })
          : t("\"{name}\" is active again.", { name: cat.name }),
      });
      await loadCategories();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not change the category status.")) });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteCategory = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.categories.remove(deleteTarget.id);
      setToast({
        type: "info",
        message: res.data?.archived
          ? t("Archived category \"{name}\". It is kept hidden because deleted products in past receipts still reference it.", { name: deleteTarget.name })
          : t("Deleted category \"{name}\".", { name: deleteTarget.name }),
      });
      setDeleteTarget(null);
      await loadCategories();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Cannot delete category.")) });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-foreground">Category Menus &amp; Multi-Product Groups</h2>
          <p className="text-xs text-foreground-muted">
            {t("Organize multiple POS products under each category and batch-create SKUs together.")}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              className="accent-accent"
            />
            {t("Show Inactive")}
          </label>
          <button
            type="button"
            onClick={openCreateCategory}
            className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-accent/90"
          >
            {t("+ New Category")}
          </button>
        </div>
      </div>

      {loading ? (
        <CardSkeleton count={4} className="h-16" />
      ) : categories.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center space-y-3">
          <div className="text-base font-bold text-foreground">{t("No Categories Yet")}</div>
          <p className="text-xs text-foreground-muted">{t("Create your first category (e.g. Drinks, Bakery) or seed demo data from Overview.")}</p>
          <button
            type="button"
            onClick={openCreateCategory}
            className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
          >
            {t("Create Category")}
          </button>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {categories.map((cat) => (
            <div key={cat.id} className={`rounded-2xl border border-border bg-card shadow-xs overflow-hidden flex flex-col ${cat.isActive ? "" : "opacity-60"}`}>
              <div className="flex items-center justify-between gap-3 border-b border-border bg-background-subtle px-5 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-foreground truncate">{cat.name}</h3>
                    {cat.categoryCode && (
                      <span className="rounded bg-card border border-border px-2 py-0.5 font-mono text-[10px] font-bold text-foreground-muted">
                        {cat.categoryCode}
                      </span>
                    )}
                    <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[10px] font-bold text-accent">
                      {(cat.products || []).length} product(s)
                    </span>
                  </div>
                  <div className="text-[11px] text-foreground-subtle mt-0.5">
                    {t("Sequence #")}{cat.sequence}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setBatchCategory(cat);
                      setBatchRows([
                        { barcode: "", name: "", salePrice: "25.00", purchasePrice: "8.00", isStarred: false },
                        { barcode: "", name: "", salePrice: "35.00", purchasePrice: "10.00", isStarred: false },
                      ]);
                    }}
                    className="rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-accent/90"
                  >
                    {t("+ Batch Products")}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditCategory(cat)}
                    className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-semibold text-foreground hover:bg-card-hover"
                  >
                    {t("Edit")}
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={cat.isActive}
                    aria-label={t("{name} is active", { name: cat.name })}
                    disabled={togglingId === cat.id}
                    onClick={() => handleToggleActive(cat)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                      cat.isActive
                        ? "border-success/30 bg-success-subtle text-success-foreground"
                        : "border-border bg-background-subtle text-foreground-muted"
                    }`}
                  >
                    <span aria-hidden className={`h-2 w-2 rounded-full ${cat.isActive ? "bg-success" : "bg-foreground-subtle"}`} />
                    {cat.isActive ? t("Active") : t("Inactive")}
                  </button>
                </div>
              </div>

              <div className="divide-y divide-border flex-1">
                {!cat.products || cat.products.length === 0 ? (
                  <div className="p-6 text-center text-xs text-foreground-muted">
                    {t("No products assigned to this category yet.")}
                  </div>
                ) : (
                  cat.products.map((prod) => (
                    <div key={prod.id} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground truncate">
                          {prod.isStarred && <span className="text-warning mr-1">★</span>}
                          {prod.name}
                        </div>
                        <div className="font-mono text-[11px] text-foreground-muted">
                          #{prod.barcode} • {t("Margin")} {prod.grossMarginPct.toFixed(1)}%
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-foreground">{formatDkk(prod.salePrice)}</div>
                        <div className="text-[10px] text-foreground-subtle">
                          {t("Cost")} {formatDkk(prod.purchasePrice)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Category Modal */}
      <ModalDrawer
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCategory ? t("Edit Category — {name}", { name: editingCategory.name }) : t("New Product Category")}
        variant="modal"
        size="md"
        footer={
          <div className="flex items-center justify-between gap-2">
            <div>
              {editingCategory ? (
                <button
                  type="button"
                  onClick={() => {
                    setCatModalOpen(false);
                    setDeleteTarget(editingCategory);
                  }}
                  className="rounded-xl border border-error/30 bg-error-subtle px-4 py-2 text-xs font-semibold text-error hover:bg-error/20"
                >
                  {t("Delete category")}
                </button>
              ) : null}
            </div>
            <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              {t("Cancel")}
            </button>
            <button
              type="submit"
              form="category-form"
              disabled={savingCat}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {savingCat ? t("Saving...") : t("Save Category")}
            </button>
            </div>
          </div>
        }
      >
        <form id="category-form" onSubmit={handleSaveCategory} className="space-y-4 text-xs">
          <div>
            <label htmlFor="categories-category-name" className="block font-semibold text-foreground mb-1">{t("Category Name *")}</label>
            <input id="categories-category-name"
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder={t("Cold Drinks")}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="categories-category-code" className="block font-semibold text-foreground mb-1">{t("Category Code")}</label>
              <input id="categories-category-code"
                type="text"
                value={catCode}
                onChange={(e) => setCatCode(e.target.value)}
                placeholder="BEV"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground"
              />
            </div>
            <div>
              <label htmlFor="categories-sequence" className="block font-semibold text-foreground mb-1">{t("Sequence")}</label>
              <input id="categories-sequence"
                type="number"
                min={0}
                value={catSeq}
                onChange={(e) => setCatSeq(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={catActive}
              onChange={(e) => setCatActive(e.target.checked)}
              className="accent-accent"
            />
            {t("Active category")}
          </label>
        </form>
      </ModalDrawer>

      {/* Batch Add Multiple Products Modal */}
      <ModalDrawer
        open={Boolean(batchCategory)}
        onClose={() => setBatchCategory(null)}
        title={t("Batch Add Products → {name}", { name: batchCategory?.name || "" })}
        subtitle={t("Add multiple products to this category at once")}
        variant="modal"
        size="xl"
        footer={
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                setBatchRows((prev) => [
                  ...prev,
                  { barcode: "", name: "", salePrice: "25.00", purchasePrice: "8.00", isStarred: false },
                ])
              }
              className="rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-hover"
            >
              {t("+ Add Another Row")}
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setBatchCategory(null)}
                className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
              >
                {t("Cancel")}
              </button>
              <button
                type="submit"
                form="batch-products-form"
                disabled={savingBatch}
                className="rounded-xl bg-accent px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {savingBatch ? t("Creating...") : t("Create All Products")}
              </button>
            </div>
          </div>
        }
      >
        <form id="batch-products-form" onSubmit={handleBatchSubmit} className="space-y-3 text-xs">
          {batchRows.map((row, idx) => (
            <div key={idx} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center rounded-xl border border-border bg-background-subtle p-2.5">
              <input
                type="text"
                placeholder={t("Barcode *")}
                value={row.barcode}
                onChange={(e) =>
                  setBatchRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, barcode: e.target.value } : r))
                  )
                }
                className="col-span-2 sm:col-span-2 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono"
              />
              <input
                type="text"
                placeholder={t("Product Name *")}
                value={row.name}
                onChange={(e) =>
                  setBatchRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r))
                  )
                }
                className="col-span-2 sm:col-span-4 rounded-lg border border-border bg-background px-2.5 py-1.5"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                placeholder={t("Sale (25.00)")}
                value={row.salePrice}
                onChange={(e) =>
                  setBatchRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, salePrice: e.target.value } : r))
                  )
                }
                className="col-span-1 sm:col-span-2 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                placeholder={t("Cost (8.00)")}
                value={row.purchasePrice}
                onChange={(e) =>
                  setBatchRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, purchasePrice: e.target.value } : r))
                  )
                }
                className="col-span-1 sm:col-span-2 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono"
              />
              <label className="col-span-1 sm:col-span-1 flex items-center justify-center gap-1 cursor-pointer" title={t("Starred")}>
                <input
                  type="checkbox"
                  checked={row.isStarred}
                  onChange={(e) =>
                    setBatchRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, isStarred: e.target.checked } : r))
                    )
                  }
                  className="accent-warning"
                />
                ★
              </label>
              <button
                type="button"
                disabled={batchRows.length <= 1}
                onClick={() => setBatchRows((prev) => prev.filter((_, i) => i !== idx))}
                className="col-span-1 text-error font-bold disabled:opacity-30"
                title={t("Remove row")}
              >
                ✕
              </button>
            </div>
          ))}
        </form>
      </ModalDrawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteCategory}
        title={t("Delete Category")}
        description={t("Delete \"{name}\"? Categories with products must have them moved first. If only deleted products reference it, the category is archived instead.", { name: deleteTarget?.name })}
        confirmLabel={t("Delete Category")}
        destructive
        isBusy={deleting}
      />
    </div>
  );
}
