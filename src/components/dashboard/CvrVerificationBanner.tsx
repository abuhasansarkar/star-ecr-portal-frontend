"use client";

import React, { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/hooks";
import { getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";

import { useT } from "@/i18n";
/**
 * Shown until the merchant proves they own the CVR they signed up with. A one-time code goes to the
 * email address registered for the company in the CVR register (Virk), which only the company controls.
 * Live sales and SAF-T exports stay blocked by the API until then; training mode keeps working.
 */
export default function CvrVerificationBanner() {
  const { t } = useT();
  const { user, refreshUser } = useAuth();
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [notDelivered, setNotDelivered] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [needsManual, setNeedsManual] = useState(false);

  if (!user?.cvr || user.cvrVerifiedAt) return null;
  if (user.role === "team") {
    return (
      <div role="region" aria-label={t("Company verification")} className="mx-4 mt-4 rounded-2xl border border-warning/40 bg-warning-subtle px-4 py-3 text-xs text-warning-foreground sm:mx-6 lg:mx-8">
        <strong>{t("Company ownership is not verified yet.")}</strong> {t("Live sales and SAF-T exports unlock when the account owner verifies CVR")} {user.cvr}.
      </div>
    );
  }

  const sendCode = async () => {
    setSending(true);
    setError(null);
    try {
      const res = await api.cvrOwnership.sendCode();
      setSentTo(res.data.sentTo);
      setDevCode(res.data.devCode ?? null);
      setNotDelivered(!res.data.delivered);
      setCode("");
    } catch (err: unknown) {
      if (err instanceof ApiError && err.statusCode === 409) {
        // Already verified (e.g. by an admin meanwhile): just reload the profile.
        await refreshUser();
        return;
      }
      setNeedsManual(err instanceof ApiError && err.statusCode === 422);
      setError(getErrorMessage(err, t("Could not send the verification code.")));
    } finally {
      setSending(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError(t("Enter the 6-digit code from the email."));
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      await api.cvrOwnership.verifyCode(code);
      await refreshUser();
      setOpen(false);
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("Verification failed.")));
    } finally {
      setVerifying(false);
    }
  };

  return (
    <>
      <div
        role="region"
        aria-label={t("Company verification")}
        className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/40 bg-warning-subtle px-4 py-3 text-xs text-warning-foreground sm:mx-6 lg:mx-8"
      >
        <p>
          <strong>{t("Verify that you own CVR")} {user.cvr}.</strong> {t("Live sales and SAF-T exports unlock after verification. Training mode is available meanwhile.")}
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-xl bg-accent px-4 py-2 font-semibold text-white hover:bg-accent/90"
        >
          {t("Verify company")}
        </button>
      </div>

      <ModalDrawer
        open={open}
        onClose={() => setOpen(false)}
        title={t("Verify company ownership")}
        subtitle={`${user.companyName ?? t("Your company")} · CVR ${user.cvr}`}
        variant="modal"
        size="md"
      >
        <div className="space-y-4 text-xs">
          <p className="text-foreground-muted">
            {t("We send a 6-digit code to the email address registered for your company in the Danish CVR register (Virk). Entering it proves that you control the company. The code is valid for 30 minutes.")}
          </p>

          {!sentTo ? (
            <button
              type="button"
              onClick={sendCode}
              disabled={sending}
              className="w-full rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
            >
              {sending ? t("Sending code...") : t("Send code to the CVR-registered email")}
            </button>
          ) : (
            <form onSubmit={verify} className="space-y-3">
              <p role="status" className="rounded-xl border border-border bg-background-subtle p-3 text-foreground">
                {t("Code sent to")} <strong className="font-mono">{sentTo}</strong>.
                {notDelivered ? t(" (Email is not configured on this server.)") : ""}
                {devCode ? (
                  <>
                    {" "}
                    {t("Development code:")} <strong className="font-mono">{devCode}</strong>
                  </>
                ) : null}
              </p>
              <div>
                <label htmlFor="cvr-code" className="block font-semibold text-foreground mb-1">{t("Verification code")}</label>
                <input
                  id="cvr-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono text-base tracking-[0.4em]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={verifying || code.length !== 6}
                  className="flex-1 rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
                >
                  {verifying ? t("Verifying...") : t("Verify")}
                </button>
                <button
                  type="button"
                  onClick={sendCode}
                  disabled={sending}
                  className="rounded-xl border border-border px-4 py-2.5 font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
                >
                  {sending ? t("Sending...") : t("Send a new code")}
                </button>
              </div>
            </form>
          )}

          {error ? (
            <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-error">
              {error}
            </p>
          ) : null}
          {needsManual ? (
            <p className="text-foreground-muted">
              {t("StarPay support can verify your company manually from documents (for example a recent extract from Virk). Contact support from the email address on your account.")}
            </p>
          ) : null}
        </div>
      </ModalDrawer>
    </>
  );
}
