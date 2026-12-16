"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate, formatDkk, getErrorMessage } from "@/utils/format";
import { printHtml } from "@/utils/print";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Badge, Button, CardSkeleton, EmptyState, Section, Skeleton } from "@/components/ui/primitives";
import { useT } from "@/i18n";
import type { BillingInterval, BillingInvoice, BillingOverview, BillingPlan, PlanLimits, SubscriptionStatus } from "@/types/api";

const STATUS: Record<SubscriptionStatus, { tone: "success" | "info" | "warning" | "error" | "neutral"; label: string }> = {
  trialing: { tone: "info", label: "Free trial" },
  active: { tone: "success", label: "Active" },
  past_due: { tone: "error", label: "Payment overdue" },
  canceled: { tone: "neutral", label: "Canceled" },
  expired: { tone: "warning", label: "Trial ended" },
};

const LIMIT_LABELS: Record<keyof PlanLimits, string> = {
  registers: "Registers",
  branches: "Branches",
  staff: "Staff accounts",
  teamMembers: "Team members",
};

const daysUntil = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)) : 0);

export default function BillingPage() {
  const { t } = useT();
  const [data, setData] = useState<BillingOverview | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, setPending] = useState<BillingPlan | null>(null);
  const [chosenInterval, setChosenInterval] = useState<BillingInterval | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [openingInvoice, setOpeningInvoice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.billing
      .overview()
      .then((res) => active && setData(res.data))
      .catch((err: unknown) => active && setToast({ type: "error", message: getErrorMessage(err, t("Could not load billing.")) }));
    return () => {
      active = false;
    };
  }, [reloadKey, t]);

  const reload = () => setReloadKey((k) => k + 1);
  const sub = data?.subscription;
  const isPaidActive = sub?.status === "active";
  // Past due still means "on a plan" (just with growth blocked until the invoice is paid).
  const onPlan = isPaidActive || sub?.status === "past_due";

  // A paid year cannot turn into a monthly plan before it ends.
  const paidYear = isPaidActive && sub?.billingInterval === "year";
  const sellsYearly = (data?.plans ?? []).some((p) => p.yearlyPrice !== null);
  const interval: BillingInterval = paidYear ? "year" : (chosenInterval ?? "month");
  const priceOf = (p: BillingPlan) => (interval === "year" ? p.yearlyPrice : p.price);
  /** What the next invoice comes to, with the registers above the included number. */
  const chargeInclVat = (p: BillingPlan) => {
    const extra = p.extraRegisterPrice && p.limits.registers !== null && data ? Math.max(0, data.usage.registers - p.limits.registers) * p.extraRegisterPrice : 0;
    const withVat = p.price ? p.priceInclVat / p.price : 1;
    return (interval === "year" ? (p.yearlyPriceInclVat ?? 0) : p.priceInclVat) + extra * withVat * (interval === "year" ? 12 : 1);
  };

  const choosePlan = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await api.billing.choosePlan(pending.code, interval);
      setToast({ type: "success", message: t("You are now on the {plan} plan.", { plan: pending.name }) });
      setPending(null);
      reload();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not change the plan.")) });
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      await api.billing.cancel();
      setToast({ type: "success", message: isPaidActive ? t("Your subscription ends at the end of the paid period.") : t("Your trial was canceled.") });
      setConfirmCancel(false);
      reload();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not cancel the subscription.")) });
    } finally {
      setBusy(false);
    }
  };

  const resume = async () => {
    setBusy(true);
    try {
      await api.billing.resume();
      setToast({ type: "success", message: t("Your subscription continues.") });
      reload();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not keep the subscription.")) });
    } finally {
      setBusy(false);
    }
  };

  const openInvoice = async (inv: BillingInvoice) => {
    setOpeningInvoice(inv.id);
    try {
      await printHtml(await api.billing.invoiceHtml(inv.id), `Faktura ${inv.invoiceNumber}`);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not open the invoice.")) });
    } finally {
      setOpeningInvoice(null);
    }
  };

  const statusLine = () => {
    if (!sub) return null;
    switch (sub.status) {
      case "trialing":
        return t("Free trial with every feature: {days} days left (until {date}).", { days: daysUntil(sub.trialEndsAt), date: formatDate(sub.trialEndsAt) });
      case "active":
        return sub.cancelAtPeriodEnd
          ? t("Ends on {date}. You can keep the subscription until then.", { date: formatDate(sub.currentPeriodEnd) })
          : t("Renews on {date}.", { date: formatDate(sub.currentPeriodEnd) });
      case "past_due":
        return t("An invoice is overdue. Your tills keep selling, but you cannot add registers, branches, staff or team members until it is paid.");
      case "expired":
        return t("Your trial has ended. Your tills keep selling; choose a plan to add registers, branches, staff or team members again.");
      case "canceled":
        return t("Your subscription has ended. Your tills keep selling; choose a plan to grow again.");
      default:
        return null;
    }
  };

  const planAction = (p: BillingPlan) => {
    if (!sub) return null;
    const samePlan = onPlan && sub.plan === p.code;
    if (samePlan && sub.billingInterval === interval) return <Badge tone="success">{t("Current plan")}</Badge>;
    if (priceOf(p) === null) return <p className="text-xs text-foreground-muted">{t("Only sold by the month")}</p>;
    const currentPrice = data?.plans.find((x) => x.code === sub.plan)?.price ?? 0;
    const label = samePlan ? t("Switch to yearly") : onPlan ? (p.price > currentPrice ? t("Upgrade") : t("Downgrade")) : t("Choose {plan}", { plan: p.name });
    return (
      <Button size="sm" variant={onPlan && p.price < currentPrice ? "secondary" : "primary"} disabled={sub.status === "past_due"} onClick={() => setPending(p)}>
        {label}
      </Button>
    );
  };

  const confirmText = () => {
    if (!pending || !sub || !data) return "";
    const currentPrice = data.plans.find((x) => x.code === sub.plan)?.price ?? 0;
    const amount = formatDkk(chargeInclVat(pending));
    if (!isPaidActive) {
      return interval === "year"
        ? t("A yearly invoice of {amount} incl. VAT is issued today, and the plan starts now.", { amount })
        : t("A monthly invoice of {amount} incl. VAT is issued today, and the plan starts now.", { amount });
    }
    if (interval !== sub.billingInterval) return t("The year starts now. A yearly invoice of {amount} incl. VAT is issued today, less the part of this month you have already paid for.", { amount });
    if (pending.price > currentPrice) return t("The upgrade starts now. You pay the price difference for the days left in this period; the next renewal is at the new price.");
    return t("The downgrade starts now. There is no refund for the rest of this period; the next renewal is at the lower price.");
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <Section
        title={t("Your subscription")}
        actions={
          sub ? (
            sub.status === "active" && sub.cancelAtPeriodEnd ? (
              <Button variant="secondary" size="sm" busy={busy} onClick={resume}>
                {t("Keep subscription")}
              </Button>
            ) : sub.status === "active" || sub.status === "trialing" ? (
              <Button variant="ghost" size="sm" onClick={() => setConfirmCancel(true)}>
                {t("Cancel subscription")}
              </Button>
            ) : null
          ) : null
        }
      >
        <div className="space-y-4 p-5 pt-0 text-xs">
          {!data ? (
            <Skeleton className="h-12 w-full" />
          ) : (
            <div className={`rounded-xl border p-4 ${sub?.status === "past_due" ? "border-error/30 bg-error-subtle" : sub?.status === "expired" || sub?.status === "canceled" ? "border-warning/40 bg-warning-subtle" : "border-border bg-background-subtle"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-extrabold text-foreground">{sub?.status === "trialing" ? t("Trial (all features)") : sub?.planName}</span>
                {sub ? <Badge tone={STATUS[sub.status].tone}>{t(STATUS[sub.status].label)}</Badge> : null}
              </div>
              <p data-testid="subscription-status" className="mt-1 text-foreground-muted">
                {statusLine()}
              </p>
            </div>
          )}

          <div>
            <h3 className="mb-2 font-bold text-foreground">{t("Usage")}</h3>
            {!data ? (
              <CardSkeleton count={1} className="h-16" />
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(Object.keys(LIMIT_LABELS) as (keyof PlanLimits)[]).map((k) => {
                  const used = data.usage[k];
                  const limit = data.limits[k];
                  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
                  return (
                    <li key={k} className="rounded-xl border border-border p-3">
                      <div className="flex items-baseline justify-between">
                        <span className="font-semibold text-foreground">{t(LIMIT_LABELS[k])}</span>
                        <span className="font-mono text-foreground-muted">
                          {used} / {limit === null ? t("unlimited") : limit}
                        </span>
                      </div>
                      {limit !== null ? (
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border" role="progressbar" aria-label={t(LIMIT_LABELS[k])} aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit}>
                          <div className={`h-full rounded-full ${pct >= 100 ? "bg-error" : pct >= 80 ? "bg-warning" : "bg-accent"}`} style={{ width: `${pct}%` }} />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </Section>

      <Section title={t("Plans")} description={t("All plans include sales, receipts, refunds, SAF-T, Z-reports, inventory and loyalty.")}>
        {sellsYearly ? (
          <div role="group" aria-label={t("Billing period")} className="mx-5 mb-4 inline-flex rounded-lg border border-border p-0.5">
            {(["month", "year"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={interval === value}
                disabled={paidYear && value === "month"}
                onClick={() => setChosenInterval(value)}
                className={`rounded-md px-3 py-1 text-xs font-semibold disabled:opacity-50 ${interval === value ? "bg-accent text-accent-foreground" : "text-foreground-muted hover:text-foreground"}`}
              >
                {value === "month" ? t("Monthly") : t("Yearly")}
              </button>
            ))}
          </div>
        ) : null}
        <div className="grid gap-4 p-5 pt-0 md:grid-cols-3">
          {(data?.plans ?? []).map((p) => (
            <div key={p.code} className={`flex flex-col rounded-2xl border p-5 ${onPlan && sub?.plan === p.code ? "border-accent ring-2 ring-accent/30" : "border-border"}`}>
              <h3 className="text-base font-extrabold text-foreground">{p.name}</h3>
              <p className="mt-1 font-mono text-2xl font-extrabold text-foreground">{formatDkk(priceOf(p))}</p>
              <p className="text-[11px] text-foreground-muted">
                {interval === "year" ? t("excl. VAT per year ({amount} incl. VAT)", { amount: formatDkk(p.yearlyPriceInclVat) }) : t("excl. VAT per month ({amount} incl. VAT)", { amount: formatDkk(p.priceInclVat) })}
              </p>
              <ul className="my-4 flex-1 space-y-1 text-xs text-foreground">
                {(Object.keys(LIMIT_LABELS) as (keyof PlanLimits)[]).map((k) => (
                  <li key={k}>
                    <span className="font-mono font-bold">{p.limits[k] === null ? t("Unlimited") : p.limits[k]}</span> {t(LIMIT_LABELS[k]).toLowerCase()}
                  </li>
                ))}
                {p.extraRegisterPrice ? <li>{t("Extra register: {amount} per month", { amount: formatDkk(p.extraRegisterPrice) })}</li> : null}
                {(p.features ?? []).map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <div>{planAction(p)}</div>
            </div>
          ))}
          {!data ? <CardSkeleton count={1} className="h-56" /> : null}
        </div>
      </Section>

      <Section
        title={t("Invoices")}
        description={
          data?.provider.simulated
            ? t("Test mode: invoices are marked paid automatically and no money moves.")
            : t("Invoices are paid by bank transfer within the payment terms shown on each invoice.")
        }
      >
        <div className="overflow-x-auto border-t border-border">
          {data && data.invoices.length === 0 ? (
            <EmptyState icon="🧾" title={t("No invoices yet")} description={t("Your first invoice is issued when you choose a plan.")} />
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">{t("Invoices")}</caption>
              <thead>
                <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                  <th scope="col" className="p-3.5">{t("Invoice")}</th>
                  <th scope="col" className="p-3.5">{t("Date")}</th>
                  <th scope="col" className="p-3.5">{t("Description")}</th>
                  <th scope="col" className="p-3.5 text-right">{t("Amount incl. VAT")}</th>
                  <th scope="col" className="p-3.5">{t("Status")}</th>
                  <th scope="col" className="p-3.5 text-right">
                    <span className="sr-only">{t("Actions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(data?.invoices ?? []).map((inv) => (
                  <tr key={inv.id}>
                    <td className="p-3.5 font-mono font-bold text-foreground">{inv.invoiceNumber}</td>
                    <td className="p-3.5 text-foreground-muted">{formatDate(inv.issuedAt)}</td>
                    <td className="p-3.5 text-foreground">{inv.description}</td>
                    <td className="p-3.5 text-right font-mono font-bold text-foreground">{formatDkk(inv.gross)}</td>
                    <td className="p-3.5">
                      {inv.status === "paid" ? (
                        <Badge tone="success">{t("Paid")}</Badge>
                      ) : inv.overdue ? (
                        <Badge tone="error">{t("Overdue")}</Badge>
                      ) : inv.status === "void" ? (
                        <Badge tone="neutral">{t("Void")}</Badge>
                      ) : (
                        <Badge tone="warning">{t("Due {date}", { date: formatDate(inv.dueAt) })}</Badge>
                      )}
                    </td>
                    <td className="p-3.5 text-right">
                      <Button size="sm" variant="secondary" busy={openingInvoice === inv.id} onClick={() => openInvoice(inv)} aria-label={t("Open invoice {number}", { number: inv.invoiceNumber })}>
                        {t("View")}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Section>

      <ConfirmDialog
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        onConfirm={choosePlan}
        title={pending ? t("Switch to {plan}?", { plan: pending.name }) : ""}
        description={confirmText()}
        confirmLabel={t("Confirm")}
        isBusy={busy}
      />
      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        onConfirm={cancel}
        title={t("Cancel your subscription?")}
        description={
          isPaidActive
            ? t("It stays active until {date}. After that your tills keep selling, but you cannot add registers, branches, staff or team members.", { date: formatDate(sub?.currentPeriodEnd ?? null) })
            : t("Your trial ends now. Your tills keep selling, but you cannot add registers, branches, staff or team members.")
        }
        confirmLabel={t("Cancel subscription")}
        destructive
        isBusy={busy}
      />
    </div>
  );
}
