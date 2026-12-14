"use client";

import React, { useState, useSyncExternalStore } from "react";
import Sidebar from "@/components/dashboard/Sidebar";
import Topbar from "@/components/dashboard/Topbar";
import { RefreshProvider, useRefreshControl } from "@/components/dashboard/RefreshContext";
import TeamTwoFactorGate from "@/components/dashboard/TeamTwoFactorGate";
import { useT } from "@/i18n";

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
    <div className="flex h-screen h-dvh overflow-hidden bg-background">
      <SkipToContent />
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={toggleCollapse}
      />

      <div
        className={`flex flex-1 flex-col overflow-hidden w-full transition-[padding] duration-200 ease-in-out motion-reduce:transition-none ${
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
    <main key={remountKey} id="main-content" tabIndex={-1} className="flex-1 overflow-y-auto focus:outline-none">
      <TeamTwoFactorGate>{children}</TeamTwoFactorGate>
    </main>
  );
}

/** First tab stop: jumps keyboard users past the sidebar and top bar. */
function SkipToContent() {
  const { t } = useT();
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
    >
      {t("Skip to main content")}
    </a>
  );
}
