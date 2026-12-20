"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth, useOtp } from "@/hooks";
import AuthShowcaseRail from "@/components/signup/AuthShowcaseRail";
import SocialLoginButtons from "@/components/signup/SocialLoginButtons";
import OtpInput from "@/components/signup/OtpInput";
import PasswordInput from "@/components/ui/PasswordInput";
import ThemeToggle from "@/components/ThemeToggle";
import { getErrorMessage, getErrorStatus } from "@/utils/format";
import { oauthErrorMessage } from "@/utils/googleSignIn";
import { startPage } from "@/utils/startPage";

import { LanguageToggle, useT } from "@/i18n";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
/** A failed Google sign-in comes back as /login?error=<code> (Better Auth errorCallbackURL). */
function OAuthErrorNotice() {
  const { t } = useT();
  const code = useSearchParams().get("error");
  if (!code) return null;
  return (
    <div role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3.5 text-xs sm:text-sm font-medium text-error-foreground">
      {oauthErrorMessage(code, t)}
    </div>
  );
}

/** Google sign-in on an account with two-factor login comes back as /login?twoFactor=1 for the code step. */
function TwoFactorReturn({ onReturn }: { onReturn: () => void }) {
  const pending = useSearchParams().get("twoFactor") === "1";
  useEffect(() => {
    if (pending) onReturn();
  }, [pending, onReturn]);
  return null;
}

