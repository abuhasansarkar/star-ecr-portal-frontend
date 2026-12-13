"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks";
import ThemeToggle from "@/components/ThemeToggle";
import TwoFactorSettings from "@/components/dashboard/TwoFactorSettings";
import NotificationSettings from "@/components/dashboard/NotificationSettings";
import SecurityRules from "@/components/dashboard/SecurityRules";
import AboutPortal from "@/components/dashboard/AboutPortal";
import { LanguageToggle, useT } from "@/i18n";

export default function SettingsPage() {
  const { t } = useT();
  const router = useRouter();
  const { session, signOut, user } = useAuth();
  // Supervisors and accountants cannot change company settings.
  const canEditCompanySettings = user?.role !== "team" || user?.teamRole === "administrator" || user?.teamRole === "manager";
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

      {canEditCompanySettings ? <SecurityRules /> : null}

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

      <AboutPortal />
    </div>
  );
}
