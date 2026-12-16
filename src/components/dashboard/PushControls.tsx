"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/i18n";
import { formatDateTime } from "@/utils/format";

export function DeviceSync({ id, manage }: { id: string; manage: boolean }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Awaited<ReturnType<typeof api.devices.syncStatus>>["data"]>();
  const [history, setHistory] = useState<Awaited<ReturnType<typeof api.notifications.deliveries>>["data"]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = async () => {
      try {
        const [s,h] = await Promise.all([api.devices.syncStatus(id), api.notifications.deliveries(id)]);
        if (active) { setStatus(s.data); setHistory(h.data); }
      } catch { if (active) setMessage(t("Could not load sync status.")); }
    };
    void load();
    const timer = setInterval(load, 15000);
    return () => { active = false; clearInterval(timer); };
  }, [id, open, revision, t]);
  async function refresh() {
    setBusy(true);
    try {
      await api.devices.requestSync(id);
      setMessage(t("Sync queued. Waiting for the register."));
      setRevision(v => v + 1);
    } catch { setMessage(t("Could not request sync.")); }
    finally { setBusy(false); }
  }
  return <div className="mt-2 whitespace-normal text-xs">
    <button type="button" className="font-semibold text-accent hover:underline" aria-expanded={open}
      onClick={() => setOpen(v => !v)}>{t("Device sync and history")}</button>
    {open && <div className="mt-2 w-64 space-y-2 rounded-lg border border-border p-3">
      {status && <>
        <p>FCM · {t(!status.fcmEnabled ? "Provider disabled" : status.registered ? "Token registered" : "No device token")}</p>
        <p>{t("Awaiting sync")} · {status.pending} / {t("Delivery errors")} · {status.failures}</p>
        <p>{t("Last confirmed sync")} · {status.lastSync ? formatDateTime(status.lastSync) : "—"}</p>
      </>}
      {manage && <button type="button" className="rounded border border-border px-2 py-1 text-accent"
        disabled={busy} onClick={refresh}>{t("Request sync")}</button>}
      <p role="status">{status?.pending === 0 && message === t("Sync queued. Waiting for the register.") ? "" : message}</p>
      <ul className="max-h-48 divide-y divide-border overflow-y-auto">
        {history.map(h => <li key={h.id} className="py-2">
          <strong>{h.topic}</strong> · {formatDateTime(h.createdAt)}
          <div>{t(h.syncedAt ? "Sync confirmed" : h.lastError ? "Delivery error" : h.acceptedAt ? "Provider accepted" : "Awaiting sync")} · {t("Attempts")} {h.attempts}</div>
        </li>)}
      </ul>
    </div>}
  </div>;
}

export function BrowserAlerts() {
  const { t } = useT();
  const [key, setKey] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    let active = true;
    async function init() {
      const {data} = await api.notifications.preferences();
      const registration = await navigator.serviceWorker.getRegistration("/starpay-alerts/");
      const sub = await registration?.pushManager.getSubscription();
      if (active) { setKey(data.webPushPublicKey || ""); setEnabled(!!sub); }
    }
    void init().catch(() => {});
    return () => { active = false; };
  }, []);
  async function toggle() {
    setBusy(true); setError(false);
    try {
      if (!enabled && await Notification.requestPermission() !== "granted") throw Error();
      const reg = await navigator.serviceWorker.register("/starpay-alerts/sw.js");
      if (!reg.active) {
        const worker = reg.installing ?? reg.waiting;
        if (!worker) throw Error();
        await new Promise<void>((resolve,reject) => {
          const check = () => {
            if (worker.state === "activated") resolve();
            if (worker.state === "redundant") reject();
          };
          worker.addEventListener("statechange", check);
          check();
        });
      }
      const existing = await reg.pushManager.getSubscription();
      if (enabled) {
        if (existing) {
          await api.notifications.subscribe({endpoint:existing.endpoint, enabled:false});
          await existing.unsubscribe();
        }
        setEnabled(false);
      } else {
        const sub = existing ?? await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:key});
        try { await api.notifications.subscribe(sub.toJSON()); }
        catch (e) { if (!existing) await sub.unsubscribe(); throw e; }
        setEnabled(true);
      }
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  if (!key && !enabled) return null;
  return <div className="border-b border-border p-3 text-xs">
    <button type="button" className="font-semibold text-accent" disabled={busy} onClick={toggle}>
      {t(enabled ? "Turn off browser alerts" : "Enable browser alerts")}
    </button>
    {error && <p role="alert">{t("Could not change browser alerts. Check notification permissions.")}</p>}
  </div>;
}
