"use client";

import React, { useState, useEffect, useRef } from "react";

interface OtpInputProps {
  onVerify: (otp: string) => void;
  onResend?: () => void;
  canResend?: boolean;
  resendCountdown?: number;
  isLoading?: boolean;
  error?: string | null;
  email?: string;
}

export default function OtpInput({
  onVerify,
  onResend,
  canResend = false,
  resendCountdown = 0,
  isLoading = false,
  error = null,
  email,
}: OtpInputProps) {
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const lastSubmittedRef = useRef<string>("");

  useEffect(() => {
    if (inputRefs.current[focusedIndex]) {
      inputRefs.current[focusedIndex]?.focus();
    }
  }, [focusedIndex]);

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value) || value.length > 1) return;
    const newDigits = [...digits];
    newDigits[index] = value;
    setDigits(newDigits);
    lastSubmittedRef.current = ""; // Reset on edit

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

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (pasted.length === 6) {
      const newDigits = pasted.split("");
      setDigits(newDigits);
      lastSubmittedRef.current = "";
      setFocusedIndex(5);
    }
  };

  const isComplete = digits.every((d) => d.length === 1);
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

  const handleClear = () => {
    setDigits(["", "", "", "", "", ""]);
    lastSubmittedRef.current = "";
    setFocusedIndex(0);
  };

  return (
    <div className="space-y-4">
      <div className="text-center">
        <p className="text-sm text-foreground-muted mb-1">
          Enter the 6-digit code sent to
        </p>
        {email && <p className="font-mono text-foreground font-semibold">{email}</p>}
      </div>

      <div className="flex items-center justify-center gap-2" role="group" aria-label="OTP code input">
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
            className={`w-11 sm:w-12 h-12 text-center text-2xl font-bold rounded-xl border-2 bg-background text-foreground transition-all focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent ${
              digit ? "border-accent text-accent" : "border-border"
            } ${isLoading ? "opacity-50 cursor-not-allowed" : ""}`}
            aria-label={`Digit ${index + 1}`}
          />
        ))}
      </div>

      {error && (
        <p className="text-center text-sm text-error font-medium" role="alert">
          {error}
        </p>
      )}

      {/* Manual verification button */}
      {isComplete && (
        <div className="pt-1">
          <button
            type="button"
            onClick={handleManualSubmit}
            disabled={isLoading}
            className="w-full rounded-xl bg-accent py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-accent/90 disabled:opacity-50 transition-colors"
          >
            {isLoading ? "Verifying..." : "Verify Code →"}
          </button>
        </div>
      )}

      <div className="flex items-center justify-center gap-4 text-sm text-foreground-muted">
        <button
          type="button"
          onClick={onResend}
          disabled={!canResend || isLoading}
          className="text-primary font-medium hover:underline disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
        >
          {canResend ? "Resend code" : `Resend in ${resendCountdown}s`}
        </button>
        <span className="text-foreground-muted/50">|</span>
        <button
          type="button"
          onClick={handleClear}
          disabled={isLoading}
          className="text-foreground-muted hover:text-foreground transition-colors"
        >
          Clear
        </button>
      </div>

      <div className="text-center text-xs text-foreground-muted">
        <p>Code expires in 15 minutes. Check server console if email is delayed.</p>
      </div>
    </div>
  );
}
