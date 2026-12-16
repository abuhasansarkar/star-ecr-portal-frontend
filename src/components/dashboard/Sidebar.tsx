"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/hooks";
import ThemeToggle from "@/components/ThemeToggle";

import { useT } from "@/i18n";
import { usePresence } from "@/components/ui/presence";
import { useMediaQuery } from "@/hooks/useMediaQuery";
interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  adminOnly?: boolean;
  /** Hidden for team logins (managers/accountants): only the account owner uses it. */
  ownerOnly?: boolean;
  /** With ownerOnly: administrators may open it too. */
  administratorsToo?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    title: "Commerce & Catalog",
    items: [
      {
        label: "Overview",
        href: "/dashboard",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
          </svg>
        ),
      },
      {
        label: "Categories",
        href: "/dashboard/categories",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
          </svg>
        ),
      },
      {
        label: "Products Catalog",
        href: "/dashboard/products",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
          </svg>
        ),
      },
      {
        label: "Inventory",
        href: "/dashboard/inventory",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
          </svg>
        ),
      },
      {
        label: "Payments & Ledger",
        href: "/dashboard/payments",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
          </svg>
        ),
      },
      {
        label: "Customers & Loyalty",
        href: "/dashboard/customers",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        ),
      },
      {
        label: "Sales & VAT Reports",
        href: "/dashboard/analytics",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
          </svg>
        ),
      },
      {
        label: "Daily Reports (X/Z)",
        href: "/dashboard/reports",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "POS Operations",
    items: [
      {
        label: "Branches & Shifts",
        href: "/dashboard/operations",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
          </svg>
        ),
      },
      {
        label: "POS Devices",
        href: "/dashboard/devices",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
          </svg>
        ),
      },
      {
        label: "Staff & Roles",
        href: "/dashboard/staff",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        ),
      },
      {
        label: "Taxes & Accounts",
        href: "/dashboard/accounting",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "Compliance & Portal",
    items: [
      {
        label: "SAF-T & Sync",
        href: "/dashboard/compliance",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        ),
      },
      {
        label: "Activity log",
        href: "/dashboard/compliance/activity",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        ),
      },
      {
        label: "Team & Access",
        href: "/dashboard/team",
        ownerOnly: true,
        administratorsToo: true,
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
          </svg>
        ),
      },
      {
        label: "Subscription & Billing",
        href: "/dashboard/billing",
        ownerOnly: true,
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
          </svg>
        ),
      },
      {
        label: "Company Details",
        href: "/dashboard/company",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
        ),
      },
      {
        label: "Merchant Verification",
        href: "/admin/merchants",
        adminOnly: true,
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
          </svg>
        ),
      },
      {
        label: "Subscription Invoices",
        href: "/admin/invoices",
        adminOnly: true,
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l2 2 4-4M7 3h10a2 2 0 012 2v16l-3-2-2 2-2-2-2 2-2-2-3 2V5a2 2 0 012-2z" />
          </svg>
        ),
      },
      {
        label: "International Merchants",
        href: "/admin/whitelist",
        adminOnly: true,
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        ),
      },
      {
        label: "Portal Settings",
        href: "/dashboard/settings",
        icon: (
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        ),
      },
    ],
  },
];

/** Every link, so a parent item ("SAF-T & Sync") is not highlighted on a child page that has its own link. */
const allHrefs = navGroups.flatMap((g) => g.items.map((i) => i.href));

