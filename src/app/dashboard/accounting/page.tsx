"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getErrorMessage, parseMoneyInput } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import type { RevenueAccount, TaxRate } from "@/types/api";

import { usePermissions } from "@/context/AuthContext";
import { useT } from "@/i18n";
import { CardSkeleton } from "@/components/ui/primitives";
import EconomicPanel from "@/components/accounting/EconomicPanel";
import DineroPanel from "@/components/accounting/DineroPanel";

/**
 * One VAT rate or revenue account. These are create-only: name, code and rate are on past
 * receipts and in SAF-T, so only "Set as default" and Active/Inactive can change.
 */
function MetaRow({
  title,
  name,
  code,
  detail,
  isDefault,
  isActive,
  busy,
  onSetDefault,
  onToggleActive,
}: {
  title: React.ReactNode;
  /** Plain-text name for the switch's label, e.g. "Moms 25" or "1010 Salg". */
  name: string;
  code?: string | null;
  detail: React.ReactNode;
  isDefault: boolean;
  isActive: boolean;
  busy: boolean;
  onSetDefault: () => void;
  onToggleActive: () => void;
}) {
  const { t } = useT();
  const can = usePermissions();
  return (
    <div className={`flex items-center justify-between gap-3 px-5 py-3.5 text-xs ${isActive ? "" : "opacity-60"}`}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {title}
          {code ? <span className="rounded border border-border bg-background-subtle px-1.5 py-0.5 font-mono text-[10px]">{code}</span> : null}
          {isDefault ? <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[10px] font-bold text-accent">{t("Default")}</span> : null}
          {!isActive ? (
            <span className="rounded-full border border-border bg-background-subtle px-2 py-0.5 text-[10px] font-bold text-foreground-muted">{t("Inactive")}</span>
          ) : null}
        </div>
        <div className="mt-0.5 text-[11px] text-foreground-muted">{detail}</div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {!isDefault && isActive && can.catalog ? (
          <button type="button" disabled={busy} onClick={onSetDefault} className="font-semibold text-accent hover:underline disabled:opacity-50">
            {t("Set as default")}
          </button>
        ) : null}
        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          aria-label={t("{name} is active", { name })}
          title={isDefault ? t("Set another one as default before deactivating this one.") : undefined}
          disabled={busy || isDefault || !can.catalog}
          onClick={onToggleActive}
          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed ${isActive ? "bg-success" : "bg-border"}`}
        >
          <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${isActive ? "translate-x-4" : "translate-x-0.5"}`} />
        </button>
      </div>
    </div>
  );
}

