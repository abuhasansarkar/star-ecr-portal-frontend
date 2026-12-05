"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, getErrorMessage } from "@/utils/format";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import type { Branch, PairedDevice, PairingCode } from "@/types/api";

function useSecondsLeft(expiresAt: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);
  return expiresAt ? Math.max(0, Math.round((new Date(expiresAt).getTime() - now) / 1000)) : 0;
}

export default function DevicesPage() {
  const [devices, setDevices] = useState<PairedDevice[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [name, setName] = useState("");
  const [branchId, setBranchId] = useState("");
  const [creating, setCreating] = useState(false);
  const [pairing, setPairing] = useState<PairingCode | null>(null);
  const secondsLeft = useSecondsLeft(pairing?.expiresAt ?? null);

  const [revokeTarget, setRevokeTarget] = useState<PairedDevice | null>(null);
  const [revoking, setRevoking] = useState(false);

  const reload = useCallback(() => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([api.devices.list(), api.branches.list()])
      .then(([devRes, brRes]) => {
        if (!active) return;
        setDevices(devRes.data);
        setBranches(brRes.data);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (active) setLoadError(getErrorMessage(err, "Could not load POS devices."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setToast({ type: "error", message: "Give the register a name, for example “Kasse 1”." });
      return;
    }
    setCreating(true);
    try {
      const res = await api.devices.createPairingCode({ name: name.trim(), branchId: branchId || null });
      setPairing(res.data);
      setName("");
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Could not create a pairing code.") });
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await api.devices.revoke(revokeTarget.id);
      setToast({ type: "success", message: `${revokeTarget.registerName} can no longer reach StarPay.` });
      setRevokeTarget(null);
      reload();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Could not revoke the device.") });
    } finally {
      setRevoking(false);
    }
  };

  const branchName = (id: string | null) => branches.find((b) => b.id === id)?.name ?? "No branch";
  const activeCount = devices.filter((d) => d.active).length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="grid gap-6 lg:grid-cols-5">
        <form onSubmit={handleCreateCode} className="lg:col-span-2 rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4 text-xs">
          <div>
            <h2 className="text-base font-bold text-foreground">Pair a new POS device</h2>
            <p className="text-foreground-muted">
              Create a one-time code and type it on the register. The device gets its own key that only works for selling, shifts and
              reports on that register, never for your portal settings.
            </p>
          </div>
          <div>
            <label htmlFor="device-name" className="block font-semibold text-foreground mb-1">Register name</label>
            <input
              id="device-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              placeholder="Kasse 1"
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="device-branch" className="block font-semibold text-foreground mb-1">Branch</label>
            <select
              id="device-branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value="">No branch</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
          >
            {creating ? "Creating..." : "Create pairing code"}
          </button>
        </form>

        <div className="lg:col-span-3 rounded-2xl border border-border bg-card p-5 shadow-xs flex flex-col items-center justify-center text-center text-xs min-h-[220px]">
          {pairing && secondsLeft > 0 ? (
            <div className="space-y-3" role="status" aria-live="polite">
              <p className="font-semibold text-foreground-muted">Pairing code for {pairing.name}</p>
              <p className="font-mono text-4xl font-extrabold tracking-[0.2em] text-foreground" data-testid="pairing-code">
                {pairing.code}
              </p>
              <p className="text-foreground-muted">
                Expires in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")} · works once
              </p>
              <p className="text-foreground-muted max-w-sm">
                On the register, open <strong>Settings → Pair with StarPay</strong> and enter this code. Then refresh the list below.
              </p>
              <button type="button" onClick={reload} className="rounded-xl border border-border px-3 py-2 font-semibold text-foreground hover:bg-card-hover">
                Refresh device list
              </button>
            </div>
          ) : pairing ? (
            <div className="space-y-3">
              <p className="text-foreground-muted">The pairing code for {pairing.name} has expired.</p>
              <button type="button" onClick={() => setPairing(null)} className="font-semibold text-accent hover:underline">
                Dismiss
              </button>
            </div>
          ) : (
            <p className="text-foreground-muted max-w-sm">
              A pairing code appears here. Codes expire after 10 minutes and can be used once. Re-pairing a register replaces its old key.
            </p>
          )}
        </div>
      </div>

      {loadError ? (
        <div role="alert" className="rounded-2xl border border-error/30 bg-error-subtle p-5 text-xs text-error">
          {loadError}{" "}
          <button type="button" onClick={reload} className="font-semibold underline">Try again</button>
        </div>
      ) : null}

      <section className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden" aria-labelledby="devices-title">
        <div className="p-5 pb-3 flex items-center justify-between">
          <h2 id="devices-title" className="text-base font-bold text-foreground">Paired devices ({activeCount} active)</h2>
          <button type="button" onClick={reload} disabled={loading} className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-card-hover disabled:opacity-50">
            {loading ? "Refreshing..." : "↻ Refresh"}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-y border-border bg-background-subtle text-[11px] font-bold uppercase text-foreground-muted">
                <th className="p-3.5">Register</th>
                <th className="p-3.5">Branch</th>
                <th className="p-3.5">Key</th>
                <th className="p-3.5">Paired</th>
                <th className="p-3.5">Last seen</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {devices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-foreground-muted">
                    {loading ? "Loading..." : "No devices paired yet. Create a pairing code to connect your first register."}
                  </td>
                </tr>
              ) : (
                devices.map((d) => (
                  <tr key={d.id} className={d.active ? "hover:bg-background-subtle" : "opacity-60"}>
                    <td className="p-3.5">
                      <span className="font-semibold text-foreground">{d.registerName}</span>
                      <span className="block font-mono text-[11px] text-foreground-muted">{d.terminalId}</span>
                    </td>
                    <td className="p-3.5 text-foreground-muted">{branchName(d.branchId)}</td>
                    <td className="p-3.5 font-mono text-foreground-muted">{d.tokenPrefix}…</td>
                    <td className="p-3.5 text-foreground-muted">{formatDateTime(d.createdAt)}</td>
                    <td className="p-3.5 text-foreground-muted">
                      {formatDateTime(d.lastUsedAt)}
                      {d.lastUsedIp ? <span className="block font-mono text-[11px]">{d.lastUsedIp}</span> : null}
                    </td>
                    <td className="p-3.5">
                      {d.active ? (
                        <span className="rounded-full bg-success-subtle px-2 py-0.5 font-semibold text-success-foreground">Active</span>
                      ) : (
                        <span className="rounded-full bg-error-subtle px-2 py-0.5 font-semibold text-error">Revoked {formatDateTime(d.revokedAt)}</span>
                      )}
                    </td>
                    <td className="p-3.5 text-right">
                      {d.active ? (
                        <button
                          type="button"
                          onClick={() => setRevokeTarget(d)}
                          className="rounded-lg border border-error/30 px-3 py-1 font-semibold text-error hover:bg-error-subtle"
                        >
                          Revoke
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title={`Revoke ${revokeTarget?.registerName ?? "device"}?`}
        description="The register is disconnected immediately and can no longer record sales. Use this for lost, stolen or replaced devices. You can pair it again with a new code."
        confirmLabel="Revoke device"
        destructive
        isBusy={revoking}
        onClose={() => !revoking && setRevokeTarget(null)}
        onConfirm={handleRevoke}
      />
    </div>
  );
}
