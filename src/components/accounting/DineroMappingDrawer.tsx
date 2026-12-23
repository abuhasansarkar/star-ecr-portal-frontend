"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/i18n";
import { getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { Button, CardSkeleton, Field, Select } from "@/components/ui/primitives";
import type { DineroMapping, DineroOptions, DineroOverview } from "@/types/api";
import ExtendedMappingSections, { extendedMapping, initialExtended, type ExtendedForm } from "./ExtendedMappingSections";

/** Form values are strings ("" = not chosen), as in the selects. */
interface Form {
  vat: Record<string, { account: string; code: string }>;
  payments: Record<string, string>;
  rounding: string;
  extra: ExtendedForm;
}

function initialForm(overview: DineroOverview, options: DineroOptions): Form {
  const saved = overview.mapping;
  const str = (n: number | null | undefined) => (n ? String(n) : "");
  return {
    vat: Object.fromEntries(
      overview.needed.vatRates.map((rate) => {
        const codes = options.vatCodes.filter((v) => v.rateBps === rate);
        const row = saved?.vat[rate];
        // With one code for a rate above 0% there is nothing to choose. At 0% the choice decides the VAT return.
        return [rate, { account: str(row?.accountNumber), code: row ? row.vatCode ?? "" : rate > 0 && codes.length === 1 ? codes[0].vatCode : "" }];
      })
    ),
    payments: Object.fromEntries(overview.needed.paymentMethods.map((m) => [m.code, str(saved?.payments[m.code])])),
    rounding: str(saved?.roundingAccount),
    extra: initialExtended(saved, overview.needed, options.vatCodes),
  };
}

function toMapping(form: Form): DineroMapping {
  return {
    vat: Object.fromEntries(
      Object.entries(form.vat)
        .filter(([, v]) => v.account)
        .map(([rate, v]) => [rate, { accountNumber: Number(v.account), vatCode: v.code || null }])
    ),
    payments: Object.fromEntries(
      Object.entries(form.payments)
        .filter(([, account]) => account)
        .map(([code, account]) => [code, Number(account)])
    ),
    roundingAccount: form.rounding ? Number(form.rounding) : null,
    ...extendedMapping(form.extra),
  };
}

/** Which Dinero accounts and VAT codes the Z-reports are booked on. Dinero has no journals. */
export default function DineroMappingDrawer({ overview, onClose, onSaved }: { overview: DineroOverview; onClose: () => void; onSaved: (next: DineroOverview) => void }) {
  const { t } = useT();
  const [options, setOptions] = useState<DineroOptions | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    () =>
      api.dinero
        .options()
        .then(({ data }) => {
          setOptions(data);
          setForm(initialForm(overview, data));
          setError(null);
        })
        .catch((err: unknown) => setError(getErrorMessage(err, t("The accounts could not be fetched from Dinero.")))),
    // The form starts from what was saved when the drawer opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t]
  );
  useEffect(() => {
    void load();
  }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api.dinero.saveMapping(toMapping(form));
      onSaved(res.data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("The accounts could not be saved.")));
      setSaving(false);
    }
  };

  /**
   * Sales, discounts, refunds and costs: entry accounts only, as they carry a VAT code. Payments, cash and the
   * balance sheet: deposit accounts (cash, bank) first, or entry accounts. Rounding: entry accounts first.
   */
  const accountSelect = (value: string, onChange: (value: string) => void, kind: "sales" | "payment" | "rounding", label?: string) => {
    const list = options?.accounts ?? [];
    const group = (type: "entry" | "deposit") =>
      list
        .filter((a) => a.type === type)
        .map((a) => (
          <option key={`${type}-${a.accountNumber}`} value={a.accountNumber}>
            {a.accountNumber} {a.name}
          </option>
        ));
    const entry = (
      <optgroup key="entry" label={t("Accounts")}>
        {group("entry")}
      </optgroup>
    );
    const deposit = (
      <optgroup key="deposit" label={t("Cash and bank accounts")}>
        {group("deposit")}
      </optgroup>
    );
    return (
      <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        <option value="">{t("Not chosen")}</option>
        {kind === "sales" ? entry : kind === "payment" ? [deposit, entry] : [entry, deposit]}
      </Select>
    );
  };

  const setVat = (rate: string, patch: Partial<{ account: string; code: string }>) => setForm((f) => f && { ...f, vat: { ...f.vat, [rate]: { ...f.vat[rate], ...patch } } });

  return (
    <ModalDrawer
      open
      onClose={onClose}
      guardUnsaved
      size="lg"
      title={t("Accounts in Dinero")}
      subtitle={t("Ask your accountant which accounts to use. A change applies to Z-reports sent from now on.")}
      footer={
        <div className="flex justify-end gap-2.5">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t("Cancel")}
          </Button>
          <Button type="submit" form="dinero-mapping" busy={saving} busyLabel={t("Saving...")} disabled={!form}>
            {t("Save accounts")}
          </Button>
        </div>
      }
    >
      {error ? (
        <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-error/30 bg-error-subtle px-3 py-2 text-xs text-error-foreground">
          <span className="min-w-0 whitespace-pre-line break-words">{error}</span>
          {!form ? (
            <Button size="sm" variant="secondary" onClick={() => void load()}>
              {t("Retry")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {!form || !options ? (
        error ? null : <CardSkeleton count={4} className="h-14" />
      ) : (
        <form id="dinero-mapping" onSubmit={(e) => void save(e)} className="space-y-6">
          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-bold text-foreground">{t("Sales")}</legend>
            {overview.needed.vatRates.map((rate) => {
              const key = String(rate);
              const codes = options.vatCodes.filter((v) => v.rateBps === rate);
              return (
                <div key={key} className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                  <Field label={t("Sales with {rate}% VAT", { rate: rate / 100 })}>{accountSelect(form.vat[key].account, (account) => setVat(key, { account }), "sales")}</Field>
                  <Field
                    label={t("VAT code for {rate}%", { rate: rate / 100 })}
                    required={rate > 0 && Boolean(form.vat[key].account)}
                    error={rate > 0 && !codes.length ? t("Dinero has no sales VAT code with this rate.") : undefined}
                  >
                    <Select required={rate > 0 && Boolean(form.vat[key].account)} value={form.vat[key].code} onChange={(e) => setVat(key, { code: e.target.value })}>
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
            })}
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-bold text-foreground">{t("Payments")}</legend>
            {overview.needed.paymentMethods.map((m) => (
              <Field key={m.code} label={t("Payment: {name}", { name: m.description || m.code })}>
                {accountSelect(form.payments[m.code], (account) => setForm({ ...form, payments: { ...form.payments, [m.code]: account } }), "payment")}
              </Field>
            ))}
          </fieldset>

          <Field label={t("Cash rounding")} hint={t("Cash totals are rounded to the nearest 50 øre; the difference is booked here.")}>
            {accountSelect(form.rounding, (rounding) => setForm({ ...form, rounding }), "rounding")}
          </Field>

          <ExtendedMappingSections
            form={form.extra}
            onChange={(extra) => setForm({ ...form, extra })}
            needed={overview.needed}
            stockOn={Boolean(overview.settings?.inventory || overview.needed.stock)}
            vatCodes={options.vatCodes}
            providerLabel="Dinero"
            // e-conomic's kinds of account, in Dinero's terms: profit and loss are entry accounts.
            accountSelect={(value, onChange, type, label) => accountSelect(value, onChange, type === "profitAndLoss" ? "sales" : "payment", label)}
          />
        </form>
      )}
    </ModalDrawer>
  );
}
