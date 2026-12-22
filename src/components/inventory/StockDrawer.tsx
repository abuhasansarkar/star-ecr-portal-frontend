"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, formatDkk, getErrorMessage, parseMoneyInput } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { Badge, Button, Field, Input, MoneyInput, Select, Skeleton } from "@/components/ui/primitives";
import { useT } from "@/i18n";
import { useCanEditStockSettings, usePermissions } from "@/context/AuthContext";
import type { InventoryItem, StockMovement, StockMovementKind } from "@/types/api";

type ManualKind = "receive" | "count" | "waste" | "adjust";

const KIND_LABELS: Record<StockMovementKind, string> = {
  sale: "Sale",
  refund: "Refund",
  receive: "Goods received",
  count: "Stock count",
  waste: "Waste",
  adjust: "Correction",
};

export const formatQty = (q: number | null | undefined) =>
  q === null || q === undefined ? "—" : new Intl.NumberFormat("da-DK", { maximumFractionDigits: 3 }).format(q);

interface StockDrawerProps {
  /** False while the panel slides out (the page keeps it rendered until then). Default true. */
  open?: boolean;
  item: InventoryItem;
  onClose: () => void;
  /** Called with the fresh item after any change, so the list can update. */
  onChanged: (item: InventoryItem) => void;
}

type DrawerMessage = { type: "success" | "error"; text: string };

const levelText = (v: string) => (v.trim() === "" ? null : parseMoneyInput(v));
const levelInput = (v: number | null) => (v === null || v === undefined ? "" : String(v).replace(".", ","));

