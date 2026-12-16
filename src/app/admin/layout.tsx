"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks";
import PortalShell from "@/components/dashboard/PortalShell";
import ConnectionProblem from "@/components/ui/ConnectionProblem";

import { useT } from "@/i18n";
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { t } = useT();
  const router = useRouter();
  const { user, isLoading, unreachable } = useAuth();

  useEffect(() => {
    if (isLoading || (unreachable && !user)) return;
    if (!user) {
      router.replace("/login");
    } else if (user.role !== "admin") {
      router.replace("/dashboard");
    }
  }, [user, isLoading, unreachable, router]);

  if (unreachable && !user && !isLoading) return <ConnectionProblem />;

  if (isLoading || !user || user.role !== "admin") {
    return (
      <PortalShell>
        <div className="flex flex-1 items-center justify-center min-h-[50vh]">
          <div className="flex flex-col items-center gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
            <p className="text-xs font-medium text-foreground-muted">
              {t("Verifying administrator access...")}
            </p>
          </div>
        </div>
      </PortalShell>
    );
  }

  return <PortalShell>{children}</PortalShell>;
}
