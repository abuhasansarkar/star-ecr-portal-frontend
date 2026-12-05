"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "./ThemeToggle";

import { useT } from "@/i18n";
export default function Navbar() {
  const { t } = useT();
  const pathname = usePathname();
  const { user, signOut, isLoading } = useAuth();

  const navLinks = [
    { href: "/signup", label: "Onboarding" },
    { href: "/admin/whitelist", label: "Whitelist" },
    ...(user ? [{ href: "/dashboard", label: "Dashboard" }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-card/90 backdrop-blur-md shadow-xs">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white font-bold text-sm shadow-xs transition-transform group-hover:scale-105">
            ★
          </div>
          <span className="text-lg font-extrabold tracking-tight text-foreground">
            StarPay
          </span>
        </Link>

        {/* Links */}
        <nav className="flex items-center gap-1 sm:gap-2">
          {navLinks.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`rounded-xl px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-colors ${
                  isActive
                    ? "bg-accent/10 text-accent font-bold"
                    : "text-foreground-muted hover:text-foreground hover:bg-card-hover"
                }`}
              >
                {t(link.label)}
              </Link>
            );
          })}
        </nav>

        {/* Right CTA + Theme Toggle */}
        <div className="flex items-center gap-2.5">
          <ThemeToggle />

          {isLoading ? (
            <div className="h-9 w-20 animate-pulse rounded-xl bg-card-hover" />
          ) : user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/dashboard"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border bg-background-subtle px-3 py-1 text-xs font-semibold text-foreground hover:bg-card-hover"
              >
                <span className="h-2 w-2 rounded-full bg-success" />
                <span className="max-w-[120px] truncate">{user.name || user.email}</span>
              </Link>
              <button
                onClick={() => signOut()}
                className="rounded-xl px-3 py-1.5 text-xs font-semibold text-foreground-muted hover:text-error hover:bg-error-subtle transition-colors"
              >
                {t("Sign Out")}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold text-foreground-muted hover:text-foreground hover:bg-card-hover transition-colors"
              >
                {t("Sign In")}
              </Link>
              <Link
                href="/signup"
                className="rounded-xl bg-accent px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-accent/90 transition-all hover:shadow-sm"
              >
                {t("Get Started")}
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