/** Stock for one product: tracking settings, a stock entry form, and the movement history. */
export default function StockDrawer({ open = true, item, onClose, onChanged }: StockDrawerProps) {
  const { t } = useT();
  const canEditSettings = useCanEditStockSettings();
  const can = usePermissions();
  const [current, setCurrent] = useState(item);
  const [threshold, setThreshold] = useState(levelInput(item.lowStockThreshold));
  const [critical, setCritical] = useState(levelInput(item.criticalStockThreshold ?? null));
  const [opening, setOpening] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  // Confirmations and errors stay inside the drawer, where the user is looking.
  const [message, setMessage] = useState<DrawerMessage | null>(null);
  const notify = (type: DrawerMessage["type"], text: string) => setMessage({ type, text });

  const [kind, setKind] = useState<ManualKind>("receive");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [costTaxInclusive, setCostTaxInclusive] = useState(false);
  const [updatePurchasePrice, setUpdatePurchasePrice] = useState(true);
  const [saving, setSaving] = useState(false);

  const [movements, setMovements] = useState<StockMovement[] | null>(null);
  const [historyKey, setHistoryKey] = useState(0);

  useEffect(() => {
    let active = true;
    api.inventory
      .movements({ productId: item.productId, limit: 30 })
      .then((res) => active && setMovements(res.data.items))
      .catch(() => active && setMovements([]));
    return () => {
      active = false;
    };
  }, [item.productId, historyKey]);

  const changed = (next: InventoryItem) => {
    setCurrent(next);
    onChanged(next);
    setHistoryKey((k) => k + 1);
  };

  const saveSettings = async (trackStock: boolean) => {
    setMessage(null);
    // Switching tracking off saves only that: half-typed levels must not block it.
    if (!trackStock) {
      setSavingSettings(true);
      try {
        const res = await api.inventory.updateSettings(item.productId, { trackStock: false });
        changed(res.data);
        notify("success", t("Stopped tracking stock for {name}.", { name: item.name }));
      } catch (err: unknown) {
        notify("error", getErrorMessage(err, t("Could not save the stock settings.")));
      } finally {
        setSavingSettings(false);
      }
      return;
    }
    const lowValue = levelText(threshold);
    const criticalValue = levelText(critical);
    if (threshold.trim() !== "" && (lowValue === null || lowValue < 0)) {
      notify("error", t("Enter the low-stock level as a number, e.g. 5."));
      return;
    }
    if (critical.trim() !== "" && (criticalValue === null || criticalValue < 0)) {
      notify("error", t("Enter the critical level as a number, e.g. 2."));
      return;
    }
    if (lowValue !== null && criticalValue !== null && criticalValue >= lowValue) {
      notify("error", t("The critical level must be below the low-stock level."));
      return;
    }
    const openingValue = opening.trim() === "" ? undefined : parseMoneyInput(opening);
    if (openingValue === null || (openingValue !== undefined && openingValue < 0)) {
      notify("error", t("Enter the counted quantity as a number, e.g. 24."));
      return;
    }
    setSavingSettings(true);
    try {
      const res = await api.inventory.updateSettings(item.productId, {
        trackStock: true,
        lowStockThreshold: lowValue,
        criticalStockThreshold: criticalValue,
        ...(openingValue !== undefined ? { initialQuantity: openingValue } : {}),
      });
      setOpening("");
      changed(res.data);
      notify(
        "success",
        current.trackStock
          ? t("Stock settings saved for {name}.", { name: item.name })
          : t("Stock tracking is on for {name}.", { name: item.name })
      );
    } catch (err: unknown) {
      notify("error", getErrorMessage(err, t("Could not save the stock settings.")));
    } finally {
      setSavingSettings(false);
    }
  };

  const submitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const q = parseMoneyInput(quantity);
    if (q === null) {
      notify("error", t("Enter a quantity, e.g. 12 or 2,5."));
      return;
    }
    let cost: number | undefined;
    if (kind === "receive" && unitCost.trim() !== "") {
      const parsed = parseMoneyInput(unitCost);
      if (parsed === null || parsed < 0 || parsed > 9999.99) {
        notify("error", t("Enter the buy price per unit as an amount, e.g. 12,50."));
        return;
      }
      cost = parsed;
    }
    setSaving(true);
    try {
      const res = await api.inventory.adjust(item.productId, {
        kind,
        quantity: q,
        reason: reason.trim() || undefined,
        ...(cost !== undefined ? { unitCost: cost, costTaxInclusive, updatePurchasePrice: canEditSettings && updatePurchasePrice } : {}),
      });
      setQuantity("");
      setReason("");
      setUnitCost("");
      changed(res.data.item);
      notify(
        "success",
        res.data.purchasePriceUpdated
          ? t("{name}: {quantity} {unit} in stock. Purchase price is now {price} excl. VAT.", { name: item.name, quantity: formatQty(res.data.item.stockQuantity), unit: item.unit, price: formatDkk(res.data.item.purchasePrice) })
          : t("{name}: {quantity} {unit} in stock.", { name: item.name, quantity: formatQty(res.data.item.stockQuantity), unit: item.unit })
      );
    } catch (err: unknown) {
      notify("error", getErrorMessage(err, t("Could not update the stock.")));
    } finally {
      setSaving(false);
    }
  };

  const quantityLabel = {
    receive: t("Quantity received"),
    count: t("Quantity on the shelf"),
    waste: t("Quantity wasted"),
    adjust: t("Correction (+ or −)"),
  }[kind];

  const levelTone =
    current.status === "out" || current.status === "critical"
      ? "text-error"
      : current.status === "low"
        ? "text-warning-foreground"
        : "text-foreground";

  return (
    <ModalDrawer open={open} onClose={onClose} title={item.name} subtitle={`${item.barcode}${item.productCode ? ` · ${item.productCode}` : ""}`} size="lg">
      <div className="space-y-5 text-xs">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {message ? (
              <div
                role={message.type === "error" ? "alert" : "status"}
                data-testid="stock-drawer-message"
                className={`rounded-xl border px-3.5 py-2.5 font-medium ${
                  message.type === "error" ? "border-error/40 bg-error-subtle text-error-foreground" : "border-success/40 bg-success-subtle text-success-foreground"
                }`}
              >
                {message.text}
              </div>
            ) : null}
          </div>
          <span className="shrink-0 pt-1 text-[11px] text-foreground-muted" data-testid="stock-last-updated">
            {current.stockUpdatedAt ? t("Last updated {date}", { date: formatDateTime(current.stockUpdatedAt) }) : t("Not changed yet")}
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-background-subtle p-4 sm:grid-cols-4">
          <div>
            <dt className="text-[10px] font-bold uppercase text-foreground-muted">{t("In stock")}</dt>
            <dd data-testid="stock-level" className={`font-mono text-lg font-extrabold ${levelTone}`}>
              {current.trackStock ? `${formatQty(current.stockQuantity)} ${item.unit}` : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase text-foreground-muted">{t("Low-stock level")}</dt>
            <dd className="font-mono text-lg font-bold text-warning-foreground">{formatQty(current.lowStockThreshold)}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase text-foreground-muted">{t("Critical level")}</dt>
            <dd className="font-mono text-lg font-bold text-error">{formatQty(current.criticalStockThreshold ?? null)}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase text-foreground-muted">{t("Stock value")}</dt>
            <dd className="font-mono text-lg font-bold text-foreground">{new Intl.NumberFormat("da-DK", { style: "currency", currency: "DKK" }).format(current.stockValue)}</dd>
          </div>
        </dl>

        {canEditSettings ? (
        <section className="space-y-3 rounded-xl border border-border p-4">
          <h3 className="font-bold text-foreground">{t("Tracking")}</h3>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex items-center gap-2 pb-2">
              <button
                type="button"
                role="switch"
                aria-checked={current.trackStock}
                aria-label={t("Track stock")}
                data-testid="tracking-switch"
                disabled={savingSettings}
                onClick={() => saveSettings(!current.trackStock)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
                  current.trackStock ? "bg-success" : "bg-foreground-subtle/40"
                }`}
              >
                <span
                  aria-hidden
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${current.trackStock ? "translate-x-5" : "translate-x-0.5"}`}
                />
              </button>
              <span className={`font-semibold ${current.trackStock ? "text-success-foreground" : "text-foreground-muted"}`}>
                {current.trackStock ? t("Enabled") : t("Disabled")}
              </span>
            </div>
            <div className="w-32">
              <Field label={t("Low level (yellow)")}>
                <MoneyInput value={threshold} onChange={(e) => setThreshold(e.target.value)} placeholder="5" />
              </Field>
            </div>
            <div className="w-32">
              <Field label={t("Critical level (red)")}>
                <MoneyInput value={critical} onChange={(e) => setCritical(e.target.value)} placeholder="2" />
              </Field>
            </div>
            {!current.trackStock ? (
              <div className="w-32">
                <Field label={t("Opening count (optional)")}>
                  <MoneyInput value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="24" />
                </Field>
              </div>
            ) : null}
            {current.trackStock ? (
              <div className="pb-0.5">
                <Button onClick={() => saveSettings(true)} busy={savingSettings}>
                  {t("Save")}
                </Button>
              </div>
            ) : null}
          </div>
          <p className="text-[11px] text-foreground-subtle">
            {t("Yellow warning at or below the low level, red at or below the critical level. Leave a level empty for no warning.")}
          </p>
        </section>
        ) : !current.trackStock ? (
          <p className="rounded-xl border border-border p-4 text-sm text-foreground-muted">{t("Stock is not tracked for this product. A manager can turn tracking on.")}</p>
        ) : null}

        {current.trackStock && can.sales ? (
          <form onSubmit={submitMovement} className="space-y-3 rounded-xl border border-border p-4">
            <h3 className="font-bold text-foreground">{t("Stock entry")}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("Type")}>
                <Select value={kind} onChange={(e) => setKind(e.target.value as ManualKind)}>
                  <option value="receive">{t("Goods received")}</option>
                  <option value="count">{t("Stock count")}</option>
                  <option value="waste">{t("Waste")}</option>
                  <option value="adjust">{t("Correction")}</option>
                </Select>
              </Field>
              {/* The decimal keypad on phones has no minus sign, which a correction may need. */}
              <Field label={quantityLabel} required>
                <MoneyInput inputMode={kind === "adjust" ? "text" : "decimal"} value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder={kind === "adjust" ? "-2" : "12"} />
              </Field>
            </div>
            {kind === "receive" ? (
              <div className="space-y-2 rounded-lg border border-border bg-background-subtle p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("Buy price per unit (optional)")} hint={t("Current purchase price: {price} excl. VAT", { price: formatDkk(current.purchasePrice) })}>
                    <MoneyInput value={unitCost} onChange={(e) => setUnitCost(e.target.value)} placeholder="12,50" />
                  </Field>
                  <fieldset>
                    <legend className="mb-1 block text-xs font-semibold text-foreground">{t("Buy price is")}</legend>
                    <div className="flex gap-2">
                      {[false, true].map((incl) => (
                        <label key={String(incl)} className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 font-semibold ${costTaxInclusive === incl ? "border-accent bg-accent-subtle text-accent" : "border-border text-foreground"}`}>
                          <input type="radio" name="cost-vat" checked={costTaxInclusive === incl} onChange={() => setCostTaxInclusive(incl)} className="accent-accent" />
                          {incl ? t("incl. VAT") : t("excl. VAT")}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </div>
                {canEditSettings ? (
                  <label className="flex cursor-pointer items-center gap-2 font-semibold text-foreground">
                    <input type="checkbox" checked={updatePurchasePrice} onChange={(e) => setUpdatePurchasePrice(e.target.checked)} className="accent-accent" />
                    {t("Update the product's purchase price")}
                  </label>
                ) : (
                  <p className="text-xs text-foreground-muted">{t("The buy price is saved on the movement. A manager can change the product's purchase price.")}</p>
                )}
              </div>
            ) : null}
            <Field label={t("Reason (optional)")}>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder={t("Delivery note 1234, broken bottle, ...")} />
            </Field>
            <Button type="submit" busy={saving} busyLabel={t("Saving...")}>
              {t("Record")}
            </Button>
          </form>
        ) : null}

        <section>
          <h3 className="mb-2 font-bold text-foreground">{t("Movement history")}</h3>
          {movements === null ? (
            <div className="space-y-2">
              <Skeleton className="h-9" />
              <Skeleton className="h-9" />
            </div>
          ) : movements.length === 0 ? (
            <p className="text-foreground-muted">{t("No stock movements yet.")}</p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {movements.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 bg-background px-3 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone={m.kind === "sale" || m.kind === "waste" ? "neutral" : m.kind === "refund" || m.kind === "receive" ? "success" : "info"}>{t(KIND_LABELS[m.kind])}</Badge>
                      <span className="text-[11px] text-foreground-subtle">{formatDateTime(m.createdAt)}</span>
                    </div>
                    {m.reason ? <div className="mt-0.5 truncate text-[11px] text-foreground-muted">{m.reason}</div> : null}
                    {m.unitCost !== null && m.unitCost !== undefined ? (
                      <div className="mt-0.5 text-[11px] text-foreground-muted">{t("Buy price {price} excl. VAT", { price: formatDkk(m.unitCost) })}</div>
                    ) : null}
                  </div>
                  <div className="shrink-0 text-right font-mono">
                    <div className={`font-bold ${m.quantity < 0 ? "text-error" : "text-success-foreground"}`}>
                      {m.quantity > 0 ? "+" : ""}
                      {formatQty(m.quantity)}
                    </div>
                    <div className="text-[10px] text-foreground-subtle">= {formatQty(m.balanceAfter)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </ModalDrawer>
  );
}
