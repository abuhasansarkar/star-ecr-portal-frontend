"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/i18n";
import { getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { Button, CardSkeleton, Field, Select } from "@/components/ui/primitives";
import type { EconomicMapping, EconomicOptions, EconomicOverview } from "@/types/api";
import ExtendedMappingSections, { extendedMapping, initialExtended, type ExtendedForm } from "./ExtendedMappingSections";

/** Form values are strings ("" = not chosen), as in the selects. */
interface Form {
  journal: string;
  vat: Record<string, { account: string; code: string }>;
  payments: Record<string, string>;
  rounding: string;
  extra: ExtendedForm;
}

function initialForm(overview: EconomicOverview, options: EconomicOptions): Form {
  const saved = overview.mapping;
  const str = (n: number | null | undefined) => (n ? String(n) : "");
  return {
    journal: str(saved?.journalNumber) || (options.journals.length === 1 ? String(options.journals[0].journalNumber) : ""),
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

function toMapping(form: Form): EconomicMapping {
  return {
    journalNumber: Number(form.journal),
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

/** Which e-conomic journal, accounts and VAT codes the Z-reports are booked on. */
export default function EconomicMappingDrawer({ overview, onClose, onSaved }: { overview: EconomicOverview; onClose: () => void; onSaved: (next: EconomicOverview) => void }) {
  const { t } = useT();
  const [options, setOptions] = useState<EconomicOptions | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    () =>
      api.accounting
        .options()
        .then(({ data }) => {
          setOptions(data);
          setForm(initialForm(overview, data));
          setError(null);
        })
        .catch((err: unknown) => setError(getErrorMessage(err, t("The accounts could not be fetched from e-conomic.")))),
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
      const res = await api.accounting.saveMapping(toMapping(form));
      onSaved(res.data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("The accounts could not be saved.")));
      setSaving(false);
    }
  };

  const accountSelect = (value: string, onChange: (value: string) => void, type: "profitAndLoss" | "status") => {
    const list = options?.accounts ?? [];
    const group = (kind: string) =>
      list
        .filter((a) => a.type === kind)
        .map((a) => (
          <option key={a.accountNumber} value={a.accountNumber}>
            {a.accountNumber} {a.name}
          </option>
        ));
    const groups = [
      <optgroup key="pl" label={t("Profit and loss")}>
        {group("profitAndLoss")}
      </optgroup>,
      <optgroup key="status" label={t("Balance sheet")}>
        {group("status")}
      </optgroup>,
    ];
    return (
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t("Not chosen")}</option>
        {type === "status" ? groups.reverse() : groups}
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
      title={t("Accounts in e-conomic")}
      subtitle={t("Ask your accountant which accounts to use. A change applies to Z-reports sent from now on.")}
      footer={
        <div className="flex justify-end gap-2.5">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t("Cancel")}
          </Button>
          <Button type="submit" form="economic-mapping" busy={saving} busyLabel={t("Saving...")} disabled={!form}>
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
        <form id="economic-mapping" onSubmit={(e) => void save(e)} className="space-y-6">
          <Field label={t("Journal")} required hint={t("The journal (kassekladde) where the drafts are placed.")}>
            <Select required value={form.journal} onChange={(e) => setForm({ ...form, journal: e.target.value })}>
              <option value="">{t("Not chosen")}</option>
              {options.journals.map((j) => (
                <option key={j.journalNumber} value={j.journalNumber}>
                  {j.journalNumber} {j.name}
                </option>
              ))}
            </Select>
          </Field>

          <fieldset className="space-y-3">
            <legend className="mb-2 text-sm font-bold text-foreground">{t("Sales")}</legend>
            {overview.needed.vatRates.map((rate) => {
              const key = String(rate);
              const codes = options.vatCodes.filter((v) => v.rateBps === rate);
              return (
                <div key={key} className="grid gap-3 sm:grid-cols-[2fr_1fr]">
                  <Field label={t("Sales with {rate}% VAT", { rate: rate / 100 })}>{accountSelect(form.vat[key].account, (account) => setVat(key, { account }), "profitAndLoss")}</Field>
                  <Field
                    label={t("VAT code for {rate}%", { rate: rate / 100 })}
                    required={rate > 0 && Boolean(form.vat[key].account)}
                    error={rate > 0 && !codes.length ? t("e-conomic has no sales VAT code with this rate.") : undefined}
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
                {accountSelect(form.payments[m.code], (account) => setForm({ ...form, payments: { ...form.payments, [m.code]: account } }), "status")}
              </Field>
            ))}
          </fieldset>

          <Field label={t("Cash rounding")} hint={t("Cash totals are rounded to the nearest 50 øre; the difference is booked here.")}>
            {accountSelect(form.rounding, (rounding) => setForm({ ...form, rounding }), "profitAndLoss")}
          </Field>

          <ExtendedMappingSections
            form={form.extra}
            onChange={(extra) => setForm({ ...form, extra })}
            needed={overview.needed}
            stockOn={Boolean(overview.settings?.inventory || overview.needed.stock)}
            vatCodes={options.vatCodes}
            accountSelect={accountSelect}
          />
        </form>
      )}
    </ModalDrawer>
  );
}
