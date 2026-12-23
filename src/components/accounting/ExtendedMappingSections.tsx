"use client";

import React from "react";
import { useT } from "@/i18n";
import { Field, Select } from "@/components/ui/primitives";
import type { AccountingNeeded, AccountsByRate, EconomicMapping } from "@/types/api";

type ByRateForm = Record<string, { account: string; code: string }>;

/** The optional choices, as strings ("" = not chosen). */
export interface ExtendedForm {
  revenue: Record<string, ByRateForm>;
  discountsApart: boolean;
  discounts: ByRateForm;
  refundsApart: boolean;
  refunds: ByRateForm;
  cash: { drawer: string; cashIn: string; cashOut: string; difference: string };
  vatAdjustment: string;
  inventory: { cogs: string; stock: string; adjustment: string };
}

type Saved = Partial<Pick<EconomicMapping, "revenueAccounts" | "discounts" | "refunds" | "cash" | "vatAdjustment" | "inventory">> | null | undefined;
type VatCode = { vatCode: string; name: string; rateBps: number };

const str = (n: number | null | undefined) => (n ? String(n) : "");

function byRateForm(rates: number[], saved: AccountsByRate | null | undefined, codes: VatCode[]): ByRateForm {
  return Object.fromEntries(
    rates.map((rate) => {
      const row = saved?.[rate];
      const only = codes.filter((v) => v.rateBps === rate);
      return [rate, { account: str(row?.accountNumber), code: row ? row.vatCode ?? "" : rate > 0 && only.length === 1 ? only[0].vatCode : "" }];
    })
  );
}

function byRateMapping(form: ByRateForm): AccountsByRate {
  return Object.fromEntries(
    Object.entries(form)
      .filter(([, v]) => v.account)
      .map(([rate, v]) => [rate, { accountNumber: Number(v.account), vatCode: v.code || null }])
  );
}

export function initialExtended(saved: Saved, needed: AccountingNeeded, codes: VatCode[]): ExtendedForm {
  const rates = needed.vatRates;
  return {
    revenue: Object.fromEntries((needed.revenueAccounts ?? []).map((r) => [r.code, byRateForm(rates, saved?.revenueAccounts?.[r.code], codes)])),
    discountsApart: Boolean(saved?.discounts),
    discounts: byRateForm(rates, saved?.discounts, codes),
    refundsApart: Boolean(saved?.refunds),
    refunds: byRateForm(rates, saved?.refunds, codes),
    cash: {
      drawer: str(saved?.cash?.drawerAccount),
      cashIn: str(saved?.cash?.cashInAccount),
      cashOut: str(saved?.cash?.cashOutAccount),
      difference: str(saved?.cash?.differenceAccount),
    },
    vatAdjustment: str(saved?.vatAdjustment?.outputVatAccount),
    inventory: { cogs: str(saved?.inventory?.cogsAccount), stock: str(saved?.inventory?.inventoryAccount), adjustment: str(saved?.inventory?.adjustmentAccount) },
  };
}

/** Only what was chosen goes into the mapping, so an unused choice is left out rather than saved empty. */
export function extendedMapping(form: ExtendedForm): Partial<EconomicMapping> {
  const out: Partial<EconomicMapping> = {};
  const revenue = Object.fromEntries(Object.entries(form.revenue).map(([code, f]) => [code, byRateMapping(f)]).filter(([, m]) => Object.keys(m).length));
  if (Object.keys(revenue).length) out.revenueAccounts = revenue;
  if (form.discountsApart) out.discounts = byRateMapping(form.discounts);
  if (form.refundsApart) out.refunds = byRateMapping(form.refunds);
  if (form.cash.drawer) {
    const n = (v: string) => (v ? Number(v) : null);
    out.cash = { drawerAccount: Number(form.cash.drawer), cashInAccount: n(form.cash.cashIn), cashOutAccount: n(form.cash.cashOut), differenceAccount: n(form.cash.difference) };
  }
  if (form.vatAdjustment) out.vatAdjustment = { outputVatAccount: Number(form.vatAdjustment) };
  const inv = form.inventory;
  if (inv.cogs || inv.stock || inv.adjustment) out.inventory = { cogsAccount: Number(inv.cogs), inventoryAccount: Number(inv.stock), adjustmentAccount: Number(inv.adjustment) };
  return out;
}

/**
 * The optional accounts: sales per revenue account, discounts and refunds on their own accounts, cash moved in and out
 * of the drawer, VAT rounding differences and stock. Shown when the merchant has something to book there.
 */
