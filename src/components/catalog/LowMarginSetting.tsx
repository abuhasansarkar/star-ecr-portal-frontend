"use client";

import React, { useState } from "react";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/utils/format";
import { useT } from "@/i18n";

/** "Low-margin alert below X%" with an inline editor; the level is stored per merchant. */
export default function LowMarginSetting({ pct, onSaved }: { pct: number; onSaved: (pct: number) => void }) {
  const { t } = useT();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(pct));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const next = Number(value);
    if (!Number.isInteger(next) || next < 0 || next > 100) {
      setError(t("Enter a whole percentage from 0 to 100."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.settings.update({ lowMarginPct: next });
      onSaved(res.data.lowMarginPct);
      setEditing(false);
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("Could not save the low-margin level.")));
    } finally {
      setBusy(false);
    }
  };

  if (!editing) {
    return (
      <div className="mt-0.5 flex items-center gap-2 text-xs text-foreground-subtle">
        <span>{t("Low-margin alert below {pct}%", { pct })}</span>
        <button
          type="button"
          onClick={() => {
            setValue(String(pct));
            setEditing(true);
          }}
          className="font-semibold text-accent hover:underline"
        >
          {t("Change")}
        </button>
      </div>
    );
  }

  return (
    <div className="mt-1 space-y-1">
      <div className="flex items-center gap-1.5">
        <label htmlFor="low-margin-pct" className="sr-only">
          {t("Low-margin level (%)")}
        </label>
        <input
          id="low-margin-pct"
          type="number"
          min={0}
          max={100}
          step={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-20 rounded-lg border border-border bg-background px-2 py-1 text-xs font-mono text-foreground focus:border-accent focus:outline-none"
        />
        <span className="text-xs text-foreground-muted">%</span>
        <button type="button" disabled={busy} onClick={save} className="rounded-lg bg-accent px-2.5 py-1 text-xs font-bold text-accent-foreground disabled:opacity-50">
          {busy ? t("Saving...") : t("Save")}
        </button>
        <button type="button" disabled={busy} onClick={() => setEditing(false)} className="text-xs font-semibold text-foreground-muted hover:text-foreground">
          {t("Cancel")}
        </button>
      </div>
      {error ? <p className="text-xs text-error">{error}</p> : null}
    </div>
  );
}
