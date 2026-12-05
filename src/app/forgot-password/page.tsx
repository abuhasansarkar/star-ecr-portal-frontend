"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, useOtp } from "@/hooks";
import OtpInput from "@/components/signup/OtpInput";
import PasswordInput from "@/components/ui/PasswordInput";
import ThemeToggle from "@/components/ThemeToggle";
import { getErrorMessage } from "@/utils/format";

import { LanguageToggle, useT } from "@/i18n";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
type ForgotPasswordStep = "email" | "otp" | "password";

export default function ForgotPasswordPage() {
  const { t } = useT();
  useDocumentTitle(t("Reset password"));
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

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setErrorMessage(t("Please enter your registered account email."));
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
      setErrorMessage(
        getErrorMessage(err, t("Failed to send reset code. Please check your email address."))
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (code: string) => {
    if (!code || code.length !== 6) {
      setErrorMessage(t("Please enter the complete 6-digit code."));
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const valid = await verifyResetCode(email.trim(), code);
      if (!valid) {
        setErrorMessage(t("Invalid or expired verification code. Please try again."));
        return;
      }
      setVerifiedOtp(code);
      setStep("password");
    } catch (err: unknown) {
      setErrorMessage(
        getErrorMessage(
          err,
          t("Invalid or expired verification code. Please check your email or request a new code.")
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResend = async () => {
    setErrorMessage(null);
    try {
      await sendOtp(email.trim(), "forget-password");
      startResendTimer();
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, t("Failed to resend verification code.")));
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!password || password.length < 8) {
      setErrorMessage(t("Password must be at least 8 characters long."));
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(t("Passwords do not match. Please re-enter."));
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await resetPasswordWithOtp(email.trim(), verifiedOtp, password);
      setSuccessMessage(t("Password updated! Redirecting to sign in..."));
      setTimeout(() => {
        router.push("/login");
      }, 1500);
    } catch (err: unknown) {
      setErrorMessage(
        getErrorMessage(err, t("Failed to update password. Your verification code may have expired."))
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLoading = isSubmitting || otpLoading;
  const stepNumber = step === "email" ? 1 : step === "otp" ? 2 : 3;

  return (
    <div className="min-h-screen flex flex-col justify-between bg-background px-4 py-6 sm:px-6 relative overflow-hidden">
      <div className="pointer-events-none absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] rounded-full bg-accent/8 blur-3xl" />

      <div className="relative z-10 mx-auto w-full max-w-lg flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2.5 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white font-bold text-xs shadow-xs">
            ★
          </div>
          <span className="text-base font-extrabold tracking-tight text-foreground">StarPay</span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </div>

      <div className="relative z-10 mx-auto w-full max-w-lg my-auto py-6">
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-xl space-y-6">
          <div className="flex items-center justify-between text-[11px] font-medium text-foreground-subtle border-b border-border pb-3">
            <span>{t("Password Recovery")}</span>
            <span className="font-mono">{t("Step")} {stepNumber} {t("of 3")}</span>
          </div>

          {errorMessage && (
            <div
              className="rounded-xl border border-error/30 bg-error-subtle p-3.5 text-xs sm:text-sm text-error-foreground font-medium"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div
              className="rounded-xl border border-success/30 bg-success-subtle p-3.5 text-xs sm:text-sm text-success-foreground font-medium"
              role="alert"
            >
              {successMessage}
            </div>
          )}

          {step === "email" && (
            <form onSubmit={handleRequestOtp} className="space-y-5">
              <div className="text-center space-y-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-subtle text-accent text-xl">
                  🔑
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                  {t("Reset your password")}
                </h1>
                <p className="text-xs sm:text-sm text-foreground-muted max-w-sm mx-auto">
                  {t("Enter your registered merchant email to receive a 6-digit verification code.")}
                </p>
              </div>

              <div>
                <label htmlFor="email" className="block text-xs font-bold text-foreground mb-1.5">
                  {t("Work Email")} <span className="text-error">*</span>
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("merchant@company.dk")}
                  required
                  autoComplete="email"
                  disabled={isLoading}
                  className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={isLoading || !email.trim()}
                className="flex h-12 w-full items-center justify-center rounded-xl bg-accent px-6 text-sm font-bold text-white shadow-sm hover:bg-accent/90 transition-all disabled:opacity-50"
              >
                {isLoading ? t("Sending code...") : t("Send Verification Code →")}
              </button>

              <div className="text-center">
                <Link href="/login" className="text-xs font-semibold text-foreground-muted hover:text-foreground">
                  {t("← Back to sign in")}
                </Link>
              </div>
            </form>
          )}

          {step === "otp" && (
            <div className="space-y-5">
              <div className="text-center space-y-2">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-subtle text-accent text-xl">
                  ✉️
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                  {t("Verify your email address")}
                </h1>
                <p className="text-xs sm:text-sm text-foreground-muted">
                  {t("Enter the 6-digit code sent to your email address.")}
                </p>
              </div>

              <OtpInput
                email={email}
                onVerify={handleVerifyOtp}
                onResend={handleResend}
                onEditEmail={() => {
                  setErrorMessage(null);
                  setStep("email");
                }}
                canResend={canResend}
                resendCountdown={resendCountdown}
                isLoading={isLoading}
              />
            </div>
          )}

          {step === "password" && (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                  {t("Set new password")}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-foreground-muted">
                  {t("Create a new password for")}{" "}
                  <span className="font-mono font-semibold text-foreground">{email}</span>.
                </p>
              </div>

              <PasswordInput
                id="newPassword"
                label={t("New Password")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("Enter new password")}
                showStrength
                disabled={isLoading}
                autoComplete="new-password"
                required
              />

              <PasswordInput
                id="confirmNewPassword"
                label={t("Confirm Password")}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t("Re-enter password")}
                disabled={isLoading}
                autoComplete="new-password"
                required
              />

              <button
                type="submit"
                disabled={isLoading || !password || !confirmPassword}
                className="flex h-12 w-full items-center justify-center rounded-xl bg-accent px-6 text-sm font-bold text-white shadow-sm hover:bg-accent/90 transition-all disabled:opacity-50"
              >
                {isLoading ? t("Updating password...") : t("Reset Password & Sign In →")}
              </button>

              <div className="text-center pt-1">
                <Link href="/login" className="text-xs font-semibold text-foreground-muted hover:text-foreground">
                  {t("← Back to Sign In")}
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="h-4" />
    </div>
  );
}
