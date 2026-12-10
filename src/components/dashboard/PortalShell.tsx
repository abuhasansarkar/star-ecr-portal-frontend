"use client";

import React, { useState, useSyncExternalStore } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import Topbar from "@/components/dashboard/Topbar";
import { RefreshProvider, useRefreshControl } from "@/components/dashboard/RefreshContext";
import TeamTwoFactorGate from "@/components/dashboard/TeamTwoFactorGate";

const emptySubscribe = () => () => {};

/** Shared responsive shell for dashboard and admin views with mobile drawer and desktop sidebar toggle. */
export default function PortalShell({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const toggleCollapse = () => setSidebarCollapsed((prev) => !prev);

  if (!mounted) {
    return null;
  }

  return (
    <RefreshProvider>
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={toggleCollapse}
      />

      <div
        className={`flex flex-1 flex-col overflow-hidden w-full transition-[padding] duration-200 ease-in-out ${
          sidebarCollapsed ? "lg:pl-20" : "lg:pl-64"
        }`}
      >
        <Topbar onOpenSidebar={() => setSidebarOpen(true)} />
        <RefreshableMain>{children}</RefreshableMain>
      </div>
    </div>
    </RefreshProvider>
  );
}

function RefreshableMain({ children }: { children: React.ReactNode }) {
  const remountKey = useRefreshControl()?.remountKey ?? 0;
  return (
    <main key={remountKey} className="flex-1 overflow-y-auto">
      <TeamTwoFactorGate>{children}</TeamTwoFactorGate>
    </main>
  );
}
