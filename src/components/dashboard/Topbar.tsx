"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks";
import { api } from "@/lib/api";
import type { RegisterSyncStatus } from "@/types/api";

import { LanguageToggle, useT } from "@/i18n";
import NotificationBell from "./NotificationBell";
import { useRefreshControl } from "./RefreshContext";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { usePresence } from "@/components/ui/presence";
interface TopbarProps {
  onOpenSidebar?: () => void;
}

const pageTitles: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": { title: "Merchant Overview", subtitle: "Live catalog, register sync, cash shifts & CVR status" },
  "/dashboard/products": { title: "Quick Catalog & Pricing", subtitle: "POS quick-keys, inline spreadsheet pricing & margin controls" },
  "/dashboard/categories": { title: "Product Categories", subtitle: "Grouped POS menus & multi-product batch creation" },
  "/dashboard/inventory": { title: "Inventory", subtitle: "Stock levels, goods received, counts & low-stock alerts" },
  "/dashboard/customers": { title: "Customers & Loyalty", subtitle: "Customer register, loyalty points & GDPR requests" },
  "/dashboard/billing": { title: "Subscription & Billing", subtitle: "Your StarPay plan, usage limits & invoices" },
  "/dashboard/payments": { title: "Payments & POS Ledger", subtitle: "Live sales receipts, refunds, test checkout & tender methods" },
  "/dashboard/analytics": { title: "Sales & VAT Reports", subtitle: "Sales by product, category, time & staff, plus moms for the VAT return" },
  "/dashboard/reports": { title: "Daily Reports (X/Z)", subtitle: "Live X-report, day closing & tamper-evident Z-report history" },
  "/dashboard/operations": { title: "Branches, Registers & Shifts", subtitle: "Store locations, cash drawer reconciliation & terminal health" },
  "/dashboard/devices": { title: "POS Devices", subtitle: "Pair registers with one-time codes & revoke lost devices" },
  "/dashboard/staff": { title: "POS Staff & Roles", subtitle: "Cashier permissions, PIN accounts & terminal shift sessions" },
  "/dashboard/accounting": { title: "Taxes & Revenue Accounts", subtitle: "Danish Moms rates & chart-of-accounts ledger codes" },
  "/dashboard/compliance": { title: "SAF-T Compliance & Sync", subtitle: "Danish SAF-T exports, electronic journal, audit trail & queue" },
  "/dashboard/compliance/activity": { title: "Activity log", subtitle: "Who changed what, and when" },
  "/dashboard/team": { title: "Team & Access", subtitle: "Invite your team with their own logins, roles and access dates" },
  "/dashboard/company": { title: "Company Profile", subtitle: "Official Erhvervsstyrelsen business registry records" },
  "/dashboard/settings": { title: "Portal Settings", subtitle: "Security preferences, API endpoints & display theme" },
  "/admin/merchants": { title: "Merchant Verification", subtitle: "Manual CVR ownership review queue" },
  "/admin/invoices": { title: "Subscription Invoices", subtitle: "Merchant invoices, bank transfers & overdue accounts" },
  "/admin/whitelist": { title: "International Merchants", subtitle: "Businesses approved to sign up without a Danish CVR" },
  "/admin": { title: "Administration", subtitle: "StarPay system management" },
};

