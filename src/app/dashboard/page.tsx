"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks";

function StatCard({
  label,
  value,
  sub,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  sub?: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border p-5 shadow-xs flex items-start gap-4 transition-all hover:shadow-sm ${
        accent
          ? "border-accent/40 bg-accent/5"
          : "border-border bg-card"
      }`}
    >
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
          accent ? "bg-accent text-white shadow-xs" : "bg-background-subtle text-foreground-muted border border-border"
        }`}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-medium text-foreground-muted mb-0.5">{label}</div>
        <div className="text-xl font-bold text-foreground leading-tight truncate">{value}</div>
        {sub && <div className="text-xs text-foreground-subtle mt-0.5 truncate">{sub}</div>}
      </div>
    </div>
  );
}

function InfoRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-3 border-b border-border last:border-0">
      <span className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
        {label}
      </span>
      <span className={`text-sm text-foreground ${mono ? "font-mono font-medium" : "font-semibold"}`}>
        {value || "—"}
      </span>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, session, isLoading, signOut } = useAuth();

  // Hard-enforce CVR: Google OAuth users without a CVR must complete onboarding first
  useEffect(() => {
    if (!isLoading && user && !user.cvr) {
      router.replace("/onboarding/cvr");
    }
  }, [user, isLoading, router]);

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <p className="text-xs font-medium text-foreground-muted">Loading merchant profile...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[60vh] px-4">
        <div className="max-w-md w-full rounded-2xl border border-border bg-card p-8 text-center space-y-4 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-warning-subtle text-warning">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-foreground">Authentication Required</h2>
          <p className="text-sm text-foreground-muted">
            Please sign in to access your Danish CVR records, transaction history, and settlement controls.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              href="/login"
              className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-accent/90 transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-card-hover transition-colors"
            >
              Create Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isCrypto = user.cvr === "00000000";
  const hasCvr = Boolean(user.cvr);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Onboarding Pending Alert: users are redirected to /onboarding/cvr before reaching here,
           but keep a soft fallback in case the redirect is delayed */}
      {!hasCvr && (
        <div className="rounded-2xl border border-warning/40 bg-gradient-to-r from-warning-subtle/80 to-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/20 text-warning text-lg">
              ⚠️
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">CVR Onboarding Required</h3>
              <p className="text-xs text-foreground-muted mt-0.5 max-w-xl">
                Your Google account is authenticated but no Danish CVR number is attached yet.
                You must link a CVR number to activate your merchant account.
              </p>
            </div>
          </div>
          <Link
            href="/onboarding/cvr"
            className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 transition-colors text-center shrink-0 shadow-xs"
          >
            Link CVR Now →
          </Link>
        </div>
      )}

      {/* Welcome Merchant Banner */}
      <div className="rounded-2xl border border-border bg-gradient-to-r from-accent/10 via-card to-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight">
              {user.companyName || user.name || "Merchant Dashboard"}
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                !hasCvr
                  ? "border-warning/40 bg-warning-subtle text-warning-foreground"
                  : isCrypto
                  ? "border-warning/40 bg-warning-subtle text-warning-foreground"
                  : "border-success/40 bg-success-subtle text-success-foreground"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  !hasCvr ? "bg-warning" : isCrypto ? "bg-warning" : "bg-success"
                }`}
              />
              {!hasCvr ? "Pending CVR Link" : isCrypto ? "Crypto-Only Merchant" : "Danish Virk Verified"}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-foreground-muted mt-1.5">
            Authenticated as <span className="font-semibold text-foreground">{user.email}</span>
            {user.role && <span className="ml-2 uppercase tracking-wider text-[10px] bg-background-subtle border border-border px-2 py-0.5 rounded font-mono font-medium text-foreground-muted">{user.role}</span>}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Link
            href="/dashboard/company"
            className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors shadow-xs"
          >
            Company Profile
          </Link>
          <Link
            href="/admin/whitelist"
            className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors shadow-xs"
          >
            Crypto Whitelist
          </Link>
          <button
            onClick={async () => {
              await signOut();
              router.push("/login");
            }}
            className="rounded-xl border border-error/30 bg-error-subtle px-4 py-2 text-xs font-semibold text-error hover:bg-error/20 transition-colors"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="CVR Registration"
          value={user.cvr || "Not Linked"}
          sub={hasCvr ? (isCrypto ? "Bypass Authorized" : "Erhvervsstyrelsen Virk") : "Action required"}
          accent={hasCvr && !isCrypto}
          icon={
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          }
        />

        <StatCard
          label="Security & Verification"
          value={user.emailVerified ? "Verified ✓" : "Pending OTP"}
          sub={user.emailVerified ? "Email confirmed" : "Verification link sent"}
          icon={
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
            </svg>
          }
        />

        <StatCard
          label="Payment Rails"
          value={isCrypto ? "Crypto Only" : "Card & Crypto"}
          sub={isCrypto ? "CVR 00000000 Whitelist" : "DKK & Global Settlements"}
          icon={
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          }
        />

        <StatCard
          label="Active Session"
          value={session?.id ? "Live Session" : "Active Cookie"}
          sub="PostgreSQL HTTP-only"
          icon={
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          }
        />
      </div>

      {/* Two Column Detail Cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Company Registration Card */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <svg className="h-5 w-5 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
              Registered Company Profile
            </h3>
            {hasCvr && (
              <span className="font-mono text-xs text-foreground bg-background-subtle border border-border px-2.5 py-1 rounded-lg">
                CVR {user.cvr}
              </span>
            )}
          </div>

          <div>
            <InfoRow label="Company Legal Name" value={user.companyName || (hasCvr ? "N/A" : "Pending Registration")} />
            <InfoRow
              label="Registered Address"
              value={
                user.addressStreet
                  ? `${user.addressStreet} ${user.addressNumber || ""}`.trim()
                  : isCrypto
                  ? "Global (Crypto Bypass Whitelist)"
                  : "N/A"
              }
            />
            <InfoRow label="Postal Code & City" value={user.postCode || user.city ? `${user.postCode || ""} ${user.city || ""}`.trim() : "N/A"} />
            <InfoRow label="Danish Virk Status" value={hasCvr ? (isCrypto ? "Crypto Whitelist Bypass" : "Normal (Active)") : "Not Linked"} />
          </div>
        </div>

        {/* Account Credentials Card */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <svg className="h-5 w-5 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              Account & Credentials
            </h3>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                user.emailVerified
                  ? "bg-success-subtle text-success-foreground border border-success/30"
                  : "bg-warning-subtle text-warning-foreground border border-warning/30"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${user.emailVerified ? "bg-success" : "bg-warning"}`} />
              {user.emailVerified ? "Verified" : "Pending OTP"}
            </span>
          </div>

          <div>
            <InfoRow label="Authorized Contact" value={user.name || "Merchant Admin"} />
            <InfoRow label="Registered Email" value={user.email} mono />
            <InfoRow label="User Role" value={user.role || "merchant"} />
            <InfoRow label="Authentication Engine" value="Better Auth + PostgreSQL Drizzle" />
          </div>
        </div>
      </div>

      {/* Feature Capabilities */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <h3 className="text-base font-bold text-foreground mb-4">Enterprise Merchant Capabilities</h3>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-background-subtle p-5 space-y-2 hover:border-accent/30 transition-colors">
            <div className="text-2xl">🏛️</div>
            <div className="font-bold text-sm text-foreground">Official Virk CVR Sync</div>
            <p className="text-xs text-foreground-muted leading-relaxed">
              Real-time API sync with Erhvervsstyrelsen registry ensuring 100% active corporate compliance.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-background-subtle p-5 space-y-2 hover:border-accent/30 transition-colors">
            <div className="text-2xl">⚡</div>
            <div className="font-bold text-sm text-foreground">Instant Crypto Onboarding</div>
            <p className="text-xs text-foreground-muted leading-relaxed">
              Approved crypto firms can register with CVR 00000000 bypass under administrative whitelist rules.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-background-subtle p-5 space-y-2 hover:border-accent/30 transition-colors">
            <div className="text-2xl">🛡️</div>
            <div className="font-bold text-sm text-foreground">One Account Per Company</div>
            <p className="text-xs text-foreground-muted leading-relaxed">
              Strict database-enforced unique CVR constraints prevent duplicate business registrations.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
