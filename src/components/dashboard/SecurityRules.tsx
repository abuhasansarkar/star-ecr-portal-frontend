"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/utils/format";
import { useT } from "@/i18n";
import { useOptionalAuth } from "@/context/AuthContext";
import type { MerchantSettings } from "@/types/api";

type RuleKey = "requireTeam2fa" | "blockOtherBranchLogin";

const RULES: { key: RuleKey; label: string; hint: string; ownerOrAdminOnly: boolean }[] = [
  {
    key: "requireTeam2fa",
    label: "Require two-factor sign-in for the team",
    hint: "Team members must set up an authenticator app before they can use the portal.",
    ownerOrAdminOnly: true,
  },
  {
    key: "blockOtherBranchLogin",
    label: "Cashiers only on their own branch",
    hint: "Refuse a cashier's PIN login on a register in another branch. Off: the login works with a warning.",
    ownerOrAdminOnly: false,
  },
];

/** Company-wide security switches: team two-factor and cashier branch rule. Each switch saves at once. */
export default function SecurityRules() {
  const { t } = useT();
  const user = useOptionalAuth()?.user;
  const isOwnerOrAdmin = user?.role !== "team" || user?.teamRole === "administrator";
  const [settings, setSettings] = useState<MerchantSettings | null>(null);
  const [saving, setSaving] = useState<RuleKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.settings
      .get()
      .then((res) => active && setSettings(res.data))
      .catch((err: unknown) => active && setError(getErrorMessage(err, t("Could not load the security settings."))));
    return () => {
      active = false;
    };
  }, [t]);

  const toggle = async (key: RuleKey) => {
    if (!settings) return;
    setSaving(key);
    setError(null);
    try {
      const res = await api.settings.update({ [key]: !settings[key] });
      setSettings(res.data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("Could not save the setting.")));
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4" aria-labelledby="security-rules-title">
      <div>
        <h2 id="security-rules-title" className="text-base font-bold text-foreground">
          {t("Security rules")}
        </h2>
        <p className="mt-0.5 text-xs text-foreground-muted">{t("Rules for everyone who works in this company.")}</p>
      </div>
      {error ? <p className="text-xs font-medium text-error">{error}</p> : null}
      {settings ? (
        <div className="divide-y divide-border">
          {RULES.filter((r) => isOwnerOrAdmin || !r.ownerOrAdminOnly).map((r) => (
            <div key={r.key} className="flex items-center justify-between gap-3 py-2.5">
              <div>
                <div className="text-xs font-semibold text-foreground">{t(r.label)}</div>
                <div className="text-[11px] text-foreground-muted">{t(r.hint)}</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings[r.key]}
                aria-label={t(r.label)}
                disabled={saving !== null}
                onClick={() => void toggle(r.key)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${settings[r.key] ? "bg-accent" : "bg-border"}`}
              >
                <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${settings[r.key] ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
            </div>
          ))}
        </div>
      ) : !error ? (
        <p className="text-xs text-foreground-muted">{t("Loading...")}</p>
      ) : null}
    </div>
  );
}