export default function AccountingPage() {
  const { t } = useT();
  const can = usePermissions();
  const [taxes, setTaxes] = useState<TaxRate[]>([]);
  const [accounts, setAccounts] = useState<RevenueAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // New VAT rate
  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [taxName, setTaxName] = useState("");
  const [taxCode, setTaxCode] = useState("");
  const [taxRate, setTaxRate] = useState("25");
  const [taxValidFrom, setTaxValidFrom] = useState("");
  const [taxValidTo, setTaxValidTo] = useState("");
  const [taxDefault, setTaxDefault] = useState(false);
  const [savingTax, setSavingTax] = useState(false);

  // New revenue account
  const [acctModalOpen, setAcctModalOpen] = useState(false);
  const [acctCode, setAcctCode] = useState("");
  const [acctName, setAcctName] = useState("");
  const [acctDefault, setAcctDefault] = useState(false);
  const [savingAcct, setSavingAcct] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [taxRes, acctRes] = await Promise.all([api.taxes.list(), api.revenueAccounts.list()]);
      setTaxes(taxRes.data || []);
      setAccounts(acctRes.data || []);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to load taxes & revenue accounts.")) });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let active = true;
    Promise.all([api.taxes.list(), api.revenueAccounts.list()])
      .then(([taxRes, acctRes]) => {
        if (!active) return;
        setTaxes(taxRes.data || []);
        setAccounts(acctRes.data || []);
      })
      .catch((err: unknown) => {
        if (active) setToast({ type: "error", message: getErrorMessage(err, t("Failed to load taxes & revenue accounts.")) });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  /** Runs a default/active change and reloads both lists (setting a default clears the old one). */
  const change = async (id: string, run: () => Promise<unknown>, success: string) => {
    setBusyId(id);
    try {
      await run();
      setToast({ type: "success", message: success });
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("The change could not be saved.")) });
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateTax = async (e: React.FormEvent) => {
    e.preventDefault();
    const rate = parseMoneyInput(taxRate);
    if (rate === null || rate < 0 || rate > 100) {
      setToast({ type: "error", message: t("Enter the VAT rate as a number from 0 to 100, e.g. 25 or 12,5.") });
      return;
    }
    setSavingTax(true);
    try {
      await api.taxes.create({
        name: taxName.trim(),
        code: taxCode.trim() || undefined,
        rate,
        validFrom: taxValidFrom.trim() || null,
        validTo: taxValidTo.trim() || null,
        isDefault: taxDefault,
        isActive: true,
      });
      setToast({ type: "success", message: t("VAT rate \"{name}\" created.", { name: taxName.trim() }) });
      setTaxModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to save tax rate.")) });
    } finally {
      setSavingTax(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAcct(true);
    try {
      await api.revenueAccounts.create({ code: acctCode.trim(), name: acctName.trim(), isDefault: acctDefault, isActive: true });
      setToast({ type: "success", message: t("Revenue account {acctCode} created.", { acctCode }) });
      setAcctModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to save revenue account.")) });
    } finally {
      setSavingAcct(false);
    }
  };

  const createOnlyNote = (text: string) => (
    <p className="border-b border-border bg-background-subtle px-5 py-2 text-[11px] text-foreground-muted">{text}</p>
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Each panel hides itself while the other system is connected: Z-reports go to one of them at a time. */}
      <EconomicPanel onToast={setToast} />
      <DineroPanel onToast={setToast} />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Danish Moms / VAT Rates */}
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="p-5 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-foreground">{t("Danish VAT / Tax Rates")}</h2>
              <p className="text-xs text-foreground-muted">{t("Moms rates for products, e.g. 25% and 0% (momsfri).")}</p>
            </div>
            <button
              type="button"
              hidden={!can.catalog}
              onClick={() => {
                setTaxName("");
                setTaxCode("");
                setTaxRate("25");
                setTaxValidFrom("");
                setTaxValidTo("");
                setTaxDefault(false);
                setTaxModalOpen(true);
              }}
              className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white"
            >
              {t("+ New Tax")}
            </button>
          </div>
          {createOnlyNote(t("Create only: name, code and rate cannot be changed or deleted, because they appear on past receipts and in SAF-T. Create a new one and deactivate the old one instead."))}

          <div className="divide-y divide-border">
            {loading ? (
              <div className="p-5"><CardSkeleton count={3} className="h-10" /></div>
            ) : (
              taxes.map((tax) => (
                <MetaRow
                  key={tax.id}
                  title={<span className="font-bold text-foreground">{tax.name}</span>}
                  name={tax.name}
                  code={tax.code}
                  detail={
                    <span className="font-mono">
                      {t("Rate:")} {tax.rate}% {tax.validFrom || tax.validTo ? `• ${tax.validFrom || "…"} → ${tax.validTo || "…"}` : ""}
                    </span>
                  }
                  isDefault={tax.isDefault}
                  isActive={tax.isActive}
                  busy={busyId === tax.id}
                  onSetDefault={() => change(tax.id, () => api.taxes.update(tax.id, { isDefault: true }), t("\"{name}\" is now the default VAT rate.", { name: tax.name }))}
                  onToggleActive={() =>
                    change(
                      tax.id,
                      () => api.taxes.update(tax.id, { isActive: !tax.isActive }),
                      tax.isActive ? t("\"{name}\" is inactive. Products that use it keep it.", { name: tax.name }) : t("\"{name}\" is active again.", { name: tax.name })
                    )
                  }
                />
              ))
            )}
          </div>
        </div>

        {/* Revenue Accounts */}
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="p-5 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-foreground">{t("Revenue Accounts (Bogføring)")}</h2>
              <p className="text-xs text-foreground-muted">{t("Account numbers your accountant books sales on, e.g. 1010 Salg af varer.")}</p>
            </div>
            <button
              type="button"
              hidden={!can.catalog}
              onClick={() => {
                setAcctCode("");
                setAcctName("");
                setAcctDefault(false);
                setAcctModalOpen(true);
              }}
              className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white"
            >
              {t("+ New Account")}
            </button>
          </div>
          {createOnlyNote(t("Create only: code and name cannot be changed or deleted, because sales are booked on them. Create a new account and deactivate the old one instead."))}

          <div className="divide-y divide-border">
            {loading ? (
              <div className="p-5"><CardSkeleton count={3} className="h-10" /></div>
            ) : (
              accounts.map((a) => (
                <MetaRow
                  key={a.id}
                  title={
                    <span>
                      <span className="font-mono font-extrabold text-foreground">{a.code}</span> <span className="font-semibold text-foreground">{a.name}</span>
                    </span>
                  }
                  name={`${a.code} ${a.name}`}
                  code={null}
                  detail={a.isActive ? t("Active ledger account") : t("Inactive")}
                  isDefault={a.isDefault}
                  isActive={a.isActive}
                  busy={busyId === a.id}
                  onSetDefault={() => change(a.id, () => api.revenueAccounts.update(a.id, { isDefault: true }), t("Account {code} is now the default.", { code: a.code }))}
                  onToggleActive={() =>
                    change(
                      a.id,
                      () => api.revenueAccounts.update(a.id, { isActive: !a.isActive }),
                      a.isActive ? t("Account {code} is inactive. Products that use it keep it.", { code: a.code }) : t("Account {code} is active again.", { code: a.code })
                    )
                  }
                />
              ))
            )}
          </div>
        </div>
      </div>

      {/* New VAT rate */}
      <ModalDrawer
        open={taxModalOpen}
        onClose={() => setTaxModalOpen(false)}
        title={t("New Tax Rate")}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTaxModalOpen(false)} className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold">
              {t("Cancel")}
            </button>
            <button type="submit" form="tax-form" disabled={savingTax} className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white">
              {savingTax ? t("Saving...") : t("Create VAT rate")}
            </button>
          </div>
        }
      >
        <form id="tax-form" onSubmit={handleCreateTax} className="space-y-3 text-xs">
          <p role="note" className="rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2 text-[11px] text-warning-foreground">
            {t("Check the name, code and rate: they cannot be changed after the VAT rate is created.")}
          </p>
          <div>
            <label htmlFor="accounting-tax-name" className="block font-semibold text-foreground mb-1">{t("Tax Name *")}</label>
            <input
              id="accounting-tax-name"
              type="text"
              required
              value={taxName}
              onChange={(e) => setTaxName(e.target.value)}
              placeholder={t("Standard Moms 25%")}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="accounting-code" className="block font-semibold text-foreground mb-1">{t("Code")}</label>
              <input id="accounting-code" type="text" value={taxCode} onChange={(e) => setTaxCode(e.target.value)} placeholder="MOMS25" className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
            </div>
            <div>
              <label htmlFor="accounting-rate" className="block font-semibold text-foreground mb-1">{t("Rate (%) *")}</label>
              <input
                id="accounting-rate"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                required
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                placeholder="25"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="accounting-valid-from-yyyy-mm" className="block font-semibold text-foreground mb-1">{t("Valid From (YYYY-MM-DD)")}</label>
              <input id="accounting-valid-from-yyyy-mm" type="date" value={taxValidFrom} onChange={(e) => setTaxValidFrom(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
            </div>
            <div>
              <label htmlFor="accounting-valid-to-yyyy-mm" className="block font-semibold text-foreground mb-1">{t("Valid To (YYYY-MM-DD)")}</label>
              <input id="accounting-valid-to-yyyy-mm" type="date" value={taxValidTo} onChange={(e) => setTaxValidTo(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
            </div>
          </div>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input type="checkbox" checked={taxDefault} onChange={(e) => setTaxDefault(e.target.checked)} className="accent-accent" />
            {t("Default tax rate for new products")}
          </label>
        </form>
      </ModalDrawer>

      {/* New revenue account */}
      <ModalDrawer
        open={acctModalOpen}
        onClose={() => setAcctModalOpen(false)}
        title={t("New Revenue Account")}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAcctModalOpen(false)} className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold">
              {t("Cancel")}
            </button>
            <button type="submit" form="acct-form" disabled={savingAcct} className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white">
              {savingAcct ? t("Saving...") : t("Create account")}
            </button>
          </div>
        }
      >
        <form id="acct-form" onSubmit={handleCreateAccount} className="space-y-3 text-xs">
          <p role="note" className="rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2 text-[11px] text-warning-foreground">
            {t("Check the code and name: they cannot be changed after the account is created.")}
          </p>
          <div>
            <label htmlFor="accounting-account-code" className="block font-semibold text-foreground mb-1">{t("Account Code *")}</label>
            <input id="accounting-account-code" type="text" required value={acctCode} onChange={(e) => setAcctCode(e.target.value)} placeholder="1010" className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
          </div>
          <div>
            <label htmlFor="accounting-account-name" className="block font-semibold text-foreground mb-1">{t("Account Name *")}</label>
            <input
              id="accounting-account-name"
              type="text"
              required
              value={acctName}
              onChange={(e) => setAcctName(e.target.value)}
              placeholder={t("Salg af varer og ydelser")}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input type="checkbox" checked={acctDefault} onChange={(e) => setAcctDefault(e.target.checked)} className="accent-accent" />
            {t("Default revenue account")}
          </label>
        </form>
      </ModalDrawer>
    </div>
  );
}