export default function Topbar({ onOpenSidebar }: TopbarProps) {
  const { t } = useT();
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [syncStatus, setSyncStatus] = useState<RegisterSyncStatus | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const refreshControl = useRefreshControl();
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuListRef = useRef<HTMLDivElement>(null);
  // Stays mounted while it shrinks back into the button.
  const menu = usePresence(null, menuOpen);

  const closeMenu = (returnFocus = false) => {
    setMenuOpen(false);
    if (returnFocus) menuButtonRef.current?.focus();
  };

  // Menu keyboard pattern: focus the first item on open, arrows/Home/End move, Tab leaves.
  useEffect(() => {
    if (menuOpen) menuListRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [menuOpen]);

  const onMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const index = items.indexOf(document.activeElement as HTMLElement);
    let next: number | null = null;
    if (e.key === "ArrowDown") next = (index + 1) % items.length;
    else if (e.key === "ArrowUp") next = (index - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    else if (e.key === "Tab") closeMenu();
    if (next !== null) {
      e.preventDefault();
      items[next]?.focus();
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  const handleSignOut = async () => {
    setMenuOpen(false);
    try {
      await signOut();
    } finally {
      router.push("/login");
    }
  };

  const page =
    pageTitles[pathname] ??
    Object.entries(pageTitles)
      .filter(([key]) => pathname.startsWith(key) && key !== "/")
      .sort(([a], [b]) => b.length - a.length)[0]?.[1] ??
    { title: t("Dashboard"), subtitle: t("Merchant portal operations") };
  useDocumentTitle(t(page.title));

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
  }, [user?.cvr, pathname, refreshControl?.refreshKey]);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-card/90 px-4 sm:px-6 backdrop-blur-md">
      {/* Left: Mobile menu toggle + Page title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-background text-foreground-muted hover:bg-card-hover hover:text-foreground lg:hidden shrink-0 transition-colors"
          aria-label={t("Open sidebar navigation")}
        >
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div className="min-w-0">
          <h1 className="text-base sm:text-lg font-bold text-foreground leading-tight truncate">
            {t(page.title)}
          </h1>
          {page.subtitle && (
            <p className="hidden sm:block text-xs text-foreground-muted truncate">
              {t(page.subtitle)}
            </p>
          )}
        </div>
      </div>

      {/* Right: Badges & Profile */}
      <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
        <LanguageToggle className="max-sm:hidden" />
        {syncStatus && (
          <Link
            href="/dashboard/operations"
            title={t("Catalog v{latestCatalogVersion} • {queuedChanges} queued changes", { latestCatalogVersion: syncStatus.latestCatalogVersion, queuedChanges: syncStatus.queuedChanges })}
            className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-border bg-background-subtle px-3 py-1 text-xs font-medium text-foreground-muted hover:bg-card-hover hover:text-foreground transition-colors"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                syncStatus.syncRatePct === 100 ? "bg-success" : "bg-warning"
              }`}
            />
            <span>
              {syncStatus.syncedRegisters}/{syncStatus.totalRegisters} {t("registers synced")}
            </span>
            <span className="font-mono text-[10px] text-foreground-subtle">
              v{syncStatus.latestCatalogVersion}
            </span>
          </Link>
        )}

        {/* CVR Status Indicator */}
        {hasCvr ? (
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border bg-background-subtle px-3 py-1 text-xs font-mono font-medium text-foreground">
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
            {t("Link Danish CVR")}
          </Link>
        )}

        {refreshControl ? (
          <button
            type="button"
            onClick={refreshControl.refresh}
            disabled={refreshControl.refreshing}
            title={t("Reload the data on this page")}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground-muted hover:bg-card-hover hover:text-foreground disabled:opacity-70 transition-colors"
          >
            <svg className={`h-4 w-4 ${refreshControl.refreshing ? "animate-spin" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span className="hidden sm:inline">{t("Refresh")}</span>
          </button>
        ) : null}

        <NotificationBell />

        {/* User Initial Menu */}
        <div className="relative" ref={menuRef}>
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" && !menuOpen) {
                e.preventDefault();
                setMenuOpen(true);
              }
            }}
            aria-expanded={menuOpen}
            aria-controls="account-menu"
            aria-haspopup="menu"
            aria-label={t("Open account menu")}
            title={user?.email || t("Merchant account")}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white text-sm font-bold shadow-xs select-none shrink-0 hover:bg-accent/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {initials}
          </button>

          {menu.mounted && (
            <div
              ref={menuListRef}
              id="account-menu"
              role="menu"
              aria-label={t("Account")}
              data-state={menu.closing ? "closed" : "open"}
              inert={menu.closing || undefined}
              onKeyDown={onMenuKeyDown}
              className="sp-popover origin-top-right absolute right-0 mt-2 w-60 rounded-2xl border border-border bg-card p-1.5 shadow-lg z-50"
            >
              <div className="px-3 py-2 border-b border-border mb-1">
                <div className="text-xs font-bold text-foreground truncate">
                  {user?.name || user?.companyName || t("Merchant Admin")}
                </div>
                <div className="text-[11px] text-foreground-muted truncate font-mono">
                  {user?.email || "—"}
                </div>
              </div>
              <Link
                href="/dashboard/company"
                role="menuitem"
                tabIndex={-1}
                onClick={() => closeMenu()}
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-foreground hover:bg-card-hover focus:bg-card-hover focus:outline-none transition-colors"
              >
                {t("Company Details")}
              </Link>
              <Link
                href="/dashboard/settings"
                role="menuitem"
                tabIndex={-1}
                onClick={() => closeMenu()}
                className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-foreground hover:bg-card-hover focus:bg-card-hover focus:outline-none transition-colors"
              >
                {t("Portal Settings")}
              </Link>
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={handleSignOut}
                className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-error hover:bg-error-subtle focus:bg-error-subtle focus:outline-none transition-colors border-t border-border pt-2.5"
              >
                {t("Sign Out")}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
