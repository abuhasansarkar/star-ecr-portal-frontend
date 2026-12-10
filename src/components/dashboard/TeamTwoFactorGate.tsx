"use client";

import React from "react";
import TwoFactorSettings from "@/components/dashboard/TwoFactorSettings";
import { useOptionalAuth } from "@/context/AuthContext";
import { useT } from "@/i18n";

/**
 * When the company requires two-factor sign-in and this team member has not set it up, the API
 * refuses everything else, so the portal shows only the setup until it is done.
 */
export default function TeamTwoFactorGate({ children }: { children: React.ReactNode }) {
  const { t } = useT();
  const user = useOptionalAuth()?.user;
  if (!user?.twoFactorSetupRequired) return <>{children}</>;
  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4 sm:p-6">
      <div role="alert" className="rounded-2xl border border-warning/40 bg-warning-subtle p-5">
        <h1 className="text-base font-bold text-foreground">{t("Set up two-factor sign-in to continue")}</h1>
        <p className="mt-1 text-sm text-foreground-muted">
          {t("{company} requires two-factor sign-in for everyone on the team. Set it up below with Google Authenticator or Microsoft Authenticator; the portal opens as soon as it is on.", {
            company: user.companyName || t("Your company"),
          })}
        </p>
      </div>
      <TwoFactorSettings />
    </div>
  );
}
