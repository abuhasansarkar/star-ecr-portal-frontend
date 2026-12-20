"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks";
import PortalShell from "@/components/dashboard/PortalShell";
import RestrictionNotice from "@/components/dashboard/RestrictionNotice";
import ConnectionProblem from "@/components/ui/ConnectionProblem";
import { Button } from "@/components/ui/primitives";

import { useT } from "@/i18n";
import { startPage } from "@/utils/startPage";
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { t } = useT();
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, unreachable, accessDenied, signOut } = useAuth();

  // Enforce authentication and CVR onboarding for all dashboard routes
  useEffect(() => {
    if (isLoading || accessDenied || (unreachable && !user)) return;
    if (!user) {
      router.replace("/login");
    } else if (user.role === "admin") {
      router.replace(startPage(user));
    } else if (!user.cvr) {
      router.replace("/onboarding/cvr");
    }
  }, [user, isLoading, unreachable, accessDenied, router]);

  if (unreachable && !user && !isLoading) return <ConnectionProblem />;

  if (user && accessDenied) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div role="alert" className="max-w-sm space-y-3 text-center">
          <h1 className="text-lg font-bold text-foreground">{t("You no longer have access")}</h1>
          <p className="text-sm text-foreground-muted">{accessDenied}</p>
          <Button onClick={() => void signOut()}>{t("Sign out")}</Button>
        </div>
      </div>
    );
  }

  // Also hold back pages until CVR onboarding is done: every merchant API call would 403 before then.
  if (user?.role === "admin") return null;
  if (isLoading || !user || !user.cvr) {
    return (
      <PortalShell>
        <div className="flex flex-1 items-center justify-center min-h-[50vh]">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
            <p className="text-xs font-medium text-foreground-muted">
              {t("Loading merchant workspace...")}
            </p>
          </div>
        </div>
      </PortalShell>
    );
  }

  return (
    <PortalShell>
      <RestrictionNotice />
      {/* Keyed by route so every page fades in when you navigate. */}
      <div key={pathname} className="sp-page">
        {children}
      </div>
    </PortalShell>
  );
}
