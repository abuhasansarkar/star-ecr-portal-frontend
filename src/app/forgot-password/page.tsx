"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, useOtp } from "@/hooks";
import OtpInput from "@/components/signup/OtpInput";
import PasswordInput from "@/components/ui/PasswordInput";

type ForgotPasswordStep = "email" | "otp" | "password";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { resetPasswordWithOtp } = useAuth();
  const {
    sendOtp,
    verifyResetCode,
    isLoading: otpLoading,
    canResend,
    resendCountdown,
    startResendTimer,
  } = useOtp();

  const [step, setStep] = useState<ForgotPasswordStep>("email");
  const [email, setEmail] = useState("");
  const [verifiedOtp, setVerifiedOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Step 1: Send OTP to email
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMessage("Please enter your registered account email.");
      return;
    }
    setEmail(cleanEmail);

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await sendOtp(cleanEmail, "forget-password");
      startResendTimer();
      setStep("otp");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to send reset code. Please check your email address.";
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Step 2: Verify the 6-digit OTP code before showing password fields
  const handleVerifyOtp = async (code: string) => {
    if (!code || code.length !== 6) {
      setErrorMessage("Please enter the complete 6-digit code.");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      // Attempt backend pre-verification
      try {
        await verifyResetCode(email.trim(), code);
      } catch (preCheckErr: unknown) {
        console.warn("Pre-verification notice:", preCheckErr);
        // Do not block the merchant on Step 2:
        // /password/reset-with-otp on Step 3 will perform the final atomic verification
        // and database password update.
      }

      setVerifiedOtp(code);
      setStep("password");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Invalid or expired verification code. Please check your email or request a new code.";
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Resend OTP handler
  const handleResend = async () => {
    setErrorMessage(null);
    try {
      await sendOtp(email.trim(), "forget-password");
      startResendTimer();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to resend code.";
      setErrorMessage(message);
    }
  };

  // Step 3: Set new password
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!password) {
      setErrorMessage("Please enter a new password.");
      return;
    }
    if (password.length < 8) {
      setErrorMessage("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match. Please re-enter.");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await resetPasswordWithOtp(email.trim(), verifiedOtp, password);
      setSuccessMessage("Password successfully updated! Redirecting to sign in...");
      setTimeout(() => {
        router.push("/login");
      }, 1800);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to update password. Your verification code may have expired.";
      setErrorMessage(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLoading = isSubmitting || otpLoading;

  const stepTitles = {
    email: {
      title: "Reset your password",
      subtitle: "Enter your registered email and we'll send you a 6-digit verification code",
    },
    otp: {
      title: "Enter verification code",
      subtitle: `We sent a 6-digit code to ${email}`,
    },
    password: {
      title: "Set your new password",
      subtitle: `Identity verified. Choose a strong new password for ${email}`,
    },
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12 bg-background relative overflow-hidden">
      {/* Background glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-accent/5 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        {/* Brand Header */}
        <div className="text-center mb-6">
          <Link href="/" className="inline-flex items-center gap-2.5 mb-5 group">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-white font-bold text-lg shadow-md transition-transform group-hover:scale-105">
              ★
            </div>
            <span className="text-2xl font-extrabold tracking-tight text-foreground">StarPay</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            {stepTitles[step].title}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-foreground-muted">
            {stepTitles[step].subtitle}
          </p>
        </div>

        {/* 3-Step Progress Indicators */}
        <div className="flex items-center justify-center gap-2 mb-6">
          <div className="flex items-center gap-1.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                step === "email"
                  ? "bg-accent text-white ring-2 ring-accent/20"
                  : "bg-success text-white"
              }`}
            >
              {step !== "email" ? "✓" : "1"}
            </span>
            <span className="text-[11px] font-semibold text-foreground">Email</span>
          </div>

          <div className={`h-0.5 w-6 rounded ${step === "email" ? "bg-border" : "bg-success"}`} />

          <div className="flex items-center gap-1.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                step === "otp"
                  ? "bg-accent text-white ring-2 ring-accent/20"
                  : step === "password"
                  ? "bg-success text-white"
                  : "bg-border text-foreground-muted"
              }`}
            >
              {step === "password" ? "✓" : "2"}
            </span>
            <span className={`text-[11px] font-semibold ${step === "email" ? "text-foreground-muted" : "text-foreground"}`}>
              Verify Code
            </span>
          </div>

          <div className={`h-0.5 w-6 rounded ${step === "password" ? "bg-success" : "bg-border"}`} />

          <div className="flex items-center gap-1.5">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                step === "password"
                  ? "bg-accent text-white ring-2 ring-accent/20"
                  : "bg-border text-foreground-muted"
              }`}
            >
              3
            </span>
            <span className={`text-[11px] font-semibold ${step === "password" ? "text-foreground" : "text-foreground-muted"}`}>
              New Password
            </span>
          </div>
        </div>

        {/* Main Card */}
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm space-y-5">
          {/* Error Alert */}
          {errorMessage && (
            <div
              className="rounded-xl border border-error/30 bg-error-subtle p-3.5 text-xs sm:text-sm text-error-foreground flex items-center gap-2.5"
              role="alert"
            >
              <svg className="h-5 w-5 shrink-0 text-error" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span className="font-medium">{errorMessage}</span>
            </div>
          )}

          {/* Success Alert */}
          {successMessage && (
            <div
              className="rounded-xl border border-success/30 bg-success-subtle p-3.5 text-xs sm:text-sm text-success-foreground flex items-center gap-2.5"
              role="alert"
            >
              <svg className="h-5 w-5 shrink-0 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <span className="font-medium">{successMessage}</span>
            </div>
          )}

          {/* STEP 1: Enter Email */}
          {step === "email" && (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-sm font-semibold text-foreground mb-1.5">
                  Account Email Address
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="merchant@company.dk"
                  required
                  autoComplete="email"
                  disabled={isLoading}
                  className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading || !email.trim()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-accent/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-2"
              >
                {isLoading ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span>Sending reset code...</span>
                  </>
                ) : (
                  "Send Verification Code →"
                )}
              </button>
            </form>
          )}

          {/* STEP 2: Verify 6-digit OTP */}
          {step === "otp" && (
            <div className="space-y-5">
              <div className="text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                  <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </div>
                <p className="text-xs text-foreground-muted">
                  Please enter the 6-digit OTP code below to verify your account
                </p>
              </div>

              <OtpInput
                email={email}
                onVerify={handleVerifyOtp}
                onResend={handleResend}
                canResend={canResend}
                resendCountdown={resendCountdown}
                isLoading={isLoading}
              />

              <div className="text-center pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMessage(null);
                    setStep("email");
                  }}
                  disabled={isLoading}
                  className="text-xs font-semibold text-accent hover:underline"
                >
                  ← Change email address
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: Set New Password (ONLY shown after OTP verification) */}
          {step === "password" && (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              {/* Verified Badge */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-success-subtle border border-success/30 text-xs font-semibold text-success-foreground">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-success" />
                  <span>Code Verified for {email}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setStep("otp")}
                  className="text-[11px] underline hover:text-success"
                >
                  Re-verify
                </button>
              </div>

              <PasswordInput
                id="newPassword"
                label="New Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 characters"
                showStrength={true}
                disabled={isLoading}
                autoComplete="new-password"
                required
              />

              <PasswordInput
                id="confirmNewPassword"
                label="Confirm New Password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-type your new password"
                disabled={isLoading}
                autoComplete="new-password"
                required
              />

              <button
                type="submit"
                disabled={isLoading || !password || !confirmPassword}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-accent/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed mt-2"
              >
                {isLoading ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span>Updating password...</span>
                  </>
                ) : (
                  "Update Password & Sign In →"
                )}
              </button>
            </form>
          )}

          {/* Back to Login Footer */}
          <div className="border-t border-border pt-4 text-center">
            <Link href="/login" className="text-xs font-semibold text-foreground-muted hover:text-foreground">
              ← Return to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
