"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks";
import PortalShell from "@/components/dashboard/PortalShell";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  // Enforce CVR: any authenticated merchant without a CVR must complete onboarding
  useEffect(() => {
    if (!isLoading && user && !user.cvr) {
      router.replace("/onboarding/cvr");
    }
  }, [user, isLoading, router]);

  return <PortalShell>{children}</PortalShell>;
}
