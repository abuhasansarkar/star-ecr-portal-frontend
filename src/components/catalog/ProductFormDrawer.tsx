"use client";

import React, { useEffect, useState } from "react";
import LinkedProductsPicker from "@/components/catalog/LinkedProductsPicker";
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
  ProductLink,
  ProductPriceHistoryItem,
  RevenueAccount,
  TaxRate,
} from "@/types/api";

import { useT } from "@/i18n";

/** Till display limits, same as the API: 8-digit prices, 4-digit sequence, 8-character unit. */
export const MAX_PRICE_DKK = 999999.99;
export const MAX_SEQUENCE = 9999;
export const MAX_UNIT_LENGTH = 8;

interface ProductFormDrawerProps {
  open: boolean;
  onClose: () => void;
  product: Product | null;
  categories: ProductCategory[];
  taxes: TaxRate[];
  revenueAccounts: RevenueAccount[];
  branches: Branch[];
  defaultCategoryId?: string;
  lowMarginPct?: number;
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
  lowMarginPct,
  onSaved,
  onDeleted,
}: Omit<ProductFormDrawerProps, "open">) {
  const { t } = useT();
  const isEdit = Boolean(product);
  // Inactive VAT rates / accounts cannot be picked again, but a product keeps the one it already has.
  const pickableTaxes = taxes.filter((tax) => tax.isActive !== false || tax.id === product?.taxId);
  const pickableAccounts = revenueAccounts.filter((a) => a.isActive !== false || a.id === product?.revenueAccountId);
  const defaultTax = pickableTaxes.find((tax) => tax.isDefault) || pickableTaxes[0];
  const defaultAcct = pickableAccounts.find((a) => a.isDefault) || pickableAccounts[0];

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

  const [links, setLinks] = useState<ProductLink[]>(product?.links ?? []);
  const [lastChange, setLastChange] = useState<Product["lastChange"]>(product?.lastChange ?? null);
  const initialLinkIds = (product?.links ?? []).map((l) => l.id).join(",");

  // The list row has no "last changed by"; the detail call adds it (and fresh links).
  useEffect(() => {
    if (!product) return;
    let active = true;
    api.products
      .get(product.id)
      .then((res) => {
        if (!active) return;
        setLastChange(res.data.lastChange ?? null);
        if (res.data.links) setLinks(res.data.links);
      })
      .catch(() => {
        // the drawer still works without the extra details
      });
    return () => {
      active = false;
    };
  }, [product]);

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

  const selectedTax = taxes.find((tax) => tax.id === taxId);
  const taxRatePct = selectedTax ? selectedTax.rate : product?.taxRate ?? 25;
  const preview = computeProductPreviewMetrics({
    salePrice,
    purchasePrice,
    taxRate: taxRatePct,
    isTaxInclusive,
    lowMarginPct,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!barcode.trim() || !name.trim() || !categoryId) {
      setError(t("Barcode, Product Name, and Category are required."));
      return;
    }
    const seqNum = Number(sequence);
    if (!Number.isInteger(seqNum) || seqNum < 0 || seqNum > MAX_SEQUENCE) {
      setError(t("Sequence must be a whole number from 0 to 9999 (4 digits)."));
      return;
    }
    if (unit.trim().length > MAX_UNIT_LENGTH) {
      setError(t("Unit can be at most 8 characters."));
      return;
    }

    const parsedSalePrice = parseMoneyInput(salePrice);
    const parsedPurchasePrice = parseMoneyInput(purchasePrice);
    if (parsedSalePrice === null || parsedSalePrice < 0) {
      setError(t("Sale price must be a valid non-negative number."));
      return;
    }
    if (parsedPurchasePrice === null || parsedPurchasePrice < 0) {
      setError(t("Purchase price must be a valid non-negative number."));
      return;
    }
    if (parsedSalePrice > MAX_PRICE_DKK || parsedPurchasePrice > MAX_PRICE_DKK) {
      setError(t("Prices can have at most 8 digits (max 999.999,99 DKK)."));
      return;
    }

    setSaving(true);
    try {
      const payload: ProductPayload = {
        barcode: barcode.trim(),
        name: name.trim(),
        sequence: seqNum,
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

      let saved = res.data;
      const linkIds = links.map((l) => l.id);
      if (linkIds.join(",") !== initialLinkIds) {
        try {
          saved = (await api.products.setLinks(saved.id, linkIds)).data;
        } catch (err: unknown) {
          // The product itself is saved; say clearly that only the links failed.
          onSaved(saved, !isEdit);
          setError(getErrorMessage(err, t("The product was saved, but the linked products could not be saved.")));
          return;
        }
      }

      onSaved(saved, !isEdit);
      onClose();
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("Failed to save product.")));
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
      setError(getErrorMessage(err, t("Failed to delete product.")));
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
        title={isEdit ? t("Edit Product — {name}", { name: product?.name }) : t("New POS Product")}
        subtitle={
          isEdit
            ? t("Version v{version} • Barcode {barcode}", { version: product?.version, barcode: product?.barcode })
            : t("Configure POS item fields, Moms VAT & margin")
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
                    {t("Delete")}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors"
                >
                  {t("Cancel")}
                </button>
                <button
                  type="submit"
                  form="product-editor-form"
                  disabled={saving}
                  className="rounded-xl bg-accent px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-accent/90 transition-colors disabled:opacity-50"
                >
                  {saving ? t("Saving...") : t("Save")}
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
              {t("Product Details")}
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
              {t("Price History")}
            </button>
            {product ? (
              <span className="ml-auto self-center text-[11px] text-foreground-muted" data-testid="product-last-updated">
                {lastChange?.byName
                  ? t("Last updated {date} by {name}", { date: formatDateTime(lastChange.at), name: lastChange.byName })
                  : t("Last updated {date}", { date: formatDateTime(product.updatedAt) })}
              </span>
            ) : null}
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
                {t("Loading SAF-T price history...")}
              </div>
            ) : history.length === 0 ? (
              <div className="rounded-xl border border-border bg-background-subtle p-6 text-center text-xs text-foreground-muted">
                {t("No historical price snapshots recorded yet.")}
              </div>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                {history.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-4 bg-background px-4 py-3 text-xs">
                    <div>
                      <div className="font-semibold text-foreground">
                        {item.validFrom} → {item.validTo || t("Current")}
                      </div>
                      <div className="text-[11px] text-foreground-subtle">
                        {t("Logged")} {formatDateTime(item.createdAt)}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-foreground">{formatDkk(item.priceInclVat)} {t("incl. VAT")}</div>
                      <div className="text-[11px] text-foreground-muted">{formatDkk(item.priceExVat)} {t("ex-VAT")}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form id="product-editor-form" onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="productformdrawer-name" className="block text-xs font-semibold text-foreground mb-1">
                {t("Product name")} <span className="text-error">*</span>
              </label>
              <input id="productformdrawer-name"
                type="text"
                required
                maxLength={160}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("e.g. Coca-Cola 0,5 l bottle")}
                className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
              <div>
                <label htmlFor="productformdrawer-barcode" className="block text-xs font-semibold text-foreground mb-1">
                  {t("Barcode")} <span className="text-error">*</span>
                </label>
                <input id="productformdrawer-barcode"
                  type="text"
                  required
                  maxLength={64}
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="5740700000000"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="productformdrawer-sequence" className="block text-xs font-semibold text-foreground mb-1">{t("Sequence")}</label>
                <input id="productformdrawer-sequence"
                  type="number"
                  min={0}
                  max={MAX_SEQUENCE}
                  step={1}
                  value={sequence}
                  onChange={(e) => setSequence(e.target.value.slice(0, 4))}
                  placeholder="0001"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="productformdrawer-unit" className="block text-xs font-semibold text-foreground mb-1">{t("Unit")}</label>
                <input id="productformdrawer-unit"
                  type="text"
                  maxLength={MAX_UNIT_LENGTH}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder={t("pcs / cup")}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
              <div>
                <label htmlFor="productformdrawer-product-code" className="block text-xs font-semibold text-foreground mb-1">{t("Product Code")}</label>
                <input id="productformdrawer-product-code"
                  type="text"
                  maxLength={30}
                  value={productCode}
                  onChange={(e) => setProductCode(e.target.value)}
                  placeholder="CAP01"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="productformdrawer-description" className="block text-xs font-semibold text-foreground mb-1">{t("Description")}</label>
                <input id="productformdrawer-description"
                  type="text"
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t("coca cola")}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="productformdrawer-sale-price-dkk" className="block text-xs font-semibold text-foreground mb-1">
                  {t("Sale price (DKK)")} <span className="text-error">*</span>
                </label>
                <input id="productformdrawer-sale-price-dkk"
                  type="number"
                  min={0}
                  max={MAX_PRICE_DKK}
                  step="0.01"
                  required
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                  placeholder="10.00"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="productformdrawer-purchase-price-dkk" className="block text-xs font-semibold text-foreground mb-1">
                  {t("Purchase price (DKK)")} <span className="text-error">*</span>
                </label>
                <input id="productformdrawer-purchase-price-dkk"
                  type="number"
                  min={0}
                  max={MAX_PRICE_DKK}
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
                <div className="text-[10px] uppercase font-bold text-foreground-muted">{t("Net (ex-VAT)")}</div>
                <div className="font-mono font-bold text-foreground">{formatDkk(preview.netPrice)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-foreground-muted">{t("Gross (inc-VAT)")}</div>
                <div className="font-mono font-bold text-foreground">{formatDkk(preview.grossPrice)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-foreground-muted">{t("Ex-VAT Margin")}</div>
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
                <label htmlFor="productformdrawer-category" className="block text-xs font-semibold text-foreground mb-1">
                  {t("Category")} <span className="text-error">*</span>
                </label>
                <select id="productformdrawer-category"
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="">{t("Select category...")}</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="productformdrawer-tax" className="block text-xs font-semibold text-foreground mb-1">{t("Tax")}</label>
                <select id="productformdrawer-tax"
                  value={taxId}
                  onChange={(e) => setTaxId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="">{t("Default 25% Moms")}</option>
                  {pickableTaxes.map((tax) => (
                    <option key={tax.id} value={tax.id}>
                      {tax.code ? `${tax.code} · ` : ""}{tax.name} ({tax.rate}%){tax.isActive === false ? ` · ${t("inactive")}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="productformdrawer-revenue-account" className="block text-xs font-semibold text-foreground mb-1">{t("Revenue account")}</label>
                <select id="productformdrawer-revenue-account"
                  value={revenueAccountId}
                  onChange={(e) => setRevenueAccountId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="">{t("Unassigned")}</option>
                  {pickableAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} · {acc.name}{acc.isActive === false ? ` · ${t("inactive")}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="productformdrawer-branch-optional" className="block text-xs font-semibold text-foreground mb-1">{t("Branch (Optional)")}</label>
                <select id="productformdrawer-branch-optional"
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:border-accent focus:outline-none"
                >
                  <option value="">{t("All merchant branches")}</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <LinkedProductsPicker productId={product?.id ?? null} links={links} onChange={setLinks} />

            <div className="grid grid-cols-3 gap-3 pt-2">
              <label className="flex items-center gap-2 rounded-xl border border-border bg-background-subtle px-3 py-2.5 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={isTaxInclusive}
                  onChange={(e) => setIsTaxInclusive(e.target.checked)}
                  className="h-4 w-4 rounded accent-accent"
                />
                {t("Is tax inclusive")}
              </label>

              <label className="flex items-center gap-2 rounded-xl border border-border bg-background-subtle px-3 py-2.5 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={isStarred}
                  onChange={(e) => setIsStarred(e.target.checked)}
                  className="h-4 w-4 rounded accent-accent"
                />
                {t("Is starred")}
              </label>

              <label className="flex items-center gap-2 rounded-xl border border-border bg-background-subtle px-3 py-2.5 text-xs font-semibold text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-accent"
                />
                {t("Is active")}
              </label>
            </div>
          </form>
        )}
      </ModalDrawer>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
        title={t("Delete Product")}
        description={t("Soft-deleting \"{name}\" keeps audit history and can be reverted with Undo. Enable permanent deletion only if this SKU was entered by mistake.", { name: product?.name })}
        confirmLabel={hardDelete ? t("Permanently Delete") : t("Soft Delete Product")}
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
