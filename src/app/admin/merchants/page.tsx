"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, getErrorMessage } from "@/utils/format";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import type { UnverifiedMerchant } from "@/types/api";

/** Admin queue: merchants with a CVR whose ownership is not verified yet (e.g. Virk has no email for them). */
export default function MerchantVerificationPage() {
  const [items, setItems] = useState<UnverifiedMerchant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [target, setTarget] = useState<UnverifiedMerchant | null>(null);
  const [busy, setBusy] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);
  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    api.cvrOwnership
      .adminListUnverified()
      .then((res) => {
        if (active) setItems(res.data);
      })
      .catch((err: unknown) => {
        if (active) setError(getErrorMessage(err, "Could not load merchants awaiting verification."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const confirmVerify = async () => {
    if (!target) return;
    setBusy(true);
    try {
      await api.cvrOwnership.adminVerify(target.id);
      setNotice(`${target.companyName ?? target.email} (CVR ${target.cvr}) is now verified.`);
      setTarget(null);
      load();
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Could not verify the merchant."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      <div className="rounded-2xl border border-warning/30 bg-warning-subtle/40 px-5 py-4">
        <p className="text-sm font-semibold text-warning-foreground">CVR ownership verification</p>
        <p className="text-xs text-warning-foreground/80 mt-0.5">
          Merchants verify themselves with a code sent to their CVR-registered email. Verify manually only after checking documents that prove the
          person controls the company. Every manual verification is written to the config audit log.
        </p>
      </div>

      {notice ? (
        <p role="status" className="rounded-xl border border-success/40 bg-success-subtle p-3 text-xs text-success-foreground">{notice}</p>
      ) : null}

      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="p-6 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Awaiting verification</h2>
            <p className="text-xs text-foreground-muted mt-0.5">They can use training mode, but not record live sales or export SAF-T.</p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card-hover"
          >
            {loading ? "Refreshing..." : "↻ Refresh"}
          </button>
        </div>
        {error ? (
          <div role="alert" className="p-6 text-sm text-error bg-error-subtle">{error}</div>
        ) : loading && items.length === 0 ? (
          <div className="p-8 text-center text-sm text-foreground-muted">Loading...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-foreground-muted">No merchants are waiting for verification.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase text-foreground-muted">
                  <th className="p-3.5">Company</th>
                  <th className="p-3.5">CVR</th>
                  <th className="p-3.5">Account</th>
                  <th className="p-3.5">Signed up</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((m) => (
                  <tr key={m.id} className="hover:bg-background-subtle">
                    <td className="p-3.5 font-semibold text-foreground">{m.companyName ?? "—"}</td>
                    <td className="p-3.5 font-mono">{m.cvr}</td>
                    <td className="p-3.5 text-foreground-muted">
                      {m.name ? <span className="block text-foreground">{m.name}</span> : null}
                      {m.email}
                    </td>
                    <td className="p-3.5 text-foreground-muted">{formatDateTime(m.createdAt)}</td>
                    <td className="p-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setTarget(m)}
                        className="rounded-lg border border-border px-3 py-1 font-semibold text-accent hover:bg-card-hover"
                      >
                        Mark verified
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(target)}
        title="Verify company ownership manually"
        description={
          target
            ? `Confirm that you have checked documents proving that ${target.email} controls ${target.companyName ?? "the company"} (CVR ${target.cvr}). This unlocks live sales and SAF-T exports.`
            : ""
        }
        confirmLabel="Mark verified"
        isBusy={busy}
        onClose={() => !busy && setTarget(null)}
        onConfirm={confirmVerify}
      />
    </div>
  );
}
