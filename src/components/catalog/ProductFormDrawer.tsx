"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import LinkedProductsPicker from "@/components/catalog/LinkedProductsPicker";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { useLatched } from "@/components/ui/presence";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { api, ApiError } from "@/lib/api";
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
import { danishDay } from "@/utils/danishDate";

/** Till display limits, same as the API: prices up to 9999.99, 4-digit sequence, 8-character unit, 20-character barcode. */
export const MAX_PRICE_DKK = 9999.99;
export const MAX_SEQUENCE = 9999;
export const MAX_UNIT_LENGTH = 8;
export const MAX_BARCODE_LENGTH = 20;

/** Sent by the API (409) when a sold product's VAT would change before a Z-report closes the period. */
export interface TaxChangeBlock {
  code: "TAX_CHANGE_NEEDS_Z_REPORT";
  currentTax: string;
  productIds: string[];
  registers: { scopeKey: string; deviceId: string | null; name: string }[];
}

export function taxChangeBlockOf(err: unknown): TaxChangeBlock | null {
  if (!(err instanceof ApiError) || err.statusCode !== 409) return null;
  const info = (err.errors ?? [])[0] as Partial<TaxChangeBlock> | undefined;
  return info?.code === "TAX_CHANGE_NEEDS_Z_REPORT" ? (info as TaxChangeBlock) : null;
}

/** "Run a Z-report before changing the tax rate" (shown by the product editor and the bulk tax action). */
export function TaxChangeDialog({ block, onClose }: { block: TaxChangeBlock | null; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const only = block && block.registers.length === 1 ? block.registers[0] : null;
  return (
    <ConfirmDialog
      open={Boolean(block)}
      onClose={onClose}
      onConfirm={() => {
        onClose();
        router.push(only ? `/dashboard/reports?scope=${encodeURIComponent(only.scopeKey)}` : "/dashboard/reports");
      }}
      title={t("Run a Z-report before changing the tax rate")}
      description={t(
        "This product has already been sold during your current open shift ({tax}). To keep your daily VAT totals consistent, you must close the current shift first.",
        { tax: block?.currentTax ?? "" }
      )}
      confirmLabel={t("Go to Z-Report")}
    >
      <div className="space-y-2 text-xs text-foreground" data-testid="tax-change-dialog">
        <p className="font-semibold">{t("How to proceed:")}</p>
        <ol className="list-decimal space-y-1 pl-5 text-foreground-muted">
          <li>{t("Run a Z-report to close your current shift.")}</li>
          <li>{t("Return to this product and update the tax code.")}</li>
          <li>{t("Need to sell it at a different tax rate right away? Create a new product instead.")}</li>
        </ol>
        {block && block.registers.length > 0 ? (
          <p className="text-foreground-muted">
            {t("Open on: {registers}", { registers: block.registers.map((r) => (r.scopeKey === "web" ? t("Portal web terminal") : r.name)).join(", ") })}
          </p>
        ) : null}
      </div>
    </ConfirmDialog>
  );
}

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
}