export default function Sidebar({
  isOpen = false,
  onClose,
  isCollapsed = false,
  onToggleCollapse,
}: SidebarProps) {
  const { t } = useT();
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const backdrop = usePresence(null, isOpen);
  const asideRef = useRef<HTMLElement>(null);
  // Below lg the sidebar is an off-canvas drawer: while closed it is only moved off-screen, so it must
  // also leave the tab order (inert), or keyboard users tab through ~20 invisible links.
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const hiddenOffCanvas = !isDesktop && !isOpen;

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (isDesktop || !isOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    asideRef.current?.querySelector<HTMLElement>("a[href], button:not([disabled])")?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current?.();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [isDesktop, isOpen]);

  const handleSignOut = async () => {
    try {
      await signOut();
    } finally {
      router.push("/login");
    }
  };

  const isCrypto = user?.cvr === "00000000";
  const hasCvr = Boolean(user?.cvr);
  const statusLabel = !hasCvr
    ? t("Pending CVR")
    : isCrypto
      ? t("International Merchant")
      : user?.cvrVerifiedAt
        ? t("Virk Verified")
        : t("CVR not verified yet");

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {backdrop.mounted && (
        <div
          onClick={onClose}
          data-state={backdrop.closing ? "closed" : "open"}
          className={`sp-overlay fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden ${backdrop.closing ? "pointer-events-none" : ""}`}
          aria-hidden="true"
        />
      )}

      {/* Main Sidebar Container */}
      <aside
        ref={asideRef}
        inert={hiddenOffCanvas || undefined}
        aria-hidden={hiddenOffCanvas || undefined}
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border bg-card transition-[translate,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        } ${isCollapsed ? "w-64 lg:w-20" : "w-64"}`}
      >
        {/* Brand Header */}
        <div
          className={`flex h-16 shrink-0 items-center justify-between border-b border-border ${
            isCollapsed ? "px-5 lg:px-2.5 lg:gap-1" : "px-5"
          }`}
        >
          <Link
            href="/dashboard"
            title={t("StarPay Merchant Portal")}
            className="flex items-center gap-3 group min-w-0"
            onClick={onClose}
          >
            <div
              className={`flex shrink-0 items-center justify-center rounded-xl bg-accent text-white font-bold text-sm shadow-sm transition-transform group-hover:scale-105 ${
                isCollapsed ? "h-9 w-9 lg:h-8 lg:w-8" : "h-9 w-9"
              }`}
            >
              ★
            </div>
            <div className={isCollapsed ? "min-w-0 lg:hidden" : "min-w-0"}>
              <div className="text-base font-extrabold tracking-tight text-foreground">StarPay</div>
              <div className="text-[10px] font-semibold text-foreground-muted tracking-wider uppercase truncate">
                {t("Merchant Portal")}
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-1 shrink-0">
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title={isCollapsed ? t("Show sidebar text") : t("Hide sidebar text")}
                aria-label={isCollapsed ? t("Show sidebar text") : t("Hide sidebar text")}
                className={`hidden lg:inline-flex items-center justify-center rounded-lg text-foreground-muted hover:bg-card-hover hover:text-foreground transition-colors ${
                  isCollapsed ? "h-7 w-7" : "h-8 w-8"
                }`}
              >
                {isCollapsed ? (
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.85}>
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 3v18M13 9l3 3-3 3" />
                  </svg>
                ) : (
                  <svg className="h-4.5 w-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.85}>
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 3v18M15 9l-3 3 3 3" />
                  </svg>
                )}
              </button>
            )}

            {/* Mobile close button */}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-foreground-muted hover:bg-card-hover hover:text-foreground lg:hidden"
              aria-label={t("Close menu")}
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Navigation Items */}
        <nav aria-label={t("Main navigation")} className="scroll-quiet flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {navGroups.map((group, groupIdx) => (
            <div key={group.title} className="space-y-1">
              <p
                className={`mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-foreground-subtle ${
                  isCollapsed ? "lg:hidden" : ""
                }`}
              >
                {t(group.title)}
              </p>
              {isCollapsed && groupIdx > 0 && (
                <div className="hidden lg:block mx-2 mb-2 h-px bg-border" />
              )}
              {group.items
                .filter((item) => !item.adminOnly || user?.role === "admin")
                .filter((item) => !item.ownerOnly || user?.role !== "team" || (item.administratorsToo && user?.teamRole === "administrator"))
                .map((item) => {
                const isActive =
                  item.href === "/dashboard"
                    ? pathname === "/dashboard"
                    : pathname === item.href || (pathname.startsWith(`${item.href}/`) && !allHrefs.some((h) => h !== item.href && h.startsWith(`${item.href}/`) && pathname.startsWith(h)));

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    aria-current={isActive ? "page" : undefined}
                    title={isCollapsed ? t(item.label) : undefined}
                    className={`group flex items-center rounded-xl py-2 text-sm font-semibold transition-all ${
                      isCollapsed ? "gap-3 px-3.5 lg:justify-center lg:px-2" : "gap-3 px-3.5"
                    } ${
                      isActive
                        ? "bg-accent text-white shadow-xs"
                        : "text-foreground-muted hover:bg-card-hover hover:text-foreground"
                    }`}
                  >
                    <span
                      className={`shrink-0 transition-colors ${
                        isActive ? "text-white" : "text-foreground-subtle group-hover:text-foreground"
                      }`}
                    >
                      {item.icon}
                    </span>
                    <span className={isCollapsed ? "truncate lg:hidden" : "truncate"}>{t(item.label)}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom User & Preferences */}
        <div className="shrink-0 border-t border-border p-3 space-y-3">
          {/* Theme Mode Toggle Row */}
          <div
            className={`flex items-center px-3 py-1 ${
              isCollapsed ? "justify-between lg:justify-center lg:px-0" : "justify-between"
            }`}
          >
            <span
              className={`text-xs font-medium text-foreground-muted ${
                isCollapsed ? "lg:hidden" : ""
              }`}
            >
              {t("Interface Theme")}
            </span>
            <ThemeToggle />
          </div>

          {/* User Profile Card */}
          {user && (
            <div
              className={`flex items-center rounded-xl bg-background-subtle border border-border p-3 ${
                isCollapsed ? "gap-3 lg:flex-col lg:gap-2 lg:p-2" : "gap-3"
              }`}
            >
              <div
                title={`${user.name || t("Merchant")} • ${statusLabel}`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-white text-xs font-bold uppercase shadow-xs"
              >
                {(user.name || user.email || "M")[0]}
              </div>

              <div className={`min-w-0 flex-1 ${isCollapsed ? "lg:hidden" : ""}`}>
                <div className="truncate text-xs font-bold text-foreground">
                  {user.name || t("Merchant")}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                      !hasCvr
                        ? "text-warning"
                        : isCrypto
                        ? "text-warning"
                        : "text-success"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        !hasCvr ? "bg-warning" : isCrypto ? "bg-warning" : "bg-success"
                      }`}
                    />
                    {statusLabel}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                title={t("Sign out of portal")}
                className="shrink-0 rounded-lg p-1.5 text-foreground-muted hover:text-error hover:bg-error-subtle transition-colors"
                aria-label={t("Sign out")}
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
