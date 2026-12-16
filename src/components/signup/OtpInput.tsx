"use client";

import React, { useState, useEffect, useRef } from "react";

import { useT } from "@/i18n";
interface OtpInputProps {
  onVerify: (otp: string) => void;
  onResend?: () => void;
  onEditEmail?: () => void;
  canResend?: boolean;
  resendCountdown?: number;
  isLoading?: boolean;
  error?: string | null;
  email?: string;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  if (local.length <= 2) return `${local[0] || "*"}•••@${domain}`;
  return `${local[0]}${"•".repeat(Math.min(8, local.length - 1))}@${domain}`;
}

export default function OtpInput({
  onVerify,
  onResend,
  onEditEmail,
  canResend = false,
  resendCountdown = 0,
  isLoading = false,
  error = null,
  email,
}: OtpInputProps) {
  const { t } = useT();
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const lastSubmittedRef = useRef<string>("");

  useEffect(() => {
    inputRefs.current[focusedIndex]?.focus();
  }, [focusedIndex]);

  // A wrong code: put the cursor back in the first box so the next try can be typed at once.
  useEffect(() => {
    if (!error) return;
    inputRefs.current[0]?.focus();
    inputRefs.current[0]?.select();
  }, [error]);

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value) || value.length > 1) return;
    const newDigits = [...digits];
    newDigits[index] = value;
    setDigits(newDigits);
    lastSubmittedRef.current = "";

    if (value && index < 5) {
      setFocusedIndex(index + 1);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      setFocusedIndex(index - 1);
    } else if (e.key === "ArrowLeft" && index > 0) {
      setFocusedIndex(index - 1);
    } else if (e.key === "ArrowRight" && index < 5) {
      setFocusedIndex(index + 1);
    }
  };

  const applyPastedDigits = (raw: string) => {
    const clean = raw.replace(/\D/g, "").slice(0, 6);
    if (!clean) return;
    const padded = Array.from({ length: 6 }, (_, idx) => clean[idx] || "");
    setDigits(padded);
    lastSubmittedRef.current = "";
    setFocusedIndex(Math.min(5, clean.length));
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    applyPastedDigits(e.clipboardData.getData("text"));
  };

  const handlePasteButton = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      applyPastedDigits(clip);
      setPasteNotice(null);
    } catch {
      setPasteNotice(t("Press Ctrl+V / Cmd+V inside the first box to paste."));
    }
  };

  const filledCount = digits.filter((d) => d.length === 1).length;
  const remaining = 6 - filledCount;
  const isComplete = filledCount === 6;
  const currentOtp = digits.join("");

  useEffect(() => {
    if (isComplete && !isLoading && currentOtp !== lastSubmittedRef.current) {
      lastSubmittedRef.current = currentOtp;
      onVerify(currentOtp);
    }
  }, [isComplete, isLoading, currentOtp, onVerify]);

  const handleManualSubmit = () => {
    if (isComplete && !isLoading) {
      lastSubmittedRef.current = currentOtp;
      onVerify(currentOtp);
    }
  };

  const formattedCountdown = `00:${String(Math.max(0, resendCountdown)).padStart(2, "0")}`;

  return (
    <div className="space-y-5">
      {email && (
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background-subtle px-3.5 py-1.5 text-xs font-mono text-foreground">
            <span className="text-foreground-subtle">@</span>
            <span title={email}>{maskEmail(email)}</span>
            {onEditEmail && (
              <button
                type="button"
                onClick={onEditEmail}
                title={t("Change email address")}
                className="text-foreground-muted hover:text-accent transition-colors"
              >
                ✎
              </button>
            )}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-foreground-muted">{t("Verification code (6 digits)")}</span>
          <button
            type="button"
            onClick={handlePasteButton}
            className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
          >
            <span>{t("Paste code")}</span>
          </button>
        </div>

        <div className="grid grid-cols-6 gap-2 sm:gap-2.5" role="group" aria-label={t("OTP code input")}>
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              type="text"
              inputMode="numeric"
              value={digit}
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={handlePaste}
              onFocus={() => setFocusedIndex(index)}
              disabled={isLoading}
              maxLength={1}
              autoComplete="one-time-code"
              className={`h-13 sm:h-14 w-full text-center text-xl sm:text-2xl font-mono font-bold rounded-xl border bg-background text-foreground transition-all focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent ${
                digit ? "border-accent text-foreground" : "border-border text-foreground-subtle"
              } ${isLoading ? "opacity-50 cursor-not-allowed" : ""}`}
              aria-label={t("Digit {n}", { n: index + 1 })}
            />
          ))}
        </div>

        <div className="flex items-center justify-between text-[11px] text-foreground-subtle">
          <span>{t("Auto-submits when complete")}</span>
          <span className="font-semibold text-accent">
            {isComplete ? t("Ready to verify") : remaining === 1 ? t("1 digit remaining") : t("{remaining} digits remaining", { remaining })}
          </span>
        </div>

        {pasteNotice && <p className="text-[11px] text-foreground-muted text-center">{pasteNotice}</p>}
      </div>

      {error && (
        <div
          className="rounded-xl border border-error/30 bg-error-subtle px-3.5 py-2.5 text-center text-xs text-error-foreground font-medium"
          role="alert"
        >
          {error}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background-subtle px-4 py-3 text-xs">
        <div>
          <div className="font-semibold text-foreground">{t("Didn't receive the email?")}</div>
          <div className="text-[11px] text-foreground-subtle">{t("Check your spam folder")}</div>
        </div>
        <button
          type="button"
          onClick={onResend}
          disabled={!canResend || isLoading}
          className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-mono font-semibold text-foreground hover:bg-card-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
        >
          {canResend ? t("Resend code") : t("Resend in {formattedCountdown}", { formattedCountdown })}
        </button>
      </div>

      <button
        type="button"
        onClick={handleManualSubmit}
        disabled={!isComplete || isLoading}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-6 text-sm font-bold text-white shadow-sm hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
      >
        {isLoading ? t("Verifying code...") : t("Verify & Continue →")}
      </button>

      <p className="text-center text-[11px] text-foreground-subtle">
        {t("Verification codes expire after 15 minutes.")}
      </p>
    </div>
  );
}
