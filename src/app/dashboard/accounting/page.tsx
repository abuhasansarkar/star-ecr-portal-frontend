"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import type { RevenueAccount, TaxRate } from "@/types/api";

import { useT } from "@/i18n";
import { CardSkeleton } from "@/components/ui/primitives";
export default function AccountingPage() {
  const { t } = useT();
  const [taxes, setTaxes] = useState<TaxRate[]>([]);
  const [accounts, setAccounts] = useState<RevenueAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Tax modal
  const [taxModalOpen, setTaxModalOpen] = useState(false);
  const [editingTax, setEditingTax] = useState<TaxRate | null>(null);
  const [taxName, setTaxName] = useState("");
  const [taxCode, setTaxCode] = useState("");
  const [taxRate, setTaxRate] = useState("25");
  const [taxValidFrom, setTaxValidFrom] = useState("");
  const [taxValidTo, setTaxValidTo] = useState("");
  const [taxDefault, setTaxDefault] = useState(false);
  const [taxActive, setTaxActive] = useState(true);
  const [savingTax, setSavingTax] = useState(false);
  const [deleteTaxTarget, setDeleteTaxTarget] = useState<TaxRate | null>(null);

  // Account modal
  const [acctModalOpen, setAcctModalOpen] = useState(false);
  const [editingAcct, setEditingAcct] = useState<RevenueAccount | null>(null);
  const [acctCode, setAcctCode] = useState("");
  const [acctName, setAcctName] = useState("");
  const [acctDefault, setAcctDefault] = useState(false);
  const [acctActive, setAcctActive] = useState(true);
  const [savingAcct, setSavingAcct] = useState(false);
  const [deleteAcctTarget, setDeleteAcctTarget] = useState<RevenueAccount | null>(null);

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
        if (active) {
          setToast({ type: "error", message: getErrorMessage(err, t("Failed to load taxes & revenue accounts.")) });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  const handleSaveTax = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTax(true);
    try {
      const payload = {
        name: taxName.trim(),
        code: taxCode.trim() || undefined,
        rate: taxRate,
        validFrom: taxValidFrom.trim() || null,
        validTo: taxValidTo.trim() || null,
        isDefault: taxDefault,
        isActive: taxActive,
      };
      if (editingTax) {
        await api.taxes.update(editingTax.id, payload);
        setToast({ type: "success", message: `Tax "${taxName}" updated.` });
      } else {
        await api.taxes.create(payload);
        setToast({ type: "success", message: `Tax "${taxName}" created.` });
      }
      setTaxModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to save tax rate.")) });
    } finally {
      setSavingTax(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAcct(true);
    try {
      const payload = {
        code: acctCode.trim(),
        name: acctName.trim(),
        isDefault: acctDefault,
        isActive: acctActive,
      };
      if (editingAcct) {
        await api.revenueAccounts.update(editingAcct.id, payload);
        setToast({ type: "success", message: t("Revenue account {acctCode} updated.", { acctCode }) });
      } else {
        await api.revenueAccounts.create(payload);
        setToast({ type: "success", message: t("Revenue account {acctCode} created.", { acctCode }) });
      }
      setAcctModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to save revenue account.")) });
    } finally {
      setSavingAcct(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Danish Moms / VAT Rates */}
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="p-5 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-foreground">{t("Danish VAT / Tax Rates")}</h2>
              <p className="text-xs text-foreground-muted">Configure Moms rates (e.g. 25%, 0% Momsfrie) &amp; validity dates.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingTax(null);
                setTaxName("");
                setTaxCode("");
                setTaxRate("25");
                setTaxValidFrom("");
                setTaxValidTo("");
                setTaxDefault(false);
                setTaxActive(true);
                setTaxModalOpen(true);
              }}
              className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white"
            >
              {t("+ New Tax")}
            </button>
          </div>

          <div className="divide-y divide-border">
            {loading ? (
              <div className="p-5"><CardSkeleton count={3} className="h-10" /></div>
            ) : (
              taxes.map((tax) => (
                <div key={tax.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-foreground">{tax.name}</span>
                      {tax.code && (
                        <span className="rounded bg-background-subtle border border-border px-1.5 py-0.5 font-mono text-[10px]">
                          {tax.code}
                        </span>
                      )}
                      {tax.isDefault && (
                        <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[10px] font-bold text-accent">
                          {t("Default")}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-foreground-muted mt-0.5 font-mono">
                      {t("Rate:")} {tax.rate}% {tax.validFrom || tax.validTo ? `• ${tax.validFrom || "…"} → ${tax.validTo || "…"}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTax(tax);
                        setTaxName(tax.name);
                        setTaxCode(tax.code || "");
                        setTaxRate(String(tax.rate));
                        setTaxValidFrom(tax.validFrom || "");
                        setTaxValidTo(tax.validTo || "");
                        setTaxDefault(tax.isDefault);
                        setTaxActive(tax.isActive);
                        setTaxModalOpen(true);
                      }}
                      className="font-semibold text-accent hover:underline"
                    >
                      {t("Edit")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTaxTarget(tax)}
                      className="font-semibold text-error hover:underline"
                    >
                      {t("Delete")}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Revenue Accounts */}
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="p-5 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-foreground">{t("Revenue Accounts (Bogføring)")}</h2>
              <p className="text-xs text-foreground-muted">Danish chart-of-accounts mapping (e.g. `1010 · Salg af varer og ydelser`).</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingAcct(null);
                setAcctCode("");
                setAcctName("");
                setAcctDefault(false);
                setAcctActive(true);
                setAcctModalOpen(true);
              }}
              className="rounded-xl bg-accent px-3.5 py-2 text-xs font-semibold text-white"
            >
              {t("+ New Account")}
            </button>
          </div>

          <div className="divide-y divide-border">
            {loading ? (
              <div className="p-5"><CardSkeleton count={3} className="h-10" /></div>
            ) : (
              accounts.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 px-5 py-3.5 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-extrabold text-foreground">{a.code}</span>
                      <span className="font-semibold text-foreground">{a.name}</span>
                      {a.isDefault && (
                        <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[10px] font-bold text-accent">
                          {t("Default")}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-foreground-muted mt-0.5">
                      {a.isActive ? t("Active ledger account") : t("Inactive")}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAcct(a);
                        setAcctCode(a.code);
                        setAcctName(a.name);
                        setAcctDefault(a.isDefault);
                        setAcctActive(a.isActive);
                        setAcctModalOpen(true);
                      }}
                      className="font-semibold text-accent hover:underline"
                    >
                      {t("Edit")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteAcctTarget(a)}
                      className="font-semibold text-error hover:underline"
                    >
                      {t("Delete")}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Tax Modal */}
      <ModalDrawer
        open={taxModalOpen}
        onClose={() => setTaxModalOpen(false)}
        title={editingTax ? t("Edit Tax — {name}", { name: editingTax.name }) : t("New Tax Rate")}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTaxModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              {t("Cancel")}
            </button>
            <button
              type="submit"
              form="tax-form"
              disabled={savingTax}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              {savingTax ? t("Saving...") : t("Save Tax")}
            </button>
          </div>
        }
      >
        <form id="tax-form" onSubmit={handleSaveTax} className="space-y-3 text-xs">
          <div>
            <label htmlFor="accounting-tax-name" className="block font-semibold text-foreground mb-1">{t("Tax Name *")}</label>
            <input id="accounting-tax-name"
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
              <input id="accounting-code"
                type="text"
                value={taxCode}
                onChange={(e) => setTaxCode(e.target.value)}
                placeholder="MOMS25"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label htmlFor="accounting-rate" className="block font-semibold text-foreground mb-1">{t("Rate (%) *")}</label>
              <input id="accounting-rate"
                type="number"
                min={0}
                max={100}
                step="0.01"
                required
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                placeholder="25"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
          </div>
          {editingTax && Number(taxRate) !== editingTax.rate && (
            <div role="alert" className="rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2 text-[11px] text-warning-foreground">
              {t("Changing the rate from {from}% to {to}% updates every product linked to this tax and pushes the new prices to all registers. Past receipts are not changed.", { from: editingTax.rate, to: taxRate || "?" })}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="accounting-valid-from-yyyy-mm" className="block font-semibold text-foreground mb-1">{t("Valid From (YYYY-MM-DD)")}</label>
              <input id="accounting-valid-from-yyyy-mm"
                type="date"
                value={taxValidFrom}
                onChange={(e) => setTaxValidFrom(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label htmlFor="accounting-valid-to-yyyy-mm" className="block font-semibold text-foreground mb-1">{t("Valid To (YYYY-MM-DD)")}</label>
              <input id="accounting-valid-to-yyyy-mm"
                type="date"
                value={taxValidTo}
                onChange={(e) => setTaxValidTo(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={taxDefault}
              onChange={(e) => setTaxDefault(e.target.checked)}
              className="accent-accent"
            />
            {t("Default tax rate for new products")}
          </label>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={taxActive}
              onChange={(e) => setTaxActive(e.target.checked)}
              className="accent-accent"
            />
            {t("Active")}
          </label>
        </form>
      </ModalDrawer>

      {/* Revenue Account Modal */}
      <ModalDrawer
        open={acctModalOpen}
        onClose={() => setAcctModalOpen(false)}
        title={editingAcct ? t("Edit Account — {code}", { code: editingAcct.code }) : t("New Revenue Account")}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAcctModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              {t("Cancel")}
            </button>
            <button
              type="submit"
              form="acct-form"
              disabled={savingAcct}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              {savingAcct ? t("Saving...") : t("Save Account")}
            </button>
          </div>
        }
      >
        <form id="acct-form" onSubmit={handleSaveAccount} className="space-y-3 text-xs">
          <div>
            <label htmlFor="accounting-account-code" className="block font-semibold text-foreground mb-1">{t("Account Code *")}</label>
            <input id="accounting-account-code"
              type="text"
              required
              value={acctCode}
              onChange={(e) => setAcctCode(e.target.value)}
              placeholder="1010"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
            />
          </div>
          <div>
            <label htmlFor="accounting-account-name" className="block font-semibold text-foreground mb-1">{t("Account Name *")}</label>
            <input id="accounting-account-name"
              type="text"
              required
              value={acctName}
              onChange={(e) => setAcctName(e.target.value)}
              placeholder={t("Salg af varer og ydelser")}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={acctDefault}
              onChange={(e) => setAcctDefault(e.target.checked)}
              className="accent-accent"
            />
            {t("Default revenue account")}
          </label>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={acctActive}
              onChange={(e) => setAcctActive(e.target.checked)}
              className="accent-accent"
            />
            {t("Active")}
          </label>
        </form>
      </ModalDrawer>

      <ConfirmDialog
        open={Boolean(deleteTaxTarget)}
        onClose={() => setDeleteTaxTarget(null)}
        onConfirm={async () => {
          if (!deleteTaxTarget) return;
          try {
            await api.taxes.remove(deleteTaxTarget.id);
            setToast({ type: "info", message: t("Deleted tax \"{name}\".", { name: deleteTaxTarget.name }) });
            setDeleteTaxTarget(null);
            loadAll();
          } catch (err: unknown) {
            setToast({ type: "error", message: getErrorMessage(err, t("Failed to delete tax.")) });
            setDeleteTaxTarget(null);
          }
        }}
        title={t("Delete Tax Rate")}
        description={t("Delete tax \"{name}\"? A tax rate still linked to products cannot be deleted; move those products to another rate first.", { name: deleteTaxTarget?.name })}
        confirmLabel={t("Delete Tax")}
        destructive
      />

      <ConfirmDialog
        open={Boolean(deleteAcctTarget)}
        onClose={() => setDeleteAcctTarget(null)}
        onConfirm={async () => {
          if (!deleteAcctTarget) return;
          try {
            await api.revenueAccounts.remove(deleteAcctTarget.id);
            setToast({ type: "info", message: t("Deleted account {code}.", { code: deleteAcctTarget.code }) });
            setDeleteAcctTarget(null);
            loadAll();
          } catch (err: unknown) {
            setToast({ type: "error", message: getErrorMessage(err, t("Failed to delete revenue account.")) });
            setDeleteAcctTarget(null);
          }
        }}
        title={t("Delete Revenue Account")}
        description={t("Delete revenue account \"{code} · {name}\"? Accounts still linked to products cannot be deleted.", { code: deleteAcctTarget?.code, name: deleteAcctTarget?.name })}
        confirmLabel={t("Delete Account")}
        destructive
      />
    </div>
  );
}
