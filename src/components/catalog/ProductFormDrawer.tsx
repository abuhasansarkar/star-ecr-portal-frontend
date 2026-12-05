"use client";

import React, { useState } from "react";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { api } from "@/lib/api";
import {
  computeProductPreviewMetrics,
  formatDateTime,
  formatDkk,
  getErrorMessage,
  parseMoneyInput,
} from "@/utils/format";
import type {
  Branch,
  Product,
  ProductCategory,
  ProductPayload,
  ProductPriceHistoryItem,
  RevenueAccount,
  TaxRate,
} from "@/types/api";

interface ProductFormDrawerProps {
  open: boolean;
  onClose: () => void;
  product: Product | null;
  categories: ProductCategory[];
  taxes: TaxRate[];
  revenueAccounts: RevenueAccount[];
  branches: Branch[];
  defaultCategoryId?: string;
  onSaved: (saved: Product, isNew: boolean) => void;
  onDeleted: (deletedId: string, hard: boolean) => void;
}

function ProductFormBody({
  onClose,
  product,
  categories,
  taxes,
  revenueAccounts,
  branches,
  defaultCategoryId,
  onSaved,
  onDeleted,
}: Omit<ProductFormDrawerProps, "open">) {
  const isEdit = Boolean(product);
  const defaultTax = taxes.find((t) => t.isDefault) || taxes[0];
  const defaultAcct = revenueAccounts.find((a) => a.isDefault) || revenueAccounts[0];

  const [tab, setTab] = useState<"details" | "history">("details");

  const [barcode, setBarcode] = useState(product?.barcode ?? "");
  const [name, setName] = useState(product?.name ?? "");
  const [sequence, setSequence] = useState(String(product?.sequence ?? 1));
  const [productCode, setProductCode] = useState(product?.productCode ?? "");
  const [unit, setUnit] = useState(product?.unit ?? "pcs");
  const [description, setDescription] = useState(product?.description ?? "");
  const [salePrice, setSalePrice] = useState(
    product ? product.salePrice.toFixed(2) : "0.00"
  );
  const [purchasePrice, setPurchasePrice] = useState(
    product ? product.purchasePrice.toFixed(2) : "0.00"
  );
  const [categoryId, setCategoryId] = useState(
    product?.categoryId || defaultCategoryId || categories[0]?.id || ""
  );
  const [taxId, setTaxId] = useState(product?.taxId || defaultTax?.id || "");
  const [revenueAccountId, setRevenueAccountId] = useState(
    product?.revenueAccountId || defaultAcct?.id || ""
  );
  const [branchId, setBranchId] = useState(product?.branchId || "");
  const [isTaxInclusive, setIsTaxInclusive] = useState(product?.isTaxInclusive ?? true);
  const [isStarred, setIsStarred] = useState(product?.isStarred ?? false);
  const [isActive, setIsActive] = useState(product?.isActive ?? true);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<ProductPriceHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [hardDelete, setHardDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const openHistoryTab = async () => {
    setTab("history");
    if (!product) return;
    setLoadingHistory(true);
    try {
      const res = await api.products.priceHistory(product.id);
      setHistory(res.data || []);
    } catch {
      setHistory([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const selectedTax = taxes.find((t) => t.id === taxId);
  const taxRatePct = selectedTax ? selectedTax.rate : product?.taxRate ?? 25;
  const preview = computeProductPreviewMetrics({
    salePrice,
    purchasePrice,
    taxRate: taxRatePct,
    isTaxInclusive,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!barcode.trim() || !name.trim() || !categoryId) {
      setError("Barcode, Product Name, and Category are required.");
      return;
    }

    const parsedSalePrice = parseMoneyInput(salePrice);
    const parsedPurchasePrice = parseMoneyInput(purchasePrice);
    if (parsedSalePrice === null || parsedSalePrice < 0) {
      setError("Sale price must be a valid non-negative number.");
      return;
    }
    if (parsedPurchasePrice === null || parsedPurchasePrice < 0) {
      setError("Purchase price must be a valid non-negative number.");
      return;
    }

    setSaving(true);
    try {
      const payload: ProductPayload = {
        barcode: barcode.trim(),
        name: name.trim(),
        sequence: Number.isFinite(Number(sequence)) ? Math.max(0, Math.trunc(Number(sequence))) : 0,
        productCode: productCode.trim() || null,
        unit: unit.trim() || "pcs",
        description: description.trim(),
        salePrice: parsedSalePrice,
        purchasePrice: parsedPurchasePrice,
        categoryId,
        taxId: taxId || null,
        revenueAccountId: revenueAccountId || null,
        branchId: branchId || null,
        isTaxInclusive,
        isStarred,
        isActive,
        ...(product ? { version: product.version } : {}),
      };

      const res = product
        ? await api.products.update(product.id, payload)
        : await api.products.create(payload);

      onSaved(res.data, !isEdit);
      onClose();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to save product."));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!product) return;
    setDeleting(true);
    try {
      await api.products.remove(product.id, hardDelete);
      setConfirmDeleteOpen(false);
      onDeleted(product.id, hardDelete);
      onClose();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Failed to delete product."));
      setConfirmDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <ModalDrawer
        open
        onClose={onClose}
        title={isEdit ? `Edit Product — ${product?.name}` : "New POS Product"}
        subtitle={
          isEdit
            ? `Version v${product?.version} • Barcode ${product?.barcode}`
            : "Configure POS item fields, Moms VAT & margin"
        }
        variant="drawer"
        size="lg"
        footer={
          tab === "details" ? (
            <div className="flex items-center justify-between gap-3">
              <div>
                {isEdit && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="rounded-xl border border-error/40 bg-error-subtle px-4 py-2 text-xs font-semibold text-error hover:bg-error/20 transition-colors"
                  >
                    Delete
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="product-editor-form"
                  disabled={saving}
                  className="rounded-xl bg-accent px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-accent/90 transition-colors disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          ) : null
        }
      >
        {isEdit && (
          <div className="mb-5 flex gap-2 border-b border-border pb-3">
            <button
              type="button"
              onClick={() => setTab("details")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === "details"
                  ? "bg-accent text-white"
                  : "text-foreground-muted hover:bg-card-hover hover:text-foreground"
              }`}
            >
              Product Details
            </button>
            <button
              type="button"
              onClick={openHistoryTab}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === "history"
                  ? "bg-accent text-white"
                  : "text-foreground-muted hover:bg-card-hover hover:text-foreground"
              }`}
            >
              Price History
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-error/40 bg-error-subtle px-4 py-3 text-xs font-medium text-error-foreground">
            {error}
          </div>
        )}

        {tab === "history" && product ? (
          <div className="space-y-3">
            {loadingHistory ? (
              <div className="py-10 text-center text-xs text-foreground-muted">
                Loading SAF-T price history...
              </div>
            ) : history.length === 0 ? (
              <div className="rounded-xl border border-border bg-background-subtle p-6 text-center text-xs text-foreground-muted">
                No historical price snapshots recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                {history.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-4 bg-background px-4 py-3 text-xs">
                    <div>
                      <div className="font-semibold text-foreground">
                        {item.validFrom} → {item.validTo || "Current"}
                      </div>
                      <div className="text-[11px] text-foreground-subtle">
                        Logged {formatDateTime(item.createdAt)}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-foreground">{formatDkk(item.priceInclVat)} incl. VAT</div>
                      <div className="text-[11px] text-foreground-muted">{formatDkk(item.priceExVat)} ex-VAT</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form id="product-editor-form" onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Barcode <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="100001"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Name <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="coke"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Sequence</label>
                <input
                  type="number"
                  min={0}
                  value={sequence}
                  onChange={(e) => setSequence(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Product Code</label>
                <input
                  type="text"
                  value={productCode}
                  onChange={(e) => setProductCode(e.target.value)}
                  placeholder="CAP01"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Unit</label>
                <input
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="pcs / cup"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">Description</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="coca cola"
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Sale price (DKK) <span className="text-error">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                  placeholder="10.00"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Purchase price (DKK) <span className="text-error">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder="8.00"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-background-subtle p-3 text-xs">
              <div>
                <div className="text-[10px] uppercase font-bold text-foreground-muted">Net (ex-VAT)</div>
                <div className="font-mono font-bold text-foreground">{formatDkk(preview.netPrice)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-foreground-muted">Gross (inc-VAT)</div>
                <div className="font-mono font-bold text-foreground">{formatDkk(preview.grossPrice)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-foreground-muted">Ex-VAT Margin</div>
                <div
                  className={`font-mono font-bold ${
                    preview.isLowMargin ? "text-warning" : "text-success"
                  }`}
                >
                  {preview.grossMarginPct.toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Category <span className="text-error">*</span>
                </label>
                <select
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="">Select category...</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Tax</label>
                <select
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="">Default 25% Moms</option>
                  {taxes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code ? `${t.code} · ` : ""}{t.name} ({t.rate}%)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Revenue account</label>
                <select
                  value={revenueAccountId}
                  onChange={(e) => setRevenueAccountId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="">Unassigned</option>
                  {revenueAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} · {acc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">Branch (Optional)</label>
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="">All merchant branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2">
              <label className="flex items-center gap-2 rounded-xl border border-border bg-background-subtle px-3 py-2.5 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={isTaxInclusive}
                  onChange={(e) => setIsTaxInclusive(e.target.checked)}
                  className="h-4 w-4 rounded accent-accent"
                />
                Is tax inclusive
              </label>

              <label className="flex items-center gap-2 rounded-xl border border-border bg-background-subtle px-3 py-2.5 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={isStarred}
                  onChange={(e) => setIsStarred(e.target.checked)}
                  className="h-4 w-4 rounded accent-accent"
                />
                Is starred
              </label>

              <label className="flex items-center gap-2 rounded-xl border border-border bg-background-subtle px-3 py-2.5 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-accent"
                />
                Is active
              </label>
            </div>
          </form>
        )}
      </ModalDrawer>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Product"
        description={`Soft-deleting "${product?.name}" keeps audit history and can be reverted with Undo. Enable permanent deletion only if this SKU was entered by mistake.`}
        confirmLabel={hardDelete ? "Permanently Delete" : "Soft Delete Product"}
        destructive
        isBusy={deleting}
      >
        <label className="flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={hardDelete}
            onChange={(e) => setHardDelete(e.target.checked)}
            className="h-4 w-4 rounded accent-error"
          />
          Delete permanently (cannot be undone; the product is removed from all registers, while past receipts keep their history)
        </label>
      </ConfirmDialog>
    </>
  );
}

export default function ProductFormDrawer(props: ProductFormDrawerProps) {
  if (!props.open) return null;
  const resetKey = `${props.product?.id ?? "new"}-${props.defaultCategoryId ?? "none"}-${props.product?.version ?? 0}`;
  return <ProductFormBody key={resetKey} {...props} />;
}