export default function ExtendedMappingSections({
  form,
  onChange,
  needed,
  stockOn,
  vatCodes,
  providerLabel = "e-conomic",
  accountSelect,
}: {
  form: ExtendedForm;
  onChange: (next: ExtendedForm) => void;
  needed: AccountingNeeded;
  /** Stock bookkeeping is on (or offered): show the stock accounts. */
  stockOn: boolean;
  vatCodes: VatCode[];
  /** The bookkeeping system, for the texts. */
  providerLabel?: "e-conomic" | "Dinero";
  accountSelect: (value: string, onChange: (value: string) => void, type: "profitAndLoss" | "status", label?: string) => React.ReactElement<Record<string, unknown>>;
}) {
  const { t } = useT();
  const rates = needed.vatRates;

  const rateRows = (values: ByRateForm, set: (rate: string, patch: Partial<{ account: string; code: string }>) => void, label: (rate: number) => string, required = false) =>
    rates.map((rate) => {
      const key = String(rate);
      const codes = vatCodes.filter((v) => v.rateBps === rate);
      const row = values[key] ?? { account: "", code: "" };
      return (
        <div key={key} className="grid gap-3 sm:grid-cols-[2fr_1fr]">
          <Field label={label(rate)} required={required}>
            {accountSelect(row.account, (account) => set(key, { account }), "profitAndLoss", label(rate))}
          </Field>
          <Field label={t("VAT code for {rate}%", { rate: rate / 100 })} required={rate > 0 && Boolean(row.account)}>
            <Select required={rate > 0 && Boolean(row.account)} value={row.code} onChange={(e) => set(key, { code: e.target.value })}>
              <option value="">{rate > 0 ? t("Not chosen") : t("No VAT code")}</option>
              {codes.map((v) => (
                <option key={v.vatCode} value={v.vatCode}>
                  {v.vatCode} {v.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      );
    });

  const setRate = (field: "discounts" | "refunds") => (rate: string, patch: Partial<{ account: string; code: string }>) =>
    onChange({ ...form, [field]: { ...form[field], [rate]: { ...(form[field][rate] ?? { account: "", code: "" }), ...patch } } });
  const cashShown = Boolean(needed.cash || form.cash.drawer);
  const cashField = (key: keyof ExtendedForm["cash"], label: string, type: "profitAndLoss" | "status", hint?: string, required = false) => (
    <Field label={label} hint={hint} required={required}>
      {accountSelect(form.cash[key], (value) => onChange({ ...form, cash: { ...form.cash, [key]: value } }), type, label)}
    </Field>
  );
  const stockField = (key: keyof ExtendedForm["inventory"], label: string, type: "profitAndLoss" | "status") => (
    <Field label={label} required={Boolean(form.inventory.cogs || form.inventory.stock || form.inventory.adjustment)}>
      {accountSelect(form.inventory[key], (value) => onChange({ ...form, inventory: { ...form.inventory, [key]: value } }), type, label)}
    </Field>
  );

  return (
    <>
      {(needed.revenueAccounts ?? []).length ? (
        <details className="rounded-xl border border-border px-3 py-2" open={Object.values(form.revenue).some((f) => Object.values(f).some((v) => v.account))}>
          <summary className="cursor-pointer text-sm font-bold text-foreground">{t("Sales per revenue account (optional)")}</summary>
          <p className="mt-2 text-xs text-foreground-muted">{t("Products with a revenue account can be booked on their own sales account, for example food and drinks apart. Not chosen: the account for the VAT rate is used.")}</p>
          <div className="mt-3 space-y-4">
            {(needed.revenueAccounts ?? []).map((r) => (
              <fieldset key={r.code} className="space-y-3">
                <legend className="text-xs font-semibold text-foreground">
                  {r.code} {r.name}
                </legend>
                {rateRows(
                  form.revenue[r.code] ?? {},
                  (rate, patch) =>
                    onChange({ ...form, revenue: { ...form.revenue, [r.code]: { ...form.revenue[r.code], [rate]: { ...(form.revenue[r.code]?.[rate] ?? { account: "", code: "" }), ...patch } } } }),
                  (rate) => t("{name}: sales with {rate}% VAT", { name: r.name || r.code, rate: rate / 100 })
                )}
              </fieldset>
            ))}
          </div>
        </details>
      ) : null}

      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-bold text-foreground">{t("Discounts and refunds")}</legend>
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input type="checkbox" className="accent-accent" checked={form.discountsApart} onChange={(e) => onChange({ ...form, discountsApart: e.target.checked })} />
          {t("Book discounts on their own account (sales are then booked before discount)")}
        </label>
        {form.discountsApart ? rateRows(form.discounts, setRate("discounts"), (rate) => t("Discounts with {rate}% VAT", { rate: rate / 100 })) : null}
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <input type="checkbox" className="accent-accent" checked={form.refundsApart} onChange={(e) => onChange({ ...form, refundsApart: e.target.checked })} />
          {t("Book refunds on their own account")}
        </label>
        {form.refundsApart ? rateRows(form.refunds, setRate("refunds"), (rate) => t("Refunds with {rate}% VAT", { rate: rate / 100 })) : null}
      </fieldset>

      {cashShown ? (
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-bold text-foreground">{t("Cash in the drawer")}</legend>
          {cashField("drawer", t("Cash drawer"), "status", t("Usually the same account as cash payments."), true)}
          {cashField("cashIn", t("Cash put in comes from"), "status")}
          {cashField("cashOut", t("Cash taken out goes to"), "status")}
          {cashField("difference", t("Cash differences"), "profitAndLoss", t("Shortages and surpluses when a shift is closed."))}
        </fieldset>
      ) : null}

      <Field
        label={t("VAT rounding differences")}
        hint={
          providerLabel === "Dinero"
            ? t("The till rounds VAT per item, Dinero per voucher line. A difference of a few øre is booked on this output VAT account. Not chosen: such a Z-report is held back.")
            : t("The till rounds VAT per item, e-conomic per voucher line. A difference of a few øre is booked on this output VAT account. Not chosen: such a Z-report is held back.")
        }
      >
        {accountSelect(form.vatAdjustment, (vatAdjustment) => onChange({ ...form, vatAdjustment }), "status", t("VAT rounding differences"))}
      </Field>

      {stockOn ? (
        <fieldset className="space-y-3">
          <legend className="mb-2 text-sm font-bold text-foreground">{t("Stock")}</legend>
          {stockField("cogs", t("Cost of goods sold"), "profitAndLoss")}
          {stockField("stock", t("Stock (balance sheet)"), "status")}
          {stockField("adjustment", t("Stock adjustments (waste and counts)"), "profitAndLoss")}
        </fieldset>
      ) : null}
    </>
  );
}
