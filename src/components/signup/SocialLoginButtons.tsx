"use client";

import React, { useState } from "react";
import { API_BASE_URL } from "@/lib/api";

interface SocialLoginButtonsProps {
  onSuccess?: () => void;
  isLoading?: boolean;
  variant?: "default" | "compact";
  actionLabel?: string;
}

export default function SocialLoginButtons({
  isLoading = false,
  variant = "default",
  actionLabel = "Continue",
}: SocialLoginButtonsProps) {
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setIsRedirecting(true);

    try {
      // After Google OAuth, redirect to the CVR onboarding page so the user is
      // forced to supply a CVR number before accessing the dashboard.
      const callbackURL =
        typeof window !== "undefined"
          ? `${window.location.origin}/onboarding/cvr`
          : "/onboarding/cvr";

      const response = await fetch(`${API_BASE_URL}/api/auth/sign-in/social`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          provider: "google",
          callbackURL,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const rawError =
          data?.message ||
          data?.error?.message ||
          (typeof data?.error === "string" ? data.error : null) ||
          `Server returned status ${response.status}`;

        if (rawError.toLowerCase().includes("provider not found")) {
          throw new Error(
            "Google sign-in is not yet active on the backend. Please restart the backend server so it reloads GOOGLE_CLIENT_ID from .env."
          );
        }
        throw new Error(rawError);
      }

      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error("No OAuth redirect URL returned from authentication server.");
      }
    } catch (err: unknown) {
      console.error("Google sign-in error:", err);
      const message = err instanceof Error ? err.message : "Failed to initialize Google sign-in. Please try again.";
      setErrorMessage(message);
      setIsRedirecting(false);
    }
  };

  const isBusy = isLoading || isRedirecting;

  if (variant === "compact") {
    return (
      <div className="space-y-2">
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isBusy}
          className="flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-card-hover transition-all shadow-xs disabled:opacity-50 disabled:cursor-not-allowed group"
        >
          {isRedirecting ? (
            <svg className="h-4 w-4 animate-spin text-accent" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          ) : (
            <svg className="h-4 w-4 shrink-0 transition-transform group-hover:scale-105" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
          )}
          <span>{isRedirecting ? "Connecting to Google..." : `${actionLabel} with Google`}</span>
        </button>

        {errorMessage && (
          <p className="text-xs text-error font-medium text-center" role="alert">
            {errorMessage}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Sleek divider */}
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase tracking-wider">
          <span className="bg-card px-3 text-foreground-subtle font-medium">Or continue with</span>
        </div>
      </div>

      {/* Google official branded action */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={isBusy}
        className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm font-semibold text-foreground hover:bg-card-hover transition-all shadow-xs hover:shadow-sm disabled:opacity-50 disabled:cursor-not-allowed group"
      >
        {isRedirecting ? (
          <svg className="h-5 w-5 animate-spin text-accent" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        ) : (
          <svg className="h-5 w-5 shrink-0 transition-transform group-hover:scale-105" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
          </svg>
        )}
        <span>{isRedirecting ? "Connecting to Google..." : `${actionLabel} with Google`}</span>
      </button>

      {errorMessage && (
        <div className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs text-error-foreground flex items-center gap-2">
          <svg className="h-4 w-4 shrink-0 text-error" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
