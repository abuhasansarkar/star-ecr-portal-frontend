"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks";

interface TopbarProps {
  onOpenSidebar?: () => void;
}

const pageTitles: Record<string, { title: string; subtitle: string }> = {
  "/dashboard": { title: "Merchant Overview", subtitle: "Real-time Danish CVR status & settlement statistics" },
  "/dashboard/company": { title: "Company Profile", subtitle: "Official Erhvervsstyrelsen business registry records" },
  "/dashboard/payments": { title: "Payments & Ledger", subtitle: "Card acquiring, crypto checkout & transaction history" },
  "/dashboard/settings": { title: "Portal Settings", subtitle: "Security preferences, API keys & notifications" },
  "/admin/whitelist": { title: "Crypto Whitelist", subtitle: "Pre-approved zero-CVR merchant authorizations" },
  "/admin": { title: "Administration", subtitle: "StarPay system management" },
};

export default function Topbar({ onOpenSidebar }: TopbarProps) {
  const pathname = usePathname();
  const { user } = useAuth();

  const page =
    pageTitles[pathname] ??
    Object.entries(pageTitles)
      .filter(([key]) => pathname.startsWith(key) && key !== "/")
      .sort(([a], [b]) => b.length - a.length)[0]?.[1] ??
    { title: "Dashboard", subtitle: "Merchant portal operations" };

  const initials = (user?.name || user?.email || "M")[0].toUpperCase();
  const hasCvr = Boolean(user?.cvr);
  const isCrypto = user?.cvr === "00000000";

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
            href="/signup"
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
