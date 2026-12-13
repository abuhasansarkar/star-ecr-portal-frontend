"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks";
import PortalShell from "@/components/dashboard/PortalShell";

import { useT } from "@/i18n";
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { t } = useT();
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading } = useAuth();

  // Enforce authentication and CVR onboarding for all dashboard routes
  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace("/login");
    } else if (!user.cvr) {
      router.replace("/onboarding/cvr");
    }
  }, [user, isLoading, router]);

  // Also hold back pages until CVR onboarding is done: every merchant API call would 403 before then.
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
      {/* Keyed by route so every page fades in when you navigate. */}
      <div key={pathname} className="sp-page">
        {children}
      </div>
    </PortalShell>
  );
}
