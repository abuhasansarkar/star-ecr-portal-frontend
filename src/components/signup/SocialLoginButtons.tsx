"use client";

import React, { useState } from "react";
import { api, ApiError, getApiBaseUrl } from "@/lib/api";
import { googleHostMismatch, isLoopbackHost, samePageOnHost } from "@/utils/googleSignIn";
import { getErrorMessage } from "@/utils/format";

import { useT } from "@/i18n";
interface SocialLoginButtonsProps {
  isLoading?: boolean;
  actionLabel?: string;
}

export default function SocialLoginButtons({
  isLoading = false,
  actionLabel = "Continue",
}: SocialLoginButtonsProps) {
  const { t } = useT();
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  // Portal opened under another host name than the server's Google return address (local setups).
  const [hostProblem, setHostProblem] = useState<{ returnHost: string; apiHost: string; fixUrl: string | null } | null>(null);

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setHostProblem(null);
    setIsRedirecting(true);

    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const callbackURL = `${origin}/onboarding/cvr`;
      // Any failure (expired state, cancelled consent...) comes back to the portal, not the API's error page.
      const errorCallbackURL = origin ? `${origin}/login` : undefined;

      const data = await api.auth.socialSignIn("google", callbackURL, errorCallbackURL);

      const mismatch = data?.url ? googleHostMismatch(data.url, getApiBaseUrl()) : null;
      if (mismatch) {
        // Going on would always end in "state_mismatch": stop here and explain instead.
        const fixUrl = isLoopbackHost(mismatch.returnHost) ? samePageOnHost(window.location.href, mismatch.returnHost) : null;
        setHostProblem({ ...mismatch, fixUrl });
        setIsRedirecting(false);
        return;
      }

      if (data?.url) {
        window.location.href = data.url;
      } else {
        throw new Error(t("No OAuth redirect URL returned from authentication server."));
      }
    } catch (err: unknown) {
      const rawMessage = getErrorMessage(
        err,
        t("Failed to initialize Google sign-in. Please try again.")
      );
      if (rawMessage.toLowerCase().includes("provider not found")) {
        setErrorMessage(t("Google sign-in is not currently enabled on the backend server."));
      } else if (err instanceof ApiError && err.statusCode >= 500) {
        setErrorMessage(
          t("Google sign-in failed on the authentication server (HTTP 500). Please verify the backend OAuth configuration and database connection.")
        );
      } else {
        setErrorMessage(rawMessage);
      }
      setIsRedirecting(false);
    }
  };

  const isBusy = isLoading || isRedirecting;

  return (
    <div className="space-y-2.5">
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
        <span>{isRedirecting ? t("Connecting to Google...") : t("{actionLabel} with Google", { actionLabel: t(actionLabel) })}</span>
      </button>

      {hostProblem && (
        <div
          className="rounded-xl border border-warning/30 bg-warning-subtle p-3 text-xs text-foreground space-y-1.5"
          role="alert"
        >
          <p className="font-semibold">{t("Google sign-in does not work from this address")}</p>
          <p>
            {t("Google sends you back to {returnHost}, but this page is open at {apiHost}, so the sign-in cannot be completed here.", hostProblem)}
          </p>
          {hostProblem.fixUrl ? (
            <a href={hostProblem.fixUrl} className="inline-block font-bold text-accent hover:underline">
              {t("Open the portal at {host} instead", { host: hostProblem.returnHost })} →
            </a>
          ) : (
            <p>{t("Open the portal at the address the server is set up for, or sign in with email and password.")}</p>
          )}
        </div>
      )}

      {errorMessage && (
        <div
          className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs text-error-foreground flex items-center gap-2"
          role="alert"
        >
          <svg className="h-4 w-4 shrink-0 text-error" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