export default function LoginPage() {
  const { t } = useT();
  useDocumentTitle(t("Sign in"));
  const router = useRouter();
  const { signIn, completeTwoFactor, user, isLoading: authLoading, error: authError, sessionExpired } = useAuth();
  const {
    sendOtp,
    verifyOtp,
    isLoading: otpLoading,
    error: otpError,
    canResend,
    resendCountdown,
    startResendTimer,
    clearError: clearOtpError,
  } = useOtp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Hides the ?error= notice from a failed Google sign-in once the user tries again.
  const [oauthDismissed, setOauthDismissed] = useState(false);
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [showOtpStep, setShowOtpStep] = useState(false);
  // Second sign-in step for accounts with an authenticator app.
  const [twoFactorStep, setTwoFactorStep] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [useBackupCode, setUseBackupCode] = useState(false);
  const [trustDevice, setTrustDevice] = useState(false);

  // Already signed in (e.g. returning via a bookmark): skip the form.
  useEffect(() => {
    if (!authLoading && user) router.replace(startPage(user));
  }, [authLoading, user, router]);

  const sessionNotice = !errorMessage && sessionExpired ? authError : null;

  const openTwoFactorStep = useCallback(() => {
    setTwoFactorStep(true);
    // A reload should show the normal form again.
    window.history.replaceState(null, "", "/login");
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMessage(t("Please enter both email and password."));
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setOauthDismissed(true);
    setNeedsEmailVerification(false);

    try {
      const { twoFactorRequired, user: signedIn } = await signIn(email.trim(), password);
      if (twoFactorRequired) {
        setTwoFactorStep(true);
        setTwoFactorCode("");
        return;
      }
      router.push(startPage(signedIn));
    } catch (err: unknown) {
      const msg = getErrorMessage(err, t("Invalid email or password. Please check your credentials."));
      setErrorMessage(msg);
      // Better Auth answers 403 while the email address is not confirmed.
      if (getErrorStatus(err) === 403 || msg.toLowerCase().includes("verif")) {
        setNeedsEmailVerification(true);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartVerification = async () => {
    if (!email.trim()) return;
    clearOtpError();
    setErrorMessage(null);
    try {
      await sendOtp(email.trim(), "email-verification");
      startResendTimer();
      setShowOtpStep(true);
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, t("Failed to send verification OTP.")));
    }
  };

  const handleVerifyEmailOtp = async (otp: string) => {
    clearOtpError();
    setErrorMessage(null);
    try {
      await verifyOtp(email.trim(), otp);
      const { twoFactorRequired, user: signedIn } = await signIn(email.trim(), password);
      if (twoFactorRequired) {
        setShowOtpStep(false);
        setTwoFactorStep(true);
        return;
      }
      router.push(startPage(signedIn));
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, t("OTP verification failed. Please check the code and try again.")));
    }
  };

  const handleTwoFactorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = twoFactorCode.trim();
    if (!useBackupCode && !/^\d{6}$/.test(code.replace(/\s/g, ""))) {
      setErrorMessage(t("Enter the 6-digit code from your authenticator app."));
      return;
    }
    if (useBackupCode && code.length < 6) {
      setErrorMessage(t("Enter one of your backup codes."));
      return;
    }
    setIsLoading(true);
    setErrorMessage(null);
    try {
      router.push(startPage(await completeTwoFactor(code, { backupCode: useBackupCode, trustDevice })));
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, t("That code is not valid. Please try again.")));
    } finally {
      setIsLoading(false);
    }
  };

  const busy = isLoading || otpLoading;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      <AuthShowcaseRail mode="login" />
      <Suspense fallback={null}>
        <TwoFactorReturn onReturn={openTwoFactorStep} />
      </Suspense>

      <div className="flex-1 flex flex-col justify-between px-4 py-6 sm:px-8 lg:px-12 overflow-y-auto">
        <div className="mx-auto w-full max-w-md flex items-center justify-between pb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-foreground-muted hover:text-foreground transition-colors"
          >
            <span className="lg:hidden flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-white font-bold text-xs">
              ★
            </span>
            <span>{t("← Back to StarPay")}</span>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>

        <div className="mx-auto w-full max-w-md my-auto">
          <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm space-y-6">
            {twoFactorStep ? (
              <form onSubmit={handleTwoFactorSubmit} className="space-y-4" aria-labelledby="tfa-title">
                <div className="space-y-1.5">
                  <h1 id="tfa-title" className="text-2xl font-extrabold tracking-tight text-foreground">
                    {t("Two-factor verification")}
                  </h1>
                  <p className="text-xs sm:text-sm text-foreground-muted">
                    {useBackupCode
                      ? t("Enter one of the backup codes you saved when you set up two-factor login. Each code works once.") : t("Open your authenticator app and enter the 6-digit code for StarPay.")}
                  </p>
                </div>
                {errorMessage && (
                  <div role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs font-medium text-error-foreground">
                    {errorMessage}
                  </div>
                )}
                <div>
                  <label htmlFor="tfa-code" className="block text-xs font-bold text-foreground mb-1.5">
                    {useBackupCode ? t("Backup code") : t("Authentication code")}
                  </label>
                  <input
                    id="tfa-code"
                    value={twoFactorCode}
                    onChange={(e) => setTwoFactorCode(useBackupCode ? e.target.value : e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
                    inputMode={useBackupCode ? "text" : "numeric"}
                    autoComplete="one-time-code"
                    autoFocus
                    placeholder={useBackupCode ? "xxxxx-xxxxx" : "123456"}
                    disabled={busy}
                    className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-foreground font-mono text-lg tracking-[0.3em] focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <input type="checkbox" checked={trustDevice} onChange={(e) => setTrustDevice(e.target.checked)} className="accent-accent" />
                  {t("Trust this browser for 30 days")}
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex h-12 w-full items-center justify-center rounded-xl bg-accent px-6 text-sm font-bold text-white shadow-sm hover:bg-accent/90 disabled:opacity-50"
                >
                  {isLoading ? t("Verifying...") : t("Verify and sign in →")}
                </button>
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setUseBackupCode((v) => !v);
                      setTwoFactorCode("");
                      setErrorMessage(null);
                    }}
                    className="font-semibold text-accent hover:underline"
                  >
                    {useBackupCode ? t("Use authenticator app instead") : t("Use a backup code")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTwoFactorStep(false);
                      setTwoFactorCode("");
                      setErrorMessage(null);
                    }}
                    className="font-semibold text-foreground-muted hover:text-foreground"
                  >
                    {t("← Back")}
                  </button>
                </div>
              </form>
            ) : showOtpStep ? (
              <div className="space-y-5">
                <div className="text-center space-y-2">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-subtle text-accent text-xl">
                    ✉️
                  </div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">
                    {t("Verify your email address")}
                  </h1>
                  <p className="text-xs sm:text-sm text-foreground-muted">
                    {t("Enter the 6-digit verification code sent to your email.")}
                  </p>
                </div>

                {errorMessage && (
                  <div className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs text-error-foreground font-medium">
                    {errorMessage}
                  </div>
                )}

                <OtpInput
                  email={email}
                  onVerify={handleVerifyEmailOtp}
                  onResend={handleStartVerification}
                  onEditEmail={() => setShowOtpStep(false)}
                  canResend={canResend}
                  resendCountdown={resendCountdown}
                  isLoading={busy}
                  error={otpError}
                />

                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setShowOtpStep(false)}
                    className="text-xs font-semibold text-foreground-muted hover:text-foreground"
                  >
                    {t("← Back to sign in")}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                    {t("Sign in to StarPay")}
                  </h1>
                  <p className="text-xs sm:text-sm text-foreground-muted">
                    {t("Enter your merchant credentials or continue with Google.")}
                  </p>
                </div>

                {sessionNotice && (
                  <div role="status" className="rounded-xl border border-warning/40 bg-warning-subtle p-3 text-xs font-medium text-warning-foreground">
                    {sessionNotice}
                  </div>
                )}

                <SocialLoginButtons isLoading={busy} actionLabel={t("Continue")} />

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-[10px] uppercase tracking-widest">
                    <span className="bg-card px-3 text-foreground-subtle font-bold">
                      {t("Or continue with email")}
                    </span>
                  </div>
                </div>

                {!errorMessage && !oauthDismissed && (
                  <Suspense fallback={null}>
                    <OAuthErrorNotice />
                  </Suspense>
                )}

                {errorMessage && (
                  <div
                    className="rounded-xl border border-error/30 bg-error-subtle p-3.5 text-xs sm:text-sm text-error-foreground space-y-2.5"
                    role="alert"
                  >
                    <div className="flex items-start gap-2.5">
                      <svg className="h-5 w-5 shrink-0 text-error" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <span className="font-medium">{errorMessage}</span>
                    </div>

                    {needsEmailVerification && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleStartVerification}
                        className="rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-white hover:bg-accent/90 transition-colors"
                      >
                        {t("Send Verification OTP →")}
                      </button>
                    )}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="email" className="block text-xs font-bold text-foreground mb-1.5">
                      {t("Work Email")}
                    </label>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t("merchant@company.dk")}
                      required
                      autoComplete="email"
                      disabled={busy}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 transition-all text-sm"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="password" className="text-xs font-bold text-foreground">
                        {t("Password")}
                      </label>
                      <Link href="/forgot-password" className="text-xs font-semibold text-accent hover:underline">
                        {t("Forgot password?")}
                      </Link>
                    </div>
                    <PasswordInput
                      id="password"
                      label=""
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      required
                      autoComplete="current-password"
                      disabled={busy}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-6 text-sm font-bold text-white shadow-sm hover:bg-accent/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoading ? t("Signing in...") : t("Sign In →")}
                  </button>
                </form>

                <div className="pt-4 text-center border-t border-border text-xs sm:text-sm text-foreground-muted">
                  {t("Don't have a merchant account?")}{" "}
                  <Link href="/signup" className="text-accent font-bold hover:underline">
                    {t("Create an account")}
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="h-4" />
      </div>
    </div>
  );
}
