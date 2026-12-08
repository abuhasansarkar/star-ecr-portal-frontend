"use client";

import React, { useState, useMemo } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks";
import { getErrorMessage } from "@/utils/format";
import { encodeQR, renderQRSVG } from "@/utils/qr";

import { useT } from "@/i18n";
type Mode = "idle" | "enable-password" | "setup" | "disable" | "regenerate" | "codes";

/** Pulls the base32 secret out of an otpauth:// URI for manual entry in an authenticator app. */
function secretFromUri(uri: string): string {
  try {
    return new URL(uri.replace(/^otpauth:\/\//, "https://")).searchParams.get("secret") ?? "";
  } catch {
    return "";
  }
}

const groupKey = (key: string) => key.replace(/(.{4})/g, "$1 ").trim();

export default function TwoFactorSettings() {
  const { t } = useT();
  const { user, refreshUser } = useAuth();
  const enabled = Boolean(user?.twoFactorEnabled);
  const [mode, setMode] = useState<Mode>("idle");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [totpUri, setTotpUri] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [code, setCode] = useState("");

  // QR code for the setup phase
  const qrSvg = useMemo(() => {
    if (!totpUri) return null;
    try {
      const matrix = encodeQR(totpUri);
      return renderQRSVG(matrix, { size: 160, darkColor: "#1a1a1a", lightColor: "#fff" });
    } catch {
      return null;
    }
  }, [totpUri]);

  const reset = (next: Mode = "idle") => {
    setMode(next);
    setPassword("");
    setCode("");
    setError(null);
  };

  const run = async (fn: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err: unknown) {
      setError(getErrorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const startSetup = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const res = await api.auth.enableTwoFactor(password || undefined);
      setTotpUri(res.totpURI);
      setBackupCodes(res.backupCodes);
      setPassword("");
      setMode("setup");
    }, t("Could not start two-factor setup. Check your password."));
  };

  const confirmSetup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError(t("Enter the 6-digit code shown in your authenticator app."));
      return;
    }
    void run(async () => {
      await api.auth.verifyTotp(code);
      await refreshUser();
      setNotice(t("Two-factor login is on. You will be asked for a code each time you sign in."));
      setTotpUri("");
      setBackupCodes([]);
      reset();
    }, t("That code is not valid. Check the time on your phone and try again."));
  };

  const disable = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api.auth.disableTwoFactor(password || undefined);
      await refreshUser();
      setNotice(t("Two-factor login is off."));
      reset();
    }, t("Could not turn off two-factor login. Check your password."));
  };

  const regenerate = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const res = await api.auth.generateBackupCodes(password || undefined);
      setBackupCodes(res.backupCodes);
      setPassword("");
      setMode("codes");
    }, t("Could not create new backup codes. Check your password."));
  };

  const copyCodes = () => {
    navigator.clipboard?.writeText(backupCodes.join("\n")).catch(() => {});
    setNotice(t("Backup codes copied."));
  };

  const passwordField = (
    <div>
      <label htmlFor="tfa-password" className="block text-xs font-semibold text-foreground mb-1">{t("Current password")}</label>
      <input
        id="tfa-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
      />
      <p className="mt-1 text-[11px] text-foreground-muted">{t("Leave empty if you only sign in with Google.")}</p>
    </div>
  );

  const codesList = (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-foreground">{t("Backup codes")}</p>
      <p className="text-[11px] text-foreground-muted">
        {t("Store these somewhere safe. Each code signs you in once if you lose your phone. They are shown only now.")}
      </p>
      <ul className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-background p-3 font-mono text-xs" aria-label={t("Backup codes")}>
        {backupCodes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <button type="button" onClick={copyCodes} className="text-xs font-semibold text-accent hover:underline">
        {t("Copy codes")}
      </button>
    </div>
  );

  return (
    <div className="space-y-3 py-2 border-t border-border" aria-labelledby="tfa-heading">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div id="tfa-heading" className="text-sm font-semibold text-foreground">
            {t("Two-factor login")}{" "}
            <span
              className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                enabled ? "bg-success-subtle text-success-foreground" : "bg-warning-subtle text-warning-foreground"
              }`}
            >
              {enabled ? t("On") : t("Off")}
            </span>
          </div>
          <div className="text-xs text-foreground-muted">
            {t("Ask for a code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…) at every sign-in.")}
          </div>
        </div>
        {mode === "idle" && (
          <div className="flex gap-2 shrink-0">
            {enabled ? (
              <>
                <button type="button" onClick={() => reset("regenerate")} className="rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover">
                  {t("New backup codes")}
                </button>
                <button type="button" onClick={() => reset("disable")} className="rounded-xl border border-error/30 bg-error-subtle px-4 py-2 text-xs font-semibold text-error hover:bg-error/20">
                  {t("Turn off")}
                </button>
              </>
            ) : (
              <button type="button" onClick={() => reset("enable-password")} className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90">
                {t("Set up two-factor login")}
              </button>
            )}
          </div>
        )}
      </div>

      {notice && mode === "idle" ? (
        <p role="status" className="rounded-xl border border-success/40 bg-success-subtle p-3 text-xs text-success-foreground">{notice}</p>
      ) : null}

      {mode === "enable-password" && (
        <form onSubmit={startSetup} className="space-y-3 rounded-xl border border-border bg-background-subtle p-4">
          {passwordField}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
              {busy ? t("Starting...") : t("Continue")}
            </button>
            <button type="button" onClick={() => reset()} className="rounded-xl border border-border px-4 py-2 text-xs font-semibold">{t("Cancel")}</button>
          </div>
        </form>
      )}

      {mode === "setup" && (
        <form onSubmit={confirmSetup} className="space-y-4 rounded-xl border border-border bg-background-subtle p-4 text-xs">
          <ol className="list-decimal space-y-1 pl-4 text-foreground-muted">
            <li>{t("Open your authenticator app and add a new account.")}</li>
            <li>{t("Scan the QR code below, or enter the setup key manually (time-based).")}</li>
            <li>{t("Type the 6-digit code the app shows to finish.")}</li>
          </ol>
          <div className="space-y-3">
            <div className="flex flex-col items-center gap-2">
              {qrSvg ? (
                <div className="rounded-lg border border-border bg-white p-3" role="img" aria-label={t("QR code for authenticator app")}>
                  <div dangerouslySetInnerHTML={{ __html: qrSvg }} />
                </div>
              ) : (
                <p className="text-xs text-foreground-muted">{t("Generating QR code…")}</p>
              )}
              <div>
                <p className="font-semibold text-foreground">{t("Setup key")}</p>
                <p className="font-mono text-sm tracking-wider text-foreground break-all" data-testid="totp-secret">
                  {groupKey(secretFromUri(totpUri))}
                </p>
                <a href={totpUri} className="font-semibold text-accent hover:underline">
                  {t("Open in authenticator app")}
                </a>
              </div>
            </div>
          </div>
          {codesList}
          <div>
            <label htmlFor="tfa-confirm" className="block font-semibold text-foreground mb-1">{t("Code from the app")}</label>
            <input
              id="tfa-confirm"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="123456"
              className="w-40 rounded-xl border border-border bg-background px-3 py-2 font-mono text-base tracking-[0.3em]"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={busy || code.length !== 6} className="rounded-xl bg-accent px-4 py-2 font-semibold text-white disabled:opacity-50">
              {busy ? t("Verifying...") : t("Turn on two-factor login")}
            </button>
            <button type="button" onClick={() => reset()} className="rounded-xl border border-border px-4 py-2 font-semibold">{t("Cancel")}</button>
          </div>
        </form>
      )}

      {(mode === "disable" || mode === "regenerate") && (
        <form onSubmit={mode === "disable" ? disable : regenerate} className="space-y-3 rounded-xl border border-border bg-background-subtle p-4">
          <p className="text-xs text-foreground-muted">
            {mode === "disable"
              ? t("Turning this off makes your account easier to take over if your password leaks.") : t("New codes replace all your current backup codes.")}
          </p>
          {passwordField}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy}
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${mode === "disable" ? "bg-error" : "bg-accent"}`}
            >
              {busy ? t("Working...") : mode === "disable" ? t("Turn off two-factor login") : t("Create new backup codes")}
            </button>
            <button type="button" onClick={() => reset()} className="rounded-xl border border-border px-4 py-2 text-xs font-semibold">{t("Cancel")}</button>
          </div>
        </form>
      )}

      {mode === "codes" && (
        <div className="space-y-3 rounded-xl border border-border bg-background-subtle p-4">
          {codesList}
          <button type="button" onClick={() => { setBackupCodes([]); reset(); }} className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white">
            {t("I have saved them")}
          </button>
        </div>
      )}

      {error ? (
        <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs text-error">{error}</p>
      ) : null}
    </div>
  );
}
