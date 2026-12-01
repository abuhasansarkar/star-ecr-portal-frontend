"use client";

import React, { useState, useEffect, useCallback } from "react";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/utils/format";
import { CryptoWhitelistItem } from "@/types/api";
import ConfirmDialog from "@/components/ui/ConfirmDialog";

export default function WhitelistPage() {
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [addSuccess, setAddSuccess] = useState<string | null>(null);

  // Row action state
  const [busyRowId, setBusyRowId] = useState<number | string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CryptoWhitelistItem | null>(null);

  // Fetch list
  const fetchWhitelist = useCallback(async () => {
    setListError(null);
    try {
      const res = await api.whitelist.list();
      setItems(res.data || []);
    } catch (err: unknown) {
      setListError(getErrorMessage(err, "Failed to load whitelist entries."));
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api.whitelist
      .list()
      .then((res) => {
        if (active) setItems(res.data || []);
      })
      .catch((err: unknown) => {
        if (active) setListError(getErrorMessage(err, "Failed to load whitelist entries."));
      })
      .finally(() => {
        if (active) setIsLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
      setCheckError(getErrorMessage(err, "Error checking email status."));
    } finally {
      setIsChecking(false);
    }
  };

  // Handle adding
  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || !newMerchantName.trim()) {
      setAddError("Email and Merchant Name are required.");
      return;
    }

    setIsSubmitting(true);
    setAddError(null);
    setAddSuccess(null);

    try {
      await api.whitelist.add({
        email: newEmail.trim(),
        merchantName: newMerchantName.trim(),
        notes: newNotes.trim() || undefined,
      });
      setAddSuccess(`Merchant "${newMerchantName}" (${newEmail}) was successfully whitelisted.`);
      setNewEmail("");
      setNewMerchantName("");
      setNewNotes("");
      await fetchWhitelist();
    } catch (err: unknown) {
      setAddError(getErrorMessage(err, "Failed to add merchant to whitelist."));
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
          <p className="text-sm font-semibold text-warning-foreground">Admin Operations Area</p>
          <p className="text-xs text-warning-foreground/80 mt-0.5">
            Manage authorized merchant emails permitted to bypass Danish CVR verification using code{" "}
            <code className="font-mono font-semibold">00000000</code>.
          </p>
        </div>
      </div>

      {/* Top Grid: Checker + Add Form */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Quick Check Card */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Verify Whitelist Eligibility</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Check if an applicant email is currently authorized for CVR 00000000 registration.
            </p>
          </div>

          <form onSubmit={handleCheck} className="space-y-3">
            <div className="flex gap-2">
              <input
                type="email"
                value={checkEmail}
                onChange={(e) => setCheckEmail(e.target.value)}
                placeholder="merchant@crypto.io"
                required
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-border bg-background text-foreground text-sm placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <button
                type="submit"
                disabled={isChecking}
                className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 transition-colors"
              >
                {isChecking ? "Checking..." : "Check"}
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
                    <span>Pre-Approved for Crypto Signup</span>
                  </>
                ) : (
                  <>
                    <svg className="h-5 w-5 text-error" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    <span>Not Whitelisted (Forbidden)</span>
                  </>
                )}
              </div>
              <div className="mt-2 text-xs space-y-1">
                <div>Email: <span className="font-mono">{checkResult.email}</span></div>
                {checkResult.merchantName && (
                  <div>Merchant: <span className="font-medium">{checkResult.merchantName}</span></div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Add Merchant Form */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Add Authorized Crypto Merchant</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Add a new pre-approved crypto merchant partner.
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
                Merchant Email <span className="text-error">*</span>
              </label>
              <input
                id="whitelist-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="partner@cryptopay.io"
                required
                className="w-full px-3.5 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label htmlFor="whitelist-merchant-name" className="block text-xs font-medium text-foreground-muted mb-1">
                Merchant / Business Name <span className="text-error">*</span>
              </label>
              <input
                id="whitelist-merchant-name"
                type="text"
                value={newMerchantName}
                onChange={(e) => setNewMerchantName(e.target.value)}
                placeholder="CryptoPay International Ltd"
                required
                className="w-full px-3.5 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label htmlFor="whitelist-notes" className="block text-xs font-medium text-foreground-muted mb-1">
                Notes (Optional)
              </label>
              <input
                id="whitelist-notes"
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Pre-approved Tier 1 crypto merchant"
                className="w-full px-3.5 py-2 rounded-lg border border-border bg-background text-foreground text-sm placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 transition-colors"
            >
              {isSubmitting ? "Adding to Whitelist..." : "+ Whitelist Merchant"}
            </button>
          </form>
        </div>
      </div>

      {/* Whitelist Table */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="p-6 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Active Whitelisted Merchants</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Pre-approved crypto merchants authorized to bypass Danish CVR lookup
            </p>
          </div>
          <button
            onClick={fetchWhitelist}
            disabled={isLoadingList}
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card-hover transition-colors"
          >
            {isLoadingList ? "Refreshing..." : "↻ Refresh"}
          </button>
        </div>

        {listError ? (
          <div className="p-6 text-sm text-error bg-error-subtle">{listError}</div>
        ) : isLoadingList ? (
          <div className="p-8 text-center text-sm text-foreground-muted">Loading whitelist records...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-foreground-muted">
            No whitelisted crypto merchants found. Add one above or check backend connectivity.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-background-subtle border-b border-border text-xs uppercase text-foreground-muted">
                <tr>
                  <th className="px-6 py-3 font-semibold">Email</th>
                  <th className="px-6 py-3 font-semibold">Merchant Name</th>
                  <th className="px-6 py-3 font-semibold">Status</th>
                  <th className="px-6 py-3 font-semibold">Notes</th>
                  <th className="px-6 py-3 font-semibold">Created</th>
                  <th className="px-6 py-3 font-semibold text-right">Actions</th>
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
                      <td className="px-6 py-4 text-xs">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                            isActive
                              ? "border-success/30 bg-success-subtle text-success-foreground"
                              : "border-border bg-background-subtle text-foreground-muted"
                          }`}
                        >
                          {isActive ? "Active" : "Paused"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-xs text-foreground-muted">
                        {item.notes || "—"}
                      </td>
                      <td className="px-6 py-4 text-xs text-foreground-muted">
                        {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              setBusyRowId(item.id);
                              try {
                                await api.whitelist.update(item.id, { isActive: !isActive });
                                await fetchWhitelist();
                              } catch (err: unknown) {
                                setListError(getErrorMessage(err, "Failed to update whitelist status."));
                              } finally {
                                setBusyRowId(null);
                              }
                            }}
                            className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
                          >
                            {isActive ? "Pause" : "Activate"}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setDeleteTarget(item)}
                            className="rounded-lg border border-error/30 bg-error-subtle px-2.5 py-1 text-xs font-semibold text-error hover:bg-error/20 disabled:opacity-50"
                          >
                            Delete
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

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Whitelisted Merchant"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.email} (${deleteTarget.merchantName}) from the crypto whitelist? They will no longer be able to onboard with CVR 00000000.`
            : ""
        }
        confirmLabel="Remove Entry"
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
            setListError(getErrorMessage(err, "Failed to remove whitelist entry."));
          } finally {
            setBusyRowId(null);
          }
        }}
      />
    </div>
  );
}
