"use client";

import React, { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { formatDate, formatDkk, getErrorMessage } from "@/utils/format";
import { printHtml } from "@/utils/print";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Badge, Button, EmptyState, Section, StatCard, TableSkeleton } from "@/components/ui/primitives";
import { useT } from "@/i18n";
import type { AdminBillingInvoice } from "@/types/api";

type Filter = "open" | "paid" | "all";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "paid", label: "Paid" },
  { value: "all", label: "All" },
];

/** StarPay admin: subscription invoices of every merchant; mark bank transfers as received. */
export default function AdminInvoicesPage() {
  const { t } = useT();
  const [filter, setFilter] = useState<Filter>("open");
  const [items, setItems] = useState<AdminBillingInvoice[] | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [target, setTarget] = useState<AdminBillingInvoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.billing
      .adminInvoices(filter)
      .then((res) => active && setItems(res.data))
      .catch((err: unknown) => {
        if (!active) return;
        setItems([]);
        setToast({ type: "error", message: getErrorMessage(err, t("Could not load invoices.")) });
      });
    return () => {
      active = false;
    };
  }, [filter, reloadKey, t]);

  const summary = useMemo(() => {
    const open = (items ?? []).filter((i) => i.status === "open");
    return {
      open: open.length,
      overdue: open.filter((i) => i.overdue).length,
      outstanding: open.reduce((sum, i) => sum + i.gross, 0),
    };
  }, [items]);

  const changeFilter = (f: Filter) => {
    if (f === filter) return;
    setItems(null);
    setFilter(f);
  };

  const openInvoice = async (inv: AdminBillingInvoice) => {
    setOpening(inv.id);
    try {
      await printHtml(await api.billing.adminInvoiceHtml(inv.id), `Faktura ${inv.invoiceNumber}`);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not open the invoice.")) });
    } finally {
      setOpening(null);
    }
  };

  const confirmPaid = async () => {
    if (!target) return;
    setBusy(true);
    try {
      await api.billing.adminMarkPaid(target.id);
      setToast({ type: "success", message: t("Invoice {number} is marked as paid.", { number: target.invoiceNumber }) });
      setTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not mark the invoice as paid.")) });
    } finally {
      setBusy(false);
    }
  };

  const statusBadge = (inv: AdminBillingInvoice) =>
    inv.status === "paid" ? (
      <Badge tone="success">{t("Paid")}</Badge>
    ) : inv.status === "void" ? (
      <Badge tone="neutral">{t("Void")}</Badge>
    ) : inv.overdue ? (
      <Badge tone="error">{t("Overdue")}</Badge>
    ) : (
      <Badge tone="info">{t("Open")}</Badge>
    );

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {filter !== "paid" ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label={t("Open invoices")} value={summary.open} loading={!items} />
          <StatCard label={t("Overdue")} value={summary.overdue} loading={!items} tone={summary.overdue ? "error" : "default"} />
          <StatCard label={t("Outstanding incl. VAT")} value={formatDkk(summary.outstanding)} loading={!items} />
        </div>
      ) : null}

      <Section
        title={t("Subscription invoices")}
        description={t("Mark an invoice as paid when the bank transfer has arrived. The merchant's subscription becomes active again straight away.")}
        actions={
          <div role="group" aria-label={t("Filter invoices")} className="inline-flex rounded-lg border border-border p-0.5">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => changeFilter(f.value)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${filter === f.value ? "bg-accent text-accent-foreground" : "text-foreground-muted hover:text-foreground"}`}
              >
                {t(f.label)}
              </button>
            ))}
          </div>
        }
      >
        <div className="overflow-x-auto border-t border-border">
          <table className="w-full border-collapse text-left text-xs">
            <caption className="sr-only">{t("Subscription invoices")}</caption>
            <thead>
              <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                <th scope="col" className="p-3.5">{t("Invoice")}</th>
                <th scope="col" className="p-3.5">{t("Merchant")}</th>
                <th scope="col" className="p-3.5">{t("Period")}</th>
                <th scope="col" className="p-3.5 text-right">{t("Amount incl. VAT")}</th>
                <th scope="col" className="p-3.5">{t("Due")}</th>
                <th scope="col" className="p-3.5">{t("Status")}</th>
                <th scope="col" className="p-3.5 text-right">{t("Actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!items ? (
                <TableSkeleton rows={5} cols={7} />
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <EmptyState
                      icon="🧾"
                      title={filter === "open" ? t("No open invoices") : t("No invoices")}
                      description={filter === "open" ? t("Every issued invoice has been paid.") : undefined}
                    />
                  </td>
                </tr>
              ) : (
                items.map((inv) => (
                  <tr key={inv.id} className="hover:bg-background-subtle">
                    <td className="p-3.5 font-mono font-semibold text-foreground">{inv.invoiceNumber}</td>
                    <td className="p-3.5">
                      <div className="font-semibold text-foreground">{inv.companyName || "—"}</div>
                      <div className="text-[11px] text-foreground-muted">{inv.merchantEmail}</div>
                    </td>
                    <td className="p-3.5 text-foreground-muted">
                      {formatDate(inv.periodStart)} – {formatDate(inv.periodEnd)}
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-foreground">{formatDkk(inv.gross)}</td>
                    <td className={`p-3.5 ${inv.overdue ? "font-semibold text-error" : "text-foreground-muted"}`}>
                      {inv.status === "paid" && inv.paidAt ? t("Paid {date}", { date: formatDate(inv.paidAt) }) : formatDate(inv.dueAt)}
                    </td>
                    <td className="p-3.5">{statusBadge(inv)}</td>
                    <td className="p-3.5 text-right">
                      <div className="inline-flex gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          busy={opening === inv.id}
                          onClick={() => openInvoice(inv)}
                          aria-label={t("Open invoice {number}", { number: inv.invoiceNumber })}
                        >
                          {t("Open")}
                        </Button>
                        {inv.status === "open" ? (
                          <Button size="sm" onClick={() => setTarget(inv)}>
                            {t("Mark paid")}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Section>

      <ConfirmDialog
        open={Boolean(target)}
        title={t("Mark invoice {number} as paid?", { number: target?.invoiceNumber ?? "" })}
        description={
          target
            ? t("Only do this when {amount} from {company} has arrived in the bank account. This is recorded in the audit log with your name.", {
                amount: formatDkk(target.gross),
                company: target.companyName || target.merchantEmail,
              })
            : ""
        }
        confirmLabel={t("Mark paid")}
        isBusy={busy}
        onClose={() => setTarget(null)}
        onConfirm={confirmPaid}
      />
    </div>
  );
}
