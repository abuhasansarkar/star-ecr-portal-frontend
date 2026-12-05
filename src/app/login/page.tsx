"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth, useOtp } from "@/hooks";
import AuthShowcaseRail from "@/components/signup/AuthShowcaseRail";
import SocialLoginButtons from "@/components/signup/SocialLoginButtons";
import OtpInput from "@/components/signup/OtpInput";
import PasswordInput from "@/components/ui/PasswordInput";
import ThemeToggle from "@/components/ThemeToggle";
import { getErrorMessage } from "@/utils/format";

export default function LoginPage() {
  const router = useRouter();
  const { signIn, user, isLoading: authLoading, error: authError } = useAuth();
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
  const [needsEmailVerification, setNeedsEmailVerification] = useState(false);
  const [showOtpStep, setShowOtpStep] = useState(false);

  // Already signed in (e.g. returning via a bookmark): skip the form.
  useEffect(() => {
    if (!authLoading && user) router.replace("/dashboard");
  }, [authLoading, user, router]);

  const sessionNotice = !errorMessage && authError?.includes("expired") ? authError : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setErrorMessage("Please enter both email and password.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setNeedsEmailVerification(false);

    try {
      await signIn(email.trim(), password);
      router.push("/dashboard");
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Invalid email or password. Please check your credentials.");
      setErrorMessage(msg);
      if (msg.toLowerCase().includes("verif")) {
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
      setErrorMessage(getErrorMessage(err, "Failed to send verification OTP."));
    }
  };

  const handleVerifyEmailOtp = async (otp: string) => {
    clearOtpError();
    setErrorMessage(null);
    try {
      await verifyOtp(email.trim(), otp);
      await signIn(email.trim(), password);
      router.push("/dashboard");
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, "OTP verification failed. Please check the code and try again."));
    }
  };

  const busy = isLoading || otpLoading;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      <AuthShowcaseRail mode="login" />

      <div className="flex-1 flex flex-col justify-between px-4 py-6 sm:px-8 lg:px-12 overflow-y-auto">
        <div className="mx-auto w-full max-w-md flex items-center justify-between pb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-foreground-muted hover:text-foreground transition-colors"
          >
            <span className="lg:hidden flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-white font-bold text-xs">
              ★
            </span>
            <span>← Back to StarPay</span>
          </Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto w-full max-w-md my-auto">
          <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm space-y-6">
            {showOtpStep ? (
              <div className="space-y-5">
                <div className="text-center space-y-2">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-subtle text-accent text-xl">
                    ✉️
                  </div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">
                    Verify your email address
                  </h1>
                  <p className="text-xs sm:text-sm text-foreground-muted">
                    Enter the 6-digit verification code sent to your email.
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
                    ← Back to sign in
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                    Sign in to StarPay
                  </h1>
                  <p className="text-xs sm:text-sm text-foreground-muted">
                    Enter your merchant credentials or continue with Google.
                  </p>
                </div>

                {sessionNotice && (
                  <div role="status" className="rounded-xl border border-warning/40 bg-warning-subtle p-3 text-xs font-medium text-warning-foreground">
                    {sessionNotice}
                  </div>
                )}

                <SocialLoginButtons isLoading={busy} actionLabel="Continue" />

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-[10px] uppercase tracking-widest">
                    <span className="bg-card px-3 text-foreground-subtle font-bold">
                      Or continue with email
                    </span>
                  </div>
                </div>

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
                        Send Verification OTP →
                      </button>
                    )}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="email" className="block text-xs font-bold text-foreground mb-1.5">
                      Work Email
                    </label>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="merchant@company.dk"
                      required
                      autoComplete="email"
                      disabled={busy}
                      className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 transition-all text-sm"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="password" className="text-xs font-bold text-foreground">
                        Password
                      </label>
                      <Link href="/forgot-password" className="text-xs font-semibold text-accent hover:underline">
                        Forgot password?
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
                    {isLoading ? "Signing in..." : "Sign In →"}
                  </button>
                </form>

                <div className="pt-4 text-center border-t border-border text-xs sm:text-sm text-foreground-muted">
                  Don&apos;t have a merchant account?{" "}
                  <Link href="/signup" className="text-accent font-bold hover:underline">
                    Create an account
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
