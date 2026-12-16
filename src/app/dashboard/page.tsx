"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePermissions } from "@/context/AuthContext";
import { useAuth } from "@/hooks";
import { api } from "@/lib/api";
import { DEMO_TOOLS_ENABLED } from "@/lib/features";
import { formatDateTime, formatDkk, getErrorMessage } from "@/utils/format";
import { createLoader } from "@/utils/loadEach";
import { TransactionStatusBadge } from "@/components/ui/primitives";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import PerformanceOverviewChart from "@/components/dashboard/PerformanceOverviewChart";
import type {
  CashDrawerShift,
  ProductListResponse,
  RegisterSyncStatus,
  TransactionListResponse,
} from "@/types/api";

import { useRefreshKey } from "@/components/dashboard/RefreshContext";
import { useT } from "@/i18n";
function StatCard({
  label,
  value,
  sub,
  href,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  sub?: string;
  href?: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  const card = (
    <div
      className={`rounded-2xl border p-5 shadow-xs flex items-start gap-4 transition-all hover:shadow-sm ${
        accent ? "border-accent/40 bg-accent/5" : "border-border bg-card"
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

  return href ? <Link href={href}>{card}</Link> : card;
}

function InfoRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-3 border-b border-border last:border-0">
      <span className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">{label}</span>
      <span className={`text-sm text-foreground ${mono ? "font-mono font-medium" : "font-semibold"}`}>
        {value || "—"}
      </span>
    </div>
  );
}

export default function DashboardPage() {
  const { t } = useT();
  const refreshKey = useRefreshKey();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const can = usePermissions();

  const [catalog, setCatalog] = useState<ProductListResponse | null>(null);
  const [txData, setTxData] = useState<TransactionListResponse | null>(null);
  const [regStatus, setRegStatus] = useState<RegisterSyncStatus | null>(null);
  const [shifts, setShifts] = useState<CashDrawerShift[]>([]);
  const [loadingOps, setLoadingOps] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    if (!isLoading && user && !user.cvr) {
      router.replace("/onboarding/cvr");
    }
  }, [user, isLoading, router]);

  const fetchMetrics = useCallback(
    (isActive: () => boolean) => {
      const load = createLoader(isActive, (err) => setToast({ type: "error", message: getErrorMessage(err, t("Some overview metrics could not be loaded.")) }));
      return Promise.all([
        load(api.products.list({ limit: 5 }), (res) => setCatalog(res.data)),
        load(api.transactions.list({ limit: 5 }), (res) => setTxData(res.data)),
        load(api.registers.syncStatus(), (res) => setRegStatus(res.data)),
        load(api.shifts.list(), (res) => setShifts(res.data || [])),
      ]);
    },
    [t]
  );

  useEffect(() => {
    if (!user?.cvr) return;
    let active = true;
    fetchMetrics(() => active).finally(() => {
      if (active) setLoadingOps(false);
    });
    return () => {
      active = false;
    };
  }, [user?.cvr, refreshKey, fetchMetrics]);

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await api.products.seedDemo();
      setToast({
        type: "success",
        message: t("Demo categories, products, registers, staff & sample transactions seeded."),
      });
      await fetchMetrics(() => true);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Demo seed failed.")) });
    } finally {
      setSeeding(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <p className="text-xs font-medium text-foreground-muted">{t("Loading merchant profile...")}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[60vh] px-4">
        <div className="max-w-md w-full rounded-2xl border border-border bg-card p-8 text-center space-y-4 shadow-sm">
          <h2 className="text-xl font-bold text-foreground">{t("Authentication Required")}</h2>
          <p className="text-sm text-foreground-muted">
            {t("Please sign in to access your Danish CVR records, catalog, POS terminals, and SAF-T reports.")}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link href="/login" className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white shadow-xs">
              {t("Sign In")}
            </Link>
            <Link href="/signup" className="rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground">
              {t("Create Account")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isCrypto = user.cvr === "00000000";
  const hasCvr = Boolean(user.cvr);
  // Entering a CVR number is not proof of owning the company: only the code sent to its Virk email is.
  const cvrVerified = Boolean(user.cvrVerifiedAt);
  const openShiftsCount = shifts.filter((s) => !s.endTime).length;
  const activeProductsCount = catalog?.summary.totalActiveItems ?? 0;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Welcome Merchant Banner */}
      <div className="rounded-2xl border border-border bg-gradient-to-r from-accent/10 via-card to-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight">
              {user.companyName || user.name || t("Merchant Dashboard")}
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                !cvrVerified || isCrypto
                  ? "border-warning/40 bg-warning-subtle text-warning-foreground"
                  : "border-success/40 bg-success-subtle text-success-foreground"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${!cvrVerified || isCrypto ? "bg-warning" : "bg-success"}`} />
              {!hasCvr ? t("Pending CVR Link") : isCrypto ? t("International Merchant") : cvrVerified ? t("Danish Virk Verified") : t("CVR not verified yet")}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-foreground-muted mt-1.5">
            {t("Authenticated as")} <span className="font-semibold text-foreground">{user.email}</span>
            {user.role && (
              <span className="ml-2 uppercase tracking-wider text-[10px] bg-background-subtle border border-border px-2 py-0.5 rounded font-mono font-medium text-foreground-muted">
                {user.role === "team" ? t(user.teamRole ?? "team") : t(user.role)}
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {DEMO_TOOLS_ENABLED && can.catalog && activeProductsCount === 0 && !loadingOps && (
            <button
              type="button"
              onClick={handleSeedDemo}
              disabled={seeding}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 transition-colors shadow-xs disabled:opacity-50"
            >
              {seeding ? t("Seeding...") : t("Seed Demo POS Data")}
            </button>
          )}
          <Link
            href="/dashboard/products"
            className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors shadow-xs"
          >
            {t("Open Quick Catalog")}
          </Link>
        </div>
      </div>

      {/* Live Operations KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={t("Active Catalog Items")}
          value={String(activeProductsCount)}
          sub={
            catalog
              ? t("{starred}/{limit} quick-keys • Avg {margin}% margin", { starred: catalog.summary.starredCount, limit: catalog.summary.quickKeyLimit, margin: catalog.summary.avgGrossMargin })
              : t("Loading catalog...")
          }
          href="/dashboard/products"
          accent
          icon={
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
          }
        />

        <StatCard
          label={t("Gross Sales Volume")}
          value={txData ? formatDkk(txData.summary.totalGrossAmount) : "—"}
          sub={txData ? t("{count} receipts • {vat} VAT", { count: txData.summary.transactionCount, vat: formatDkk(txData.summary.totalVatAmount) }) : t("Loading sales...")}
          href="/dashboard/payments"
          icon={
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
            </svg>
          }
        />

        <StatCard
          label={t("Register Sync Rate")}
          value={regStatus ? `${regStatus.syncRatePct}%` : "—"}
          sub={
            regStatus
              ? t("{synced}/{total} terminals • v{version}", { synced: regStatus.syncedRegisters, total: regStatus.totalRegisters, version: regStatus.latestCatalogVersion })
              : t("Checking terminals...")
          }
          href="/dashboard/operations"
          icon={
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          }
        />

        <StatCard
          label={t("Cash Drawer Shifts")}
          value={t("{count} open", { count: openShiftsCount })}
          sub={t("{length} total recorded shifts", { length: shifts.length })}
          href="/dashboard/operations"
          icon={
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />
      </div>

      {/* Performance Overview Chart */}
      <PerformanceOverviewChart refreshKey={refreshKey} />

      {/* Live Feed: Recent Receipts & Category Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-base font-bold text-foreground">{t("Recent POS Receipts")}</h3>
            <Link href="/dashboard/payments" className="text-xs font-semibold text-accent hover:underline">
              {t("View All →")}
            </Link>
          </div>
          {txData && txData.items.length > 0 ? (
            <div className="divide-y divide-border">
              {txData.items.slice(0, 5).map((tx) => (
                <div key={tx.id} className="flex items-center justify-between py-3 text-xs">
                  <div>
                    <div className="font-bold text-foreground font-mono">{t("Receipt #")}{tx.receiptNumber}</div>
                    <div className="text-foreground-muted">{formatDateTime(tx.transactionDatetime)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold text-foreground">{formatDkk(tx.grossAmount)}</div>
                    <TransactionStatusBadge status={tx.status} isTraining={tx.isTraining} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-foreground-muted py-4">{t("No POS transactions recorded yet.")}</p>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h3 className="text-base font-bold text-foreground">{t("Catalog Categories")}</h3>
            <Link href="/dashboard/categories" className="text-xs font-semibold text-accent hover:underline">
              {t("Manage Categories →")}
            </Link>
          </div>
          {catalog && catalog.categoryCounts.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {catalog.categoryCounts.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/dashboard/products?categoryId=${cat.id}`}
                  className="flex items-center justify-between rounded-xl border border-border bg-background-subtle px-4 py-3 text-xs hover:border-accent/40 transition-colors"
                >
                  <span className="font-semibold text-foreground truncate">{cat.name}</span>
                  <span className="rounded-lg bg-card border border-border px-2 py-0.5 font-mono font-bold text-foreground-muted">
                    {cat.count}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-xs text-foreground-muted py-4">{t("No product categories created yet.")}</p>
          )}
        </div>
      </div>

      {/* Company & Account Cards */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <h3 className="text-base font-bold text-foreground">{t("Registered Company Profile")}</h3>
            {hasCvr && (
              <span className="font-mono text-xs text-foreground bg-background-subtle border border-border px-2.5 py-1 rounded-lg">
                CVR {user.cvr}
              </span>
            )}
          </div>
          <div>
            <InfoRow label={t("Company Legal Name")} value={user.companyName || (hasCvr ? "N/A" : t("Pending Registration"))} />
            <InfoRow
              label={t("Registered Address")}
              value={
                user.addressStreet
                  ? `${user.addressStreet} ${user.addressNumber || ""}`.trim()
                  : isCrypto
                  ? t("International (approved without CVR)") : "N/A"
              }
            />
            <InfoRow
              label={t("Postal Code & City")}
              value={user.postCode || user.city ? `${user.postCode || ""} ${user.city || ""}`.trim() : "N/A"}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-border">
            <h3 className="text-base font-bold text-foreground">{t("Account & Compliance Quick Links")}</h3>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                user.emailVerified ? "bg-success-subtle text-success-foreground border-success/30" : "bg-warning-subtle text-warning-foreground border-warning/40"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${user.emailVerified ? "bg-success" : "bg-warning"}`} />
              {user.emailVerified ? t("Verified") : t("Pending OTP")}
            </span>
          </div>
          <div>
            <InfoRow label={t("Authorized Contact")} value={user.name || t("Merchant Admin")} />
            <InfoRow label={t("Registered Email")} value={user.email} mono />
            <div className="pt-3 flex flex-wrap gap-2">
              <Link
                href="/dashboard/compliance"
                className="rounded-xl border border-border bg-background-subtle px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover"
              >
                {t("SAF-T Exports & Journal →")}
              </Link>
              <Link
                href="/dashboard/staff"
                className="rounded-xl border border-border bg-background-subtle px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover"
              >
                {t("Staff PIN Accounts →")}
              </Link>
              <Link
                href="/dashboard/accounting"
                className="rounded-xl border border-border bg-background-subtle px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover"
              >
                {t("VAT & Revenue Accounts →")}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
