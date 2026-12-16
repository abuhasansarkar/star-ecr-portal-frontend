"use client";

import React, { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { formatDate, getErrorMessage } from "@/utils/format";
import { CryptoWhitelistItem } from "@/types/api";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import WhitelistEditDialog from "@/components/admin/WhitelistEditDialog";

import { useT } from "@/i18n";
import { CardSkeleton } from "@/components/ui/primitives";
export default function WhitelistPage() {
  const { t } = useT();
  const [items, setItems] = useState<CryptoWhitelistItem[]>([]);
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Check state
  const [checkEmail, setCheckEmail] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    isWhitelisted: boolean;
    email: string;
    merchantName?: string;
  } | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  // Add state
  const [newEmail, setNewEmail] = useState("");
  const [newMerchantName, setNewMerchantName] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newCountry, setNewCountry] = useState("");
  const [newRegistrationNumber, setNewRegistrationNumber] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  // Row action state
  const [busyRowId, setBusyRowId] = useState<number | string | null>(null);
  const [editTarget, setEditTarget] = useState<CryptoWhitelistItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CryptoWhitelistItem | null>(null);

  // Fetch list
  const fetchWhitelist = useCallback(async () => {
    setListError(null);
    try {
      const res = await api.whitelist.list();
      setItems(res.data || []);
    } catch (err: unknown) {
      setListError(getErrorMessage(err, t("Failed to load whitelist entries.")));
    } finally {
      setIsLoadingList(false);
    }
  }, [t]);

  useEffect(() => {
    let active = true;
    api.whitelist
      .list()
      .then((res) => {
        if (active) setItems(res.data || []);
      })
      .catch((err: unknown) => {
        if (active) setListError(getErrorMessage(err, t("Failed to load whitelist entries.")));
      })
      .finally(() => {
        if (active) setIsLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  // Handle checking
  const handleCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkEmail.trim()) return;

    setIsChecking(true);
    setCheckError(null);
    setCheckResult(null);

    try {
      const res = await api.whitelist.check(checkEmail.trim());
      setCheckResult(res.data);
    } catch (err: unknown) {
      setCheckError(getErrorMessage(err, t("Error checking email status.")));
    } finally {
      setIsChecking(false);
    }
  };

  // Handle adding
  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || !newMerchantName.trim()) {
      setAddError(t("Email and Merchant Name are required."));
      return;
    }
    if (!/^[A-Za-z]{2}$/.test(newCountry.trim())) {
      setAddError(t("Enter the country as a 2-letter code, e.g. SE or DE."));
      return;
    }
    if (newRegistrationNumber.trim().length < 2) {
      setAddError(t("Enter the business's national registration number."));
      return;
    }

    setIsSubmitting(true);
    setAddError(null);
    setAddSuccess(null);

    try {
      await api.whitelist.add({
        email: newEmail.trim(),
        merchantName: newMerchantName.trim(),
        country: newCountry.trim().toUpperCase(),
        registrationNumber: newRegistrationNumber.trim(),
        notes: newNotes.trim() || undefined,
      });
      setAddSuccess(t("Merchant \"{newMerchantName}\" ({newEmail}) was successfully whitelisted.", { newMerchantName, newEmail }));
      setNewEmail("");
      setNewMerchantName("");
      setNewNotes("");
      setNewCountry("");
      setNewRegistrationNumber("");
      await fetchWhitelist();
    } catch (err: unknown) {
      setAddError(getErrorMessage(err, t("Failed to add merchant to whitelist.")));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      {/* Page description */}
      <div className="rounded-2xl border border-warning/30 bg-warning-subtle/40 px-5 py-4 flex items-start gap-3">
        <span className="text-warning text-lg mt-0.5">⚠</span>
        <div>
          <p className="text-sm font-semibold text-warning-foreground">{t("Admin Operations Area")}</p>
          <p className="text-xs text-warning-foreground/80 mt-0.5">
            {t("Approve businesses without a Danish CVR. Check the company registry extract and the owner's identity before approving. They sign up with code")}{" "}
            <code className="font-mono font-semibold">00000000</code>.
          </p>
        </div>
      </div>

      {/* Top Grid: Checker + Add Form */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Quick Check Card */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">{t("Verify Whitelist Eligibility")}</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              {t("Check if an applicant email is approved for signup with CVR 00000000.")}
            </p>
          </div>

          <form onSubmit={handleCheck} className="space-y-3">
            <div className="flex gap-2">
              <input
                type="email"
                value={checkEmail}
                onChange={(e) => setCheckEmail(e.target.value)}
                placeholder="finance@company.se"
                required
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-border bg-background text-foreground text-sm placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <button
                type="submit"
                disabled={isChecking}
                className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 transition-colors"
              >
                {isChecking ? t("Checking...") : t("Check")}
              </button>
            </div>
          </form>

          {checkError && (
            <div className="rounded-lg border border-error/30 bg-error-subtle p-3 text-xs text-error-foreground">
              {checkError}
            </div>
          )}

          {checkResult && (
            <div
              className={`rounded-xl border p-4 text-sm transition-all ${
                checkResult.isWhitelisted
                  ? "border-success/30 bg-success-subtle text-success-foreground"
                  : "border-error/30 bg-error-subtle text-error-foreground"
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {checkResult.isWhitelisted ? (
                  <>
                    <svg className="h-5 w-5 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>{t("Approved for signup without CVR")}</span>
                  </>
                ) : (
                  <>
                    <svg className="h-5 w-5 text-error" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    <span>{t("Not Whitelisted (Forbidden)")}</span>
                  </>
                )}
              </div>
              <div className="mt-2 text-xs space-y-1">
                <div>{t("Email:")} <span className="font-mono">{checkResult.email}</span></div>
                {checkResult.merchantName && (
                  <div>{t("Merchant:")} <span className="font-medium">{checkResult.merchantName}</span></div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Add Merchant Form */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">{t("Approve International Merchant")}</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              {t("Record the business's country and national registration number. Your approval is logged with your name and the time.")}
            </p>
          </div>

          {addError && (
            <div className="rounded-lg border border-error/30 bg-error-subtle p-3 text-xs text-error-foreground">
              {addError}
            </div>
          )}

          {addSuccess && (
            <div className="rounded-lg border border-success/30 bg-success-subtle p-3 text-xs text-success-foreground">
              {addSuccess}
            </div>
          )}

          <form onSubmit={handleAdd} className="space-y-3">
            <div>
              <label htmlFor="whitelist-email" className="block text-xs font-medium text-foreground-muted mb-1">
                {t("Merchant Email")} <span className="text-error">*</span>
              </label>
              <input
                id="whitelist-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="finance@company.se"
                required
                className="w-full px-3.5 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label htmlFor="whitelist-merchant-name" className="block text-xs font-medium text-foreground-muted mb-1">
                {t("Merchant / Business Name")} <span className="text-error">*</span>
              </label>
              <input
                id="whitelist-merchant-name"
                type="text"
                value={newMerchantName}
                onChange={(e) => setNewMerchantName(e.target.value)}
                placeholder="Nordic Trading AB"
                required
                className="w-full px-3.5 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="whitelist-country" className="block text-xs font-medium text-foreground-muted mb-1">
                  {t("Country")} <span className="text-error">*</span>
                </label>
                <input
                  id="whitelist-country"
                  type="text"
                  value={newCountry}
                  onChange={(e) => setNewCountry(e.target.value.toUpperCase().slice(0, 2))}
                  placeholder="SE"
                  required
                  maxLength={2}
                  autoComplete="off"
                  className="w-full px-3.5 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono uppercase placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="col-span-2">
                <label htmlFor="whitelist-registration" className="block text-xs font-medium text-foreground-muted mb-1">
                  {t("Registration number")} <span className="text-error">*</span>
                </label>
                <input
                  id="whitelist-registration"
                  type="text"
                  value={newRegistrationNumber}
                  onChange={(e) => setNewRegistrationNumber(e.target.value)}
                  placeholder="556677-8899"
                  required
                  maxLength={64}
                  autoComplete="off"
                  className="w-full px-3.5 py-2 rounded-lg border border-border bg-background text-foreground text-sm font-mono placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>

            <div>
              <label htmlFor="whitelist-notes" className="block text-xs font-medium text-foreground-muted mb-1">
                {t("Notes (Optional)")}
              </label>
              <input
                id="whitelist-notes"
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder={t("Evidence checked, e.g. registry extract and owner ID")}
                className="w-full px-3.5 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 transition-colors"
            >
              {isSubmitting ? t("Adding to Whitelist...") : t("+ Whitelist Merchant")}
            </button>
          </form>
        </div>
      </div>

      {/* Whitelist Table */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="p-6 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">{t("Active Whitelisted Merchants")}</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              {t("Businesses approved to sign up without a Danish CVR")}
            </p>
          </div>
          <button
            onClick={fetchWhitelist}
            disabled={isLoadingList}
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card-hover transition-colors"
          >
            {isLoadingList ? t("Refreshing...") : t("↻ Refresh")}
          </button>
        </div>

        {listError ? (
          <div className="p-6 text-sm text-error bg-error-subtle">{listError}</div>
        ) : isLoadingList ? (
          <div className="p-5"><CardSkeleton count={4} className="h-12" /></div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-foreground-muted">
            {t("No approved international merchants yet. Add one above.")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-background-subtle border-b border-border text-xs uppercase text-foreground-muted">
                <tr>
                  <th className="px-6 py-3 font-semibold">{t("Email")}</th>
                  <th className="px-6 py-3 font-semibold">{t("Merchant Name")}</th>
                  <th className="px-6 py-3 font-semibold">{t("Registration")}</th>
                  <th className="px-6 py-3 font-semibold">{t("Status")}</th>
                  <th className="px-6 py-3 font-semibold">{t("Notes")}</th>
                  <th className="px-6 py-3 font-semibold">{t("Created")}</th>
                  <th className="px-6 py-3 font-semibold text-right">{t("Actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => {
                  const isBusy = busyRowId === item.id;
                  const isActive = item.isActive !== false;
                  return (
                    <tr key={item.id} className="hover:bg-card-hover/50 transition-colors">
                      <td className="px-6 py-4 font-mono text-xs font-medium text-foreground">
                        {item.email}
                      </td>
                      <td className="px-6 py-4 font-medium text-foreground">
                        {item.merchantName}
                      </td>
                      <td className="px-6 py-4 text-xs text-foreground-muted">
                        {item.country || item.registrationNumber ? (
                          <span className="font-mono">{[item.country, item.registrationNumber].filter(Boolean).join(" · ")}</span>
                        ) : (
                          <span className="text-warning-foreground">{t("Missing: add country and registration number")}</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-xs">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                            isActive
                              ? "border-success/30 bg-success-subtle text-success-foreground"
                              : "border-border bg-background-subtle text-foreground-muted"
                          }`}
                        >
                          {isActive ? t("Active") : t("Paused")}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs text-foreground-muted">
                        {item.notes || "—"}
                      </td>
                      <td className="px-6 py-4 text-xs text-foreground-muted">
                        {item.createdAt ? formatDate(item.createdAt) : "—"}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setEditTarget(item)}
                            className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
                          >
                            {t("Edit")}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyRowId(item.id);
                              try {
                                await api.whitelist.update(item.id, { isActive: !isActive });
                                await fetchWhitelist();
                              } catch (err: unknown) {
                                setListError(getErrorMessage(err, t("Failed to update whitelist status.")));
                              } finally {
                                setBusyRowId(null);
                              }
                            }}
                            className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
                          >
                            {isActive ? t("Pause") : t("Activate")}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setDeleteTarget(item)}
                            className="rounded-lg border border-error/30 bg-error-subtle px-2.5 py-1 text-xs font-semibold text-error hover:bg-error/20 disabled:opacity-50"
                          >
                            {t("Delete")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <WhitelistEditDialog
        key={editTarget?.id ?? "none"}
        item={editTarget}
        onClose={() => setEditTarget(null)}
        onSaved={() => {
          setEditTarget(null);
          void fetchWhitelist();
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t("Remove Whitelisted Merchant")}
        description={
          deleteTarget
            ? t("Remove {email} ({merchantName}) from the approved list? They will no longer be able to sign up without a CVR.", { email: deleteTarget.email, merchantName: deleteTarget.merchantName })
            : ""
        }
        confirmLabel={t("Remove Entry")}
        destructive
        isBusy={busyRowId !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setBusyRowId(deleteTarget.id);
          try {
            await api.whitelist.remove(deleteTarget.id);
            setDeleteTarget(null);
            await fetchWhitelist();
          } catch (err: unknown) {
            setListError(getErrorMessage(err, t("Failed to remove whitelist entry.")));
          } finally {
            setBusyRowId(null);
          }
        }}
      />
    </div>
  );
}
