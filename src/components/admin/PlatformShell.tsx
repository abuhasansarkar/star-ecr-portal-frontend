"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import TwoFactorSettings from "@/components/dashboard/TwoFactorSettings";
import ThemeToggle from "@/components/ThemeToggle";
import ConnectionProblem from "@/components/ui/ConnectionProblem";
import { Button, CardSkeleton, EmptyState, Spinner } from "@/components/ui/primitives";
import { useAuth } from "@/hooks";
import { LanguageToggle } from "@/i18n";
import { getErrorStatus } from "@/utils/format";
import { useCode } from "./codes";
import { activeLink, navigation, pagePermission, ROLE_HOME } from "./navigation";
import { platform, StaffContext, useData, useLabels, type Staff } from "./platform";

/** How often the console checks that this person still has access. */
const MEMBERSHIP_CHECK_MS = 60_000;

/** Frame of /admin: checks the platform membership, shows the menu for the role and the page itself. */
export default function PlatformShell({ children }: { children: React.ReactNode }) {
  const { user, isLoading, signOut, unreachable } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const l = useLabels();
  const code = useCode();
  const [member, setMember] = useState<{ id: string; staff: Staff } | null>(null);
  const [problem, setProblem] = useState<"denied" | "offline" | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const isStaff = user?.role === "admin";
  const userId = user?.id;
  const ready = isStaff && Boolean(user?.twoFactorEnabled);
  useEffect(() => {
    if (isLoading || (unreachable && !user)) return;
    if (!user) router.replace("/login");
    else if (!isStaff) router.replace("/dashboard");
  }, [isLoading, unreachable, user, isStaff, router]);

  useEffect(() => {
    if (!ready || !userId) return;
    let active = true;
    const check = () =>
      platform<Staff>("admin/me")
        .then((staff) => {
          if (!active) return;
          setMember({ id: userId, staff });
          setProblem(null);
        })
        .catch((error: unknown) => {
          if (!active) return;
          // Refused: hide everything at once. No answer: keep working until the connection is back.
          if (getErrorStatus(error) === 403) {
            setMember(null);
            setProblem("denied");
          } else setProblem("offline");
        });
    void check();
    const timer = setInterval(check, MEMBERSHIP_CHECK_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [ready, userId]);

  const staff = ready && member?.id === userId ? (member?.staff ?? null) : null;
  // Every role starts at its own work area.
  const home = staff ? (ROLE_HOME[staff.role] ?? "/admin") : "/admin";
  const arrived = useRef(false);
  useEffect(() => {
    if (!staff || arrived.current) return;
    arrived.current = true;
    if (pathname === "/admin" && home !== "/admin") router.replace(home);
  }, [staff, pathname, home, router]);

  const leave = (
    <Button variant="secondary" size="sm" onClick={() => void signOut()}>
      {l("Sign out", "Log ud")}
    </Button>
  );
  if (unreachable && !user && !isLoading) return <ConnectionProblem />;
  if (isStaff && !user?.twoFactorEnabled) {
    return (
      <main className="mx-auto w-full max-w-xl space-y-5 p-6 sm:p-10">
        <h1 className="text-xl font-extrabold text-foreground">{l("Set up two-factor authentication", "Konfigurer totrinsbekræftelse")}</h1>
        <p className="text-sm text-foreground-muted">
          {l("Platform accounts need an authenticator app. The console opens as soon as it is set up.", "Platformkonti kræver en godkendelsesapp. Konsollen åbner, så snart den er sat op.")}
        </p>
        <TwoFactorSettings />
        {leave}
      </main>
    );
  }
  if (!staff) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6">
        {problem ? (
          <div role="alert" className="max-w-sm space-y-3 text-center">
            <h1 className="text-lg font-bold text-foreground">
              {problem === "denied" ? l("You do not have platform access", "Du har ikke platformadgang") : l("StarPay cannot be reached", "StarPay kan ikke nås")}
            </h1>
            <p className="text-sm text-foreground-muted">
              {problem === "denied"
                ? l("Your membership is suspended or has ended. Ask a Super Admin.", "Dit medlemskab er suspenderet eller afsluttet. Spørg en superadministrator.")
                : l("Check your connection. The console tries again by itself.", "Tjek din forbindelse. Konsollen prøver igen af sig selv.")}
            </p>
            {leave}
          </div>
        ) : (
          <p role="status" className="flex items-center gap-2 text-sm text-foreground-muted">
            <Spinner /> {l("Checking access…", "Kontrollerer adgang…")}
          </p>
        )}
      </main>
    );
  }

  const needed = pagePermission(pathname);
  const allowed = needed !== null && staff.permissions.includes(needed);
  return (
    <StaffContext.Provider value={staff}>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white">
        {l("Skip to main content", "Gå til hovedindhold")}
      </a>
      <div className="flex h-dvh overflow-hidden bg-background text-foreground">
        {menuOpen ? <button type="button" aria-label={l("Close menu", "Luk menu")} className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setMenuOpen(false)} /> : null}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-64 flex-col border-r border-border bg-card lg:static lg:flex ${menuOpen ? "flex" : "hidden"}`}
          onKeyDown={(e) => e.key === "Escape" && setMenuOpen(false)}
        >
          <Link href={home} className="flex h-16 shrink-0 items-center gap-3 border-b border-border px-5" onClick={() => setMenuOpen(false)}>
            <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">
              ★
            </span>
            <span className="min-w-0">
              <span className="block text-base font-extrabold tracking-tight">StarPay</span>
              <span className="block truncate text-[10px] font-semibold uppercase tracking-wider text-foreground-muted">{l("Platform console", "Platformkonsol")}</span>
            </span>
          </Link>
          <Suspense fallback={null}>
            <Menu staff={staff} onNavigate={() => setMenuOpen(false)} />
          </Suspense>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 lg:px-8">
            <Button variant="secondary" size="sm" className="lg:hidden" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
              ☰ {l("Menu", "Menu")}
            </Button>
            <div className="hidden min-w-0 lg:block">
              <p className="truncate text-xs font-semibold text-foreground">{user?.name}</p>
              <p className="text-[11px] text-foreground-muted">{code(staff.role)}</p>
            </div>
            <div className="flex items-center gap-2">
              <LanguageToggle />
              <ThemeToggle />
              {leave}
            </div>
          </div>
          {problem === "offline" ? (
            <p role="status" className="border-b border-warning/40 bg-warning-subtle px-4 py-2 text-xs font-semibold text-warning-foreground lg:px-8">
              {l("No connection to StarPay. The figures may be out of date.", "Ingen forbindelse til StarPay. Tallene kan være forældede.")}
            </p>
          ) : null}
          <main id="main-content" tabIndex={-1} className="relative flex-1 overflow-y-auto focus:outline-none">
            <div key={pathname} className="sp-page mx-auto max-w-7xl space-y-5 p-4 sm:p-6 lg:p-8">
              {allowed ? (
                <Suspense fallback={<CardSkeleton count={3} className="h-28" />}>{children}</Suspense>
              ) : (
                <EmptyState
                  title={l("This page is not part of your role", "Denne side er ikke en del af din rolle")}
                  action={
                    <Link href={home} className="text-xs font-semibold text-accent hover:underline">
                      {l("Go to your start page", "Gå til din startside")}
                    </Link>
                  }
                />
              )}
            </div>
          </main>
        </div>
      </div>
    </StaffContext.Provider>
  );
}

function Menu({ staff, onNavigate }: { staff: Staff; onNavigate: () => void }) {
  const l = useLabels();
  const pathname = usePathname();
  const search = useSearchParams();
  const { data: counts } = useData<Record<string, number>>(staff.permissions.includes("tickets") ? "admin/support/counts" : null, 60_000);
  const groups = navigation.map((group) => ({ ...group, links: group.links.filter((link) => staff.permissions.includes(link.permission)) })).filter((group) => group.links.length > 0);
  const current = activeLink(groups.flatMap((group) => group.links), pathname, search);
  return (
    <nav aria-label={l("Main navigation", "Hovedmenu")} className="scroll-quiet flex-1 space-y-1 overflow-y-auto px-3 py-4">
      {groups.map((group) => {
        const inside = current !== null && group.links.includes(current);
        const links = group.links.map((link) => {
          const active = link === current;
          const count = link.badge ? counts?.[link.badge] : 0;
          return (
            <Link
              key={link.href}
              href={link.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs ${active ? "bg-accent font-semibold text-white" : "text-foreground-muted hover:bg-card-hover hover:text-foreground"}`}
            >
              {l(link.en, link.da)}
              {count ? <span className={`rounded-full px-1.5 text-[10px] font-bold ${active ? "bg-white/20" : "bg-accent-subtle text-accent"}`}>{count}</span> : null}
            </Link>
          );
        });
        if (group.links.length === 1) return <div key={group.id}>{links}</div>;
        return (
          // Keyed by whether it holds the current page, so navigating into a group opens it.
          <details key={`${group.id}:${inside}`} open={inside} className="group">
            <summary className="flex list-none items-center justify-between rounded-lg px-3 py-2 text-xs font-bold text-foreground hover:bg-card-hover">
              {l(group.en, group.da)}
              <span aria-hidden="true" className="text-foreground-subtle transition-transform group-open:rotate-90">
                ›
              </span>
            </summary>
            <div className="mb-2 ml-2 space-y-0.5 border-l border-border pl-2">{links}</div>
          </details>
        );
      })}
    </nav>
  );
}
