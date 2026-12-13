"use client";

import React, { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/hooks";
import { getErrorMessage } from "@/utils/format";
import { useT } from "@/i18n";

interface CvrOwnershipStepProps {
  /** Called once the code is accepted (or the company turns out to be verified already). */
  onVerified: () => void;
  /** When given, a "Skip for now" button is shown. The account then stays in training mode. */
  onSkip?: () => void;
}

/**
 * Proves that the merchant controls the CVR they signed up with: a one-time code goes to the email
 * address registered for the company in the CVR register (Virk). Live sales and SAF-T exports stay
 * blocked by the API until it is entered; training mode keeps working. Used as the last signup step
 * and from the company page for owners who skipped it.
 */
export default function CvrOwnershipStep({ onVerified, onSkip }: CvrOwnershipStepProps) {
  const { t } = useT();
  const { refreshUser } = useAuth();
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [notDelivered, setNotDelivered] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [needsManual, setNeedsManual] = useState(false);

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
        // Already verified (e.g. by an admin meanwhile): reload the profile and move on.
        await refreshUser();
        onVerified();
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
      onVerified();
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("Verification failed.")));
    } finally {
      setVerifying(false);
    }
  };

  return (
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

      {onSkip ? (
        <div className="border-t border-border pt-3 text-center">
          <button
            type="button"
            onClick={onSkip}
            className="font-semibold text-foreground-muted hover:text-foreground"
          >
            {t("Skip for now")}
          </button>
          <p className="mt-1 text-foreground-muted">
            {t("Until the company is verified you can use training mode only. You can verify later under Company.")}
          </p>
        </div>
      ) : null}
    </div>
  );
}
