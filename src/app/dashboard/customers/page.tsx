"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, formatDkk, getErrorMessage, parseMoneyInput } from "@/utils/format";
import { useIsMobile } from "@/hooks/useMediaQuery";
import Pagination from "@/components/ui/Pagination";
import { useLatched } from "@/components/ui/presence";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import { Badge, Button, CardSkeleton, EmptyState, Field, Input, MoneyInput, Section, StatCard, TableSkeleton } from "@/components/ui/primitives";
import CustomerDrawer from "@/components/customers/CustomerDrawer";
import { useRefreshKey } from "@/components/dashboard/RefreshContext";
import { usePermissions } from "@/context/AuthContext";
import { useT } from "@/i18n";
import type { Customer, CustomerListResponse, LoyaltySettings } from "@/types/api";

export default function CustomersPage() {
  const { t } = useT();
  const can = usePermissions();
  const refreshKey = useRefreshKey();
  const isMobile = useIsMobile();
  const [data, setData] = useState<CustomerListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [reloadKey, setReloadKey] = useState(0);
  // undefined = closed, null = new customer, string = existing customer id
  const [drawer, setDrawer] = useState<string | null | undefined>(undefined);
  // undefined = closed, null = new customer. Stays rendered while the drawer slides out.
  const customerPanel = useLatched(drawer !== undefined, drawer);

  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);
  const [loyaltyKey, setLoyaltyKey] = useState(0);
  const [loyalty, setLoyalty] = useState<LoyaltySettings | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [rate, setRate] = useState("1");
  const [threshold, setThreshold] = useState("500");
  const rewardReady = (balance: number) => Boolean(loyalty?.enabled && balance >= loyalty.rewardThresholdPoints);
  const [reward, setReward] = useState("");
  const [savingLoyalty, setSavingLoyalty] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    api.customers
      .list({ search: query, page, limit: pageSize })
      .then((res) => active && setData(res.data))
      .catch((err: unknown) => active && setToast({ type: "error", message: getErrorMessage(err, t("Could not load customers.")) }))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [query, page, pageSize, reloadKey, refreshKey, t]);

  useEffect(() => {
    let active = true;
    api.loyalty
      .get()
      .then((res) => {
        if (!active) return;
        setLoyalty(res.data);
        setEnabled(res.data.enabled);
        setRate(String(res.data.pointsPerDkk).replace(".", ","));
        setThreshold(String(res.data.rewardThresholdPoints));
        setReward(res.data.rewardDescription);
        setLoyaltyError(null);
      })
      .catch((err: unknown) => {
        if (active) setLoyaltyError(getErrorMessage(err, t("Could not load the loyalty programme.")));
      });
    return () => {
      active = false;
    };
  }, [loyaltyKey, t]);

  const saveLoyalty = async (e: React.FormEvent) => {
    e.preventDefault();
    const pointsPerDkk = parseMoneyInput(rate);
    const rewardThresholdPoints = Number(threshold);
    if (pointsPerDkk === null || pointsPerDkk < 0 || pointsPerDkk > 100) {
      setToast({ type: "error", message: t("Points per DKK must be between 0 and 100.") });
      return;
    }
    if (!Number.isInteger(rewardThresholdPoints) || rewardThresholdPoints < 1) {
      setToast({ type: "error", message: t("The reward level must be a whole number of points.") });
      return;
    }
    setSavingLoyalty(true);
    try {
      const res = await api.loyalty.update({ enabled, pointsPerDkk, rewardThresholdPoints, rewardDescription: reward.trim() });
      setLoyalty(res.data);
      setToast({ type: "success", message: res.data.enabled ? t("Loyalty programme saved and active.") : t("Loyalty programme saved (switched off).") });
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not save the loyalty programme.")) });
    } finally {
      setSavingLoyalty(false);
    }
  };

  const onSaved = useCallback((c: Customer) => {
    setDrawer((d) => (d === null ? c.id : d));
    setReloadKey((k) => k + 1);
  }, []);

  const items = data?.items ?? [];
  const contact = (c: Customer) => [c.email, c.phone].filter(Boolean).join(" · ") || "—";
  const empty = (
    <EmptyState
      icon="👥"
      title={query ? t("No customers match your search") : t("No customers yet")}
      description={query ? t("Try a name, email, phone or customer number.") : t("Add customers here or sign them up at the till to start collecting points.")}
      action={!query && can.customers ? <Button onClick={() => setDrawer(null)}>{t("+ New customer")}</Button> : undefined}
    />
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t("Customers")} value={data?.pagination.total ?? "—"} loading={loading && !data} />
        <StatCard label={t("Loyalty programme")} value={loyalty ? (loyalty.enabled ? t("Active") : t("Off")) : "—"} loading={!loyalty && !loyaltyError} tone={loyalty?.enabled ? "success" : "default"} />
        <StatCard
          label={t("Earning rate")}
          value={loyalty ? t("{points} pt / DKK", { points: String(loyalty.pointsPerDkk).replace(".", ",") }) : "—"}
          loading={!loyalty && !loyaltyError}
          hint={loyalty?.rewardDescription ? t("Reward at {points} points: {reward}", { points: loyalty.rewardThresholdPoints, reward: loyalty.rewardDescription }) : undefined}
        />
      </div>

      <Section
        title={t("Customers")}
        description={t("Points are earned on live sales and taken back on refunds. Training sales never earn points.")}
        actions={
          <>
            <Input type="search" aria-label={t("Search customers")} placeholder={t("Name, email, phone or no.")} value={search} onChange={(e) => setSearch(e.target.value)} className="!w-56 !py-1.5" />
            {can.customers ? (
              <Button size="sm" onClick={() => setDrawer(null)}>
                {t("+ New customer")}
              </Button>
            ) : null}
          </>
        }
      >
        <div className="border-t border-border">
          {isMobile ? (
            loading && !data ? (
              <div className="p-4">
                <CardSkeleton count={4} className="h-16" />
              </div>
            ) : items.length === 0 ? (
              empty
            ) : (
              <ul className="divide-y divide-border">
                {items.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setDrawer(c.id)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-background-subtle">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-foreground">{c.name}</div>
                        <div className="truncate text-[11px] text-foreground-muted">{contact(c)}</div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-mono text-sm font-bold text-foreground">{t("{points} pt", { points: c.pointsBalance })}</div>
                        {rewardReady(c.pointsBalance) ? <Badge tone="success">{t("Reward available")}</Badge> : null}
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <caption className="sr-only">{t("Customers")}</caption>
                <thead>
                  <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                    <th scope="col" className="p-3.5">{t("No.")}</th>
                    <th scope="col" className="p-3.5">{t("Name")}</th>
                    <th scope="col" className="p-3.5">{t("Contact")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("Points")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("Visits")}</th>
                    <th scope="col" className="p-3.5 text-right">{t("Spent")}</th>
                    <th scope="col" className="p-3.5">{t("Last visit")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loading && !data ? (
                    <TableSkeleton rows={5} cols={7} />
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={7}>{empty}</td>
                    </tr>
                  ) : (
                    items.map((c) => (
                      <tr
                        key={c.id}
                        tabIndex={0}
                        onClick={() => setDrawer(c.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setDrawer(c.id);
                          }
                        }}
                        aria-label={t("Open customer {name}", { name: c.name })}
                        className="cursor-pointer hover:bg-background-subtle focus:bg-background-subtle focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                      >
                        <td className="p-3.5 font-mono text-foreground-muted">{c.customerNumber}</td>
                        <td className="p-3.5 font-semibold text-foreground">{c.name}</td>
                        <td className="p-3.5 text-foreground-muted">{contact(c)}</td>
                        <td className={`p-3.5 text-right font-mono font-bold ${c.pointsBalance < 0 ? "text-error" : "text-foreground"}`}>
                          {rewardReady(c.pointsBalance) ? (
                            <span className="mr-2 align-middle font-sans">
                              <Badge tone="success">{t("Reward available")}</Badge>
                            </span>
                          ) : null}
                          {c.pointsBalance}
                        </td>
                        <td className="p-3.5 text-right font-mono text-foreground-muted">{c.visitCount}</td>
                        <td className="p-3.5 text-right font-mono text-foreground-muted">{formatDkk(c.totalSpent)}</td>
                        <td className="p-3.5 text-foreground-muted">{c.lastVisitAt ? formatDateTime(c.lastVisitAt) : "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {data ? (
          <Pagination
            page={data.pagination.page}
            totalPages={data.pagination.totalPages}
            total={data.pagination.total}
            limit={pageSize}
            onPageChange={(p) => {
              setPage(p);
            }}
            onLimitChange={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        ) : null}
      </Section>

      <Section title={t("Loyalty programme")} description={t("Customers earn points on what they pay. When they reach the reward level, give the reward from their customer card.")}>
        {loyaltyError ? (
          <div role="alert" className="mx-5 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error-subtle p-3 text-xs text-error">
            <span>{loyaltyError}</span>
            <Button size="sm" variant="secondary" onClick={() => setLoyaltyKey((k) => k + 1)}>
              {t("Try again")}
            </Button>
          </div>
        ) : null}
        {/* Not editable until the saved rules are loaded, or saving would replace them with the defaults. */}
        <form onSubmit={saveLoyalty} className="p-5 pt-0 text-xs">
          <fieldset disabled={!loyalty || !can.shop} className="space-y-4">
          <label className="flex cursor-pointer items-center gap-2 font-semibold text-foreground">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="accent-accent" />
            {t("Loyalty programme is active")}
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t("Points per DKK paid")} hint={t("1 = one point per krone. Decimals allowed, e.g. 0,5.")}>
              <MoneyInput value={rate} onChange={(e) => setRate(e.target.value)} />
            </Field>
            <Field label={t("Reward level (points)")}>
              <Input inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
            </Field>
            <Field label={t("Reward")} hint={t("For example “Free coffee”. Ring the item up as a normal sale with a discount when you give it.")}>
              <Input value={reward} onChange={(e) => setReward(e.target.value)} maxLength={200} />
            </Field>
          </div>
          {can.shop ? (
            <Button type="submit" busy={savingLoyalty} busyLabel={t("Saving...")}>
              {t("Save loyalty programme")}
            </Button>
          ) : null}
          </fieldset>
        </form>
        <details className="mx-5 mb-5 rounded-xl border border-border bg-background-subtle p-4 text-xs text-foreground-muted">
          <summary className="cursor-pointer font-semibold text-foreground">{t("How loyalty works")}</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>{t("When a live sale is linked to a customer, they earn points on the amount paid (rounded down). Training sales never earn points.")}</li>
            <li>{t("A refund takes back the points for the refunded part of the sale.")}</li>
            <li>{t("When a customer reaches the reward level, the list shows “Reward available”. Open the customer and click Give reward: exactly the reward level is taken off their balance.")}</li>
            <li>{t("Ring the reward up at the till as a normal sale with a discount.")}</li>
            <li>{t("Corrections (add or remove points) need a reason and are kept in the customer's history and the activity log.")}</li>
          </ul>
        </details>
      </Section>

      {customerPanel.mounted ? (
        <CustomerDrawer key={`${customerPanel.session}-${customerPanel.value ?? "new"}`} open={customerPanel.open} customerId={customerPanel.value ?? null} loyalty={loyalty} onClose={() => setDrawer(undefined)} onSaved={onSaved} notify={setToast} />
      ) : null}
    </div>
  );
}