function ProductFormBody({
  open,
  onClose,
  product,
  categories,
  taxes,
  revenueAccounts,
  branches,
  defaultCategoryId,
  lowMarginPct,
  onSaved,
}: ProductFormDrawerProps) {
  const { t } = useT();
  const isEdit = Boolean(product);
  // Inactive VAT rates / accounts cannot be picked again, but a product keeps the one it already has.
  const today = danishDay();
  const pickableTaxes = taxes.filter(
    (tax) => tax.id === product?.taxId || (tax.isActive !== false && (!tax.validFrom || tax.validFrom <= today) && (!tax.validTo || tax.validTo >= today))
  );
  const pickableAccounts = revenueAccounts.filter((a) => a.isActive !== false || a.id === product?.revenueAccountId);
  const defaultTax = pickableTaxes.find((tax) => tax.isDefault) || pickableTaxes[0];
  const defaultAcct = pickableAccounts.find((a) => a.isDefault) || pickableAccounts[0];

  const [tab, setTab] = useState<"details" | "history">("details");

  const [barcode, setBarcode] = useState(product?.barcode ?? "");
  const [name, setName] = useState(product?.name ?? "");
  const [sequence, setSequence] = useState(product ? String(product.sequence) : "");
  // New products: the next free sequence number is suggested until one is typed by hand.
  const [sequenceTouched, setSequenceTouched] = useState(Boolean(product));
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
  // Set once the product is saved but its links were not: saving again then updates that product
  // instead of creating it a second time.
  const [savedProduct, setSavedProduct] = useState<Product | null>(null);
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

  const [taxBlock, setTaxBlock] = useState<TaxChangeBlock | null>(null);

  // Sequence numbers are unique across all products: suggest the next free one for new products.
  // Past 9999 the field stays empty and the server picks the lowest free number.
  useEffect(() => {
    if (sequenceTouched) return;
    let active = true;
    api.products
      .list({ includeInactive: true, sortBy: "sequence", sortDir: "desc", limit: 1 })
      .then((res) => {
        if (!active) return;
        const next = (res.data.items[0]?.sequence ?? 0) + 1;
        setSequence(next <= MAX_SEQUENCE ? String(next) : "");
      })
      .catch(() => {
        if (active) setSequence("");
      });
    return () => {
      active = false;
    };
  }, [sequenceTouched]);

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
    if (sequence.trim() === "" || !Number.isInteger(seqNum) || seqNum < 0 || seqNum > MAX_SEQUENCE) {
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
      setError(t("Prices can be at most 9999.99 DKK (e.g. 1234.00)."));
      return;
    }
    if (barcode.trim().length > MAX_BARCODE_LENGTH) {
      setError(t("Barcode can have at most 20 characters."));
      return;
    }

    const target = savedProduct ?? product;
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
        ...(target ? { version: target.version } : {}),
      };

      const res = target
        ? await api.products.update(target.id, payload)
        : await api.products.create(payload);

      let saved = res.data;
      const linkIds = links.map((l) => l.id);
      if (linkIds.join(",") !== initialLinkIds) {
        try {
          saved = (await api.products.setLinks(saved.id, linkIds)).data;
        } catch (err: unknown) {
          // The product itself is saved; say clearly that only the links failed.
          setSavedProduct(saved);
          onSaved(saved, !target);
          setError(getErrorMessage(err, t("The product was saved, but the linked products could not be saved.")));
          return;
        }
      }

      onSaved(saved, !target);
      onClose();
    } catch (err: unknown) {
      const block = taxChangeBlockOf(err);
      if (block) setTaxBlock(block);
      else setError(getErrorMessage(err, t("Failed to save product.")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ModalDrawer
        open={open}
        onClose={onClose}
        title={isEdit ? t("Edit Product — {name}", { name: product?.name }) : t("New POS Product")}
        subtitle={
          isEdit
            ? t("Version v{version} • Barcode {barcode}", { version: product?.version, barcode: product?.barcode })
            : t("Configure POS item fields, Moms VAT & margin")
        }
        variant="drawer"
        guardUnsaved
        size="lg"
        footer={
          tab === "details" ? (
            <div className="flex items-center justify-end gap-3">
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
                  maxLength={MAX_BARCODE_LENGTH}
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
                  onChange={(e) => {
                    setSequenceTouched(true);
                    setSequence(e.target.value.slice(0, 4));
                  }}
                  placeholder="1"
                  aria-describedby="productformdrawer-sequence-hint"
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm font-mono text-foreground focus:border-accent focus:outline-none"
                />
                <p id="productformdrawer-sequence-hint" className="mt-1 text-[10px] text-foreground-subtle">
                  {t("Unique across all products")}
                </p>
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
                  placeholder="1234.00"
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
                {t("FAV (favourite key on the POS)")}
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
            <p className="text-[11px] text-foreground-subtle">
              {t("Products can't be deleted, because sales and SAF-T refer to them. Turn off \"Is active\" to take a product off the POS.")}
            </p>
          </form>
        )}
      </ModalDrawer>

      <TaxChangeDialog block={taxBlock} onClose={() => setTaxBlock(null)} />
    </>
  );
}

export default function ProductFormDrawer(props: ProductFormDrawerProps) {
  // While closing, keep showing the product that was open (pages clear it at once) so it can slide out.
  const latched = useLatched(props.open, props);
  if (!latched.mounted) return null;
  const shown = latched.value;
  const resetKey = `${latched.session}-${shown.product?.id ?? "new"}-${shown.defaultCategoryId ?? "none"}-${shown.product?.version ?? 0}`;
  return <ProductFormBody key={resetKey} {...shown} open={props.open} />;
}
