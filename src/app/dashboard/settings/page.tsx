"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks";
import ThemeToggle from "@/components/ThemeToggle";
import TwoFactorSettings from "@/components/dashboard/TwoFactorSettings";
import NotificationSettings from "@/components/dashboard/NotificationSettings";
import { API_BASE_URL } from "@/lib/api";

import { LanguageToggle, useT } from "@/i18n";
export default function SettingsPage() {
  const { t } = useT();
  const router = useRouter();
  const { session, signOut } = useAuth();
  const [copied, setCopied] = useState(false);

  const copyEndpoint = () => {
    navigator.clipboard.writeText(API_BASE_URL).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleTerminateSession = async () => {
    try {
      await signOut();
    } finally {
      router.push("/login");
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-4xl mx-auto">
      {/* Security & Authentication */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-5">
        <div>
          <h2 className="text-base font-bold text-foreground">Security &amp; Session Credentials</h2>
          <p className="text-xs text-foreground-muted mt-0.5">
            {t("Manage your authenticated session, password controls, and account security.")}
          </p>
        </div>

        <div className="space-y-4 pt-2 border-t border-border">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2">
            <div>
              <div className="text-sm font-semibold text-foreground">{t("Password Management")}</div>
              <div className="text-xs text-foreground-muted">{t("Update your merchant login password using email OTP verification")}</div>
            </div>
            <Link
              href="/forgot-password"
              className="rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors shrink-0 text-center"
            >
              {t("Reset Password")}
            </Link>
          </div>

          <TwoFactorSettings />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 border-t border-border">
            <div>
              <div className="text-sm font-semibold text-foreground">{t("Session Token")}</div>
              <div className="text-xs font-mono text-foreground-muted truncate max-w-sm sm:max-w-md">
                {session?.id || t("Encrypted HTTP-Only Cookie")}
              </div>
            </div>
            <button
              onClick={handleTerminateSession}
              className="rounded-xl border border-error/30 bg-error-subtle px-4 py-2 text-xs font-semibold text-error hover:bg-error/20 transition-colors shrink-0"
            >
              {t("Terminate Session")}
            </button>
          </div>
        </div>
      </div>

      {/* Developer & API Diagnostics (Collapsible) */}
      <details className="rounded-2xl border border-border bg-card p-6 shadow-xs group">
        <summary className="cursor-pointer list-none flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-foreground">Developer &amp; API Diagnostics</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              {t("Gateway connection parameters for POS integrations and verification callbacks.")}
            </p>
          </div>
          <span className="rounded-lg border border-border bg-background-subtle px-2.5 py-1 text-xs font-semibold text-foreground-muted group-open:text-foreground">
            {t("Toggle Details")}
          </span>
        </summary>

        <div className="space-y-4 pt-4 mt-4 border-t border-border">
          <div>
            <label
              htmlFor="settings-api-base-url"
              className="block text-xs font-bold uppercase tracking-wider text-foreground-muted mb-1.5"
            >
              {t("Backend API Base URL")}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="settings-api-base-url"
                type="text"
                readOnly
                value={API_BASE_URL}
                className="flex-1 font-mono text-xs px-3.5 py-2.5 rounded-xl border border-border bg-background text-foreground"
              />
              <button
                type="button"
                onClick={copyEndpoint}
                className="rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-white hover:bg-accent/90 transition-colors shrink-0 shadow-xs"
              >
                {copied ? t("Copied! ✓") : t("Copy")}
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3 pt-2">
            <div className="rounded-xl border border-border bg-background-subtle p-3.5 space-y-1">
              <span className="text-[11px] font-bold uppercase text-foreground-muted">{t("CVR Lookup Service")}</span>
              <div className="text-xs font-mono text-foreground font-medium">{t("/api/v1/cvr/lookup")}</div>
            </div>
            <div className="rounded-xl border border-border bg-background-subtle p-3.5 space-y-1">
              <span className="text-[11px] font-bold uppercase text-foreground-muted">{t("Auth Social Endpoint")}</span>
              <div className="text-xs font-mono text-foreground font-medium">{t("/api/auth/sign-in/social")}</div>
            </div>
          </div>
        </div>
      </details>

      <NotificationSettings />

      {/* Display & Preferences */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-bold text-foreground">{t("Portal Preferences")}</h2>
          <p className="text-xs text-foreground-muted mt-0.5">{t("Customise your portal display settings.")}</p>
        </div>

        <div className="flex items-center justify-between py-3 border-t border-border">
          <div>
            <div className="text-sm font-semibold text-foreground">{t("Interface Appearance")}</div>
            <div className="text-xs text-foreground-muted">{t("Toggle between dark mode and light mode themes")}</div>
          </div>
          <ThemeToggle />
        </div>
        <div className="flex items-center justify-between py-3 border-t border-border">
          <div>
            <div className="text-sm font-semibold text-foreground">{t("Language")}</div>
            <div className="text-xs text-foreground-muted">{t("Danish is the default. Your choice is saved in this browser.")}</div>
          </div>
          <LanguageToggle />
        </div>
      </div>
    </div>
  );
}
