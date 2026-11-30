"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks";
import { api } from "@/lib/api";
import type { RegisterSyncStatus } from "@/types/api";

interface TopbarProps {
  onOpenSidebar?: () => void;
}

const pageTitles: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": { title: "Merchant Overview", subtitle: "Live catalog, register sync, cash shifts & CVR status" },
  "/dashboard/products": { title: "Quick Catalog & Pricing", subtitle: "POS quick-keys, inline spreadsheet pricing & margin controls" },
  "/dashboard/categories": { title: "Product Categories", subtitle: "Grouped POS menus & multi-product batch creation" },
  "/dashboard/payments": { title: "Payments & POS Ledger", subtitle: "Live sales receipts, refunds, test checkout & tender methods" },
  "/dashboard/operations": { title: "Branches, Registers & Shifts", subtitle: "Store locations, cash drawer reconciliation & terminal health" },
  "/dashboard/staff": { title: "POS Staff & Roles", subtitle: "Cashier permissions, PIN accounts & terminal shift sessions" },
  "/dashboard/accounting": { title: "Taxes & Revenue Accounts", subtitle: "Danish Moms rates & chart-of-accounts ledger codes" },
  "/dashboard/compliance": { title: "SAF-T Compliance & Sync", subtitle: "Danish SAF-T exports, electronic journal, audit trail & queue" },
  "/dashboard/company": { title: "Company Profile", subtitle: "Official Erhvervsstyrelsen business registry records" },
  "/dashboard/settings": { title: "Portal Settings", subtitle: "Security preferences, API endpoints & display theme" },
  "/admin/whitelist": { title: "Crypto Whitelist", subtitle: "Pre-approved zero-CVR merchant authorizations" },
  "/admin": { title: "Administration", subtitle: "StarPay system management" },
};

export default function Topbar({ onOpenSidebar }: TopbarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const [syncStatus, setSyncStatus] = useState<RegisterSyncStatus | null>(null);

  const page =
    pageTitles[pathname] ??
    Object.entries(pageTitles)
      .filter(([key]) => pathname.startsWith(key) && key !== "/")
      .sort(([a], [b]) => b.length - a.length)[0]?.[1] ??
    { title: "Dashboard", subtitle: "Merchant portal operations" };

  const initials = (user?.name || user?.email || "M")[0].toUpperCase();
  const hasCvr = Boolean(user?.cvr);
  const isCrypto = user?.cvr === "00000000";

  useEffect(() => {
    if (!user?.cvr) return;
    let active = true;
    api.registers
      .syncStatus()
      .then((res) => {
        if (active) setSyncStatus(res.data);
      })
      .catch(() => {
        // Non-blocking telemetry pill
      });
    return () => {
      active = false;
    };
  }, [user?.cvr, pathname]);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-card/90 px-4 sm:px-6 backdrop-blur-md">
      {/* Left: Mobile menu toggle + Page title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background text-foreground-muted hover:bg-card-hover hover:text-foreground lg:hidden shrink-0 transition-colors"
          aria-label="Open sidebar navigation"
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight truncate">
            {page.title}
          </h1>
          {page.subtitle && (
            <p className="hidden sm:block text-xs text-foreground-muted truncate">
              {page.subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Right: Badges & Profile */}
      <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
        {syncStatus && (
          <Link
            href="/dashboard/operations"
            title={`Catalog v${syncStatus.latestCatalogVersion} • ${syncStatus.queuedChanges} queued changes`}
            className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-border bg-background-subtle px-3 py-1 text-xs font-medium text-foreground-muted hover:bg-card-hover hover:text-foreground transition-colors"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                syncStatus.syncRatePct === 100 ? "bg-success" : "bg-warning"
              }`}
            />
            <span>
              {syncStatus.syncedRegisters}/{syncStatus.totalRegisters} registers synced
            </span>
            <span className="font-mono text-[10px] text-foreground-subtle">
              v{syncStatus.latestCatalogVersion}
            </span>
          </Link>
        )}

        {/* CVR Status Indicator */}
        {hasCvr ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background-subtle px-3 py-1 text-xs font-mono font-medium text-foreground">
            <span
              className={`h-1.5 w-1.5 rounded-full ${isCrypto ? "bg-warning" : "bg-success"}`}
            />
            {isCrypto ? "Crypto 00000000" : `CVR ${user?.cvr}`}
          </span>
        ) : (
          <Link
            href="/onboarding/cvr"
            className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning-subtle px-3 py-1 text-xs font-semibold text-warning-foreground hover:bg-warning/20 transition-colors"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-warning animate-pulse" />
            Link Danish CVR
          </Link>
        )}

        {/* User Initial Badge */}
        <div
          title={user?.email || "Merchant account"}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white text-sm font-bold shadow-xs select-none shrink-0"
        >
          {initials}
        </div>
      </div>
    </header>
  );
}
