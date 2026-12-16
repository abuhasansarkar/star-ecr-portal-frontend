"use client";

import React, { useEffect, useRef, useState } from "react";
import { api, createClientTransactionId } from "@/lib/api";
import { formatDateTime, formatDkk, getErrorMessage, parseMoneyInput } from "@/utils/format";
import { printHtml } from "@/utils/print";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { Button, Input, Select, TransactionStatusBadge } from "@/components/ui/primitives";
import type { ToastMessage } from "@/components/ui/ToastBanner";
import { usePermissions } from "@/context/AuthContext";
import { useT } from "@/i18n";
import type { Customer, PaymentMethod, PosTransaction } from "@/types/api";

export interface ReceiptDrawerProps {
  /** False while the panel slides out (the page keeps it rendered until then). Default true. */
  open?: boolean;
  tx: PosTransaction;
  methods: PaymentMethod[];
  onClose: () => void;
  /** Opens another receipt (the original of a refund, or one of its refunds). */
  onOpenReceipt: (id: string) => void;
  /** Called after a refund receipt was created, so the ledger can reload. */
  onRefunded: () => void | Promise<void>;
  notify: (toast: ToastMessage) => void;
}

/**
 * One receipt: totals, lines, payments, customer copies (print/email) and partial or full refunds.
 * Render it with key={tx.id} so the refund form starts empty for every receipt.
 */
export default function ReceiptDrawer({ open = true, tx, methods, onClose, onOpenReceipt, onRefunded, notify }: ReceiptDrawerProps) {
  const { t } = useT();
  const can = usePermissions();
  const [refundReason, setRefundReason] = useState(() => t("Customer return"));
  const [refundBusy, setRefundBusy] = useState(false);
  // Units to return per original line id, and how the money goes back ("" = as paid).
  const [refundQty, setRefundQty] = useState<Record<string, string>>({});
  const [refundMethodCode, setRefundMethodCode] = useState("");
  const [receiptEmail, setReceiptEmail] = useState("");
  const [printing, setPrinting] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const [restock, setRestock] = useState(true);
  // Same refund sent again (after a timeout) = same key, so the server never pays it out twice.
  const refundKey = useRef<{ what: string; key: string } | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);

  useEffect(() => {
    if (!tx.customerId) return;
    let active = true;
    api.customers
      .get(tx.customerId)
      .then((res) => active && setCustomer(res.data))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [tx.customerId]);

  const handlePrint = async () => {
    setPrinting(true);
    try {
      await printHtml(await api.transactions.receiptHtml(tx.id), `Receipt ${tx.receiptNumber}`);
    } catch (err: unknown) {
      notify({ type: "error", message: getErrorMessage(err, t("Could not print the receipt.")) });
    } finally {
      setPrinting(false);
    }
  };

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = receiptEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      notify({ type: "error", message: t("Enter a valid email address for the customer.") });
      return;
    }
    setEmailing(true);
    try {
      const res = await api.transactions.emailReceipt(tx.id, email);
      notify(
        res.data.delivered
          ? { type: "success", message: t("Receipt #{receiptNumber} emailed to {email}.", { receiptNumber: tx.receiptNumber, email }) }
          : { type: "info", message: t("Email is not configured on the server, so the receipt was not sent.") }
      );
      if (res.data.delivered) setReceiptEmail("");
    } catch (err: unknown) {
      notify({ type: "error", message: getErrorMessage(err, t("Could not email the receipt.")) });
    } finally {
      setEmailing(false);
    }
  };

  const refundSelection = (tx.lines || [])
    .map((l) => ({ line: l, quantity: parseMoneyInput(refundQty[l.id] ?? "") }))
    .filter((s): s is { line: (typeof s)["line"]; quantity: number } => s.quantity !== null && s.quantity > 0);
  const refundEstimate = refundSelection.reduce((sum, s) => sum + (s.line.quantity ? (s.line.lineGrossAmount * s.quantity) / s.line.quantity : 0), 0);

  /** whole = true refunds everything still refundable; otherwise only the selected units. */
  const handleRefund = async (whole: boolean) => {
    if (!whole) {
      if (refundSelection.length === 0) {
        notify({ type: "error", message: t("Enter how many units of each item the customer returns.") });
        return;
      }
      const over = refundSelection.find((s) => s.quantity > (s.line.refundableQuantity ?? s.line.quantity));
      if (over) {
        notify({
          type: "error",
          message: t("Only {refundableQuantity} of {productName} can be refunded.", { refundableQuantity: over.line.refundableQuantity ?? over.line.quantity, productName: over.line.productName }),
        });
        return;
      }
    }
    setRefundBusy(true);
    const what = JSON.stringify(whole ? "all" : refundSelection.map((s) => [s.line.id, s.quantity]));
    if (refundKey.current?.what !== what) refundKey.current = { what, key: createClientTransactionId() };
    try {
      const res = await api.transactions.refund(tx.id, {
        clientTransactionId: refundKey.current.key,
        reason: refundReason.trim() || undefined,
        lines: whole ? undefined : refundSelection.map((s) => ({ lineId: s.line.id, quantity: s.quantity })),
        refundPaymentMethodCode: refundMethodCode || undefined,
        ...(restock ? {} : { restock: false }),
      });
      const pointsNote = res.data.loyalty?.pointsReversed ? t(" {points} loyalty points were taken back.", { points: res.data.loyalty.pointsReversed }) : "";
      notify({ type: "success", message: t("Created refund receipt #{receiptNumber} ({amount}).", { receiptNumber: res.data.receiptNumber, amount: formatDkk(res.data.amountDue) }) + pointsNote });
      onClose();
      await onRefunded();
    } catch (err: unknown) {
      notify({ type: "error", message: getErrorMessage(err, t("Refund failed.")) });
    } finally {
      setRefundBusy(false);
    }
  };

  const canRefund = can.sales && (tx.status === "completed" || tx.status === "partially_refunded") && !tx.originalTransactionId;

  return (
    <ModalDrawer open={open} onClose={onClose} title={t("Receipt #{receiptNumber}", { receiptNumber: tx.receiptNumber })} subtitle={formatDateTime(tx.transactionDatetime)} variant="drawer" size="lg">
      <div className="space-y-5 text-xs">
        <TransactionStatusBadge status={tx.status} isTraining={tx.isTraining} />

        <dl className="grid grid-cols-3 gap-3 rounded-xl border border-border bg-background-subtle p-4">
          <div>
            <dt className="text-[10px] font-bold uppercase text-foreground-muted">{t("Net")}</dt>
            <dd className="font-mono text-sm font-bold text-foreground">{formatDkk(tx.netAmount)}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase text-foreground-muted">{t("VAT")}</dt>
            <dd className="font-mono text-sm font-bold text-foreground">{formatDkk(tx.totalVatAmount)}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase text-foreground-muted">{t("Gross Total")}</dt>
            <dd className="font-mono text-sm font-extrabold text-foreground">{formatDkk(tx.grossAmount)}</dd>
          </div>
          {tx.rounding ? (
            <div className="col-span-3 flex items-center justify-between border-t border-border pt-2 text-[11px]">
              <span className="text-foreground-muted">
                {t("Cash rounding")} {formatDkk(tx.rounding)}
              </span>
              <span className="font-mono font-bold text-foreground">
                {t("Paid")} {formatDkk(tx.amountDue)}
              </span>
            </div>
          ) : null}
        </dl>

        <div className="space-y-3 rounded-xl border border-border bg-background p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold text-foreground">{t("Customer receipt copy")}</div>
              <div className="text-[11px] text-foreground-muted">{t("Printed and emailed copies are marked KOPI and logged in the electronic journal.")}</div>
            </div>
            <Button variant="secondary" onClick={handlePrint} busy={printing} busyLabel={t("Preparing...")}>
              {t("Print receipt")}
            </Button>
          </div>
          {tx.isTraining ? (
            <p className="text-[11px] text-foreground-muted">{t("Training receipts cannot be emailed to customers.")}</p>
          ) : (
            <form onSubmit={handleEmail} className={can.sales ? "flex flex-wrap gap-2" : "hidden"}>
              <label htmlFor="receipt-email" className="sr-only">
                {t("Customer email")}
              </label>
              <Input
                id="receipt-email"
                type="email"
                autoComplete="off"
                value={receiptEmail}
                onChange={(e) => setReceiptEmail(e.target.value)}
                placeholder={t("customer@example.dk")}
                className="min-w-0 flex-1 !w-auto"
              />
              <Button type="submit" disabled={!receiptEmail.trim()} busy={emailing} busyLabel={t("Sending...")}>
                {t("Email receipt")}
              </Button>
            </form>
          )}
        </div>

        {tx.customerId ? (
          <div data-testid="receipt-customer" className="rounded-xl border border-border bg-background-subtle px-4 py-2.5 text-foreground-muted">
            {customer
              ? customer.anonymized
                ? t("Loyalty customer (data erased)")
                : t("Loyalty customer: {name} (#{number}) · {points} points", { name: customer.name, number: customer.customerNumber, points: customer.pointsBalance })
              : t("Loyalty customer")}
          </div>
        ) : null}

        {tx.originalTransactionId && (
          <div className="rounded-xl border border-border bg-background-subtle px-4 py-2.5 text-foreground-muted">
            {t("Refund receipt.")}{" "}
            <button type="button" onClick={() => onOpenReceipt(tx.originalTransactionId as string)} className="font-semibold text-accent hover:underline">
              {t("View original receipt")}
            </button>
          </div>
        )}

        <section>
          <h3 className="mb-2 font-bold text-foreground">{t("Line Items")}</h3>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {(tx.lines || []).map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 bg-background px-4 py-3">
                <div className="min-w-0">
                  <div className="font-semibold text-foreground">
                    {l.quantity} × {l.productName}
                  </div>
                  <div className="font-mono text-[11px] text-foreground-muted">
                    {t("Ex-VAT")} {formatDkk(l.unitPriceExVat)} • {t("VAT")} {l.lineVatRate}% ({formatDkk(l.lineVatAmount)})
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-bold text-foreground">{formatDkk(l.lineGrossAmount)}</div>
                  {l.refundedQuantity ? <div className="text-[11px] font-semibold text-warning-foreground">{t("{n} returned", { n: l.refundedQuantity })}</div> : null}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="mb-2 font-bold text-foreground">{t("Payments & Change")}</h3>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {(tx.payments || []).map((p) => {
              const method = methods.find((m) => m.id === p.paymentMethodId);
              return (
                <li key={p.id} className="flex items-center justify-between bg-background px-4 py-2.5">
                  <span className="font-semibold text-foreground">{p.isChange ? t("Change Returned") : method?.code || t("Payment")}</span>
                  <span className="font-mono font-bold text-foreground">{formatDkk(p.amount)}</span>
                </li>
              );
            })}
          </ul>
        </section>

        {tx.refunds && tx.refunds.length > 0 && (
          <section>
            <h3 className="mb-2 font-bold text-foreground">{t("Refund receipts")}</h3>
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {tx.refunds.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onOpenReceipt(r.id)}
                  className="flex w-full items-center justify-between gap-2 bg-background px-4 py-2.5 text-left hover:bg-card-hover"
                >
                  <span className="font-semibold text-accent">#{r.receiptNumber}</span>
                  <span className="text-foreground-muted">{formatDateTime(r.transactionDatetime)}</span>
                  <span className="font-mono font-bold text-foreground">{formatDkk(r.amountDue)}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {canRefund && (
          <section className="space-y-3 rounded-xl border border-warning/40 bg-warning-subtle p-4">
            <h3 className="font-bold text-warning-foreground">{t("Issue refund receipt")}</h3>
            <p className="text-[11px] text-warning-foreground/80">
              {t("Enter the units the customer returns, or refund everything that is left. Each refund gets its own receipt number.")}
            </p>
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {(tx.lines || []).map((l) => {
                const left = l.refundableQuantity ?? l.quantity;
                return (
                  <div key={l.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-foreground">{l.productName}</span>
                      <span className="text-[11px] text-foreground-muted">
                        {left > 0 ? t("{left} of {quantity} refundable", { left, quantity: l.quantity }) : t("Fully returned")}
                      </span>
                    </div>
                    <input
                      id={`refund-qty-${l.id}`}
                      type="text"
                      inputMode="decimal"
                      disabled={left <= 0}
                      value={refundQty[l.id] ?? ""}
                      onChange={(e) => setRefundQty((prev) => ({ ...prev, [l.id]: e.target.value }))}
                      placeholder="0"
                      aria-label={t("Units of {productName} to refund", { productName: l.productName })}
                      className="w-20 rounded-lg border border-border bg-background px-2 py-1.5 text-right font-mono focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:opacity-40"
                    />
                    <button
                      type="button"
                      disabled={left <= 0}
                      onClick={() => setRefundQty((prev) => ({ ...prev, [l.id]: String(left).replace(".", ",") }))}
                      aria-label={t("Refund all units of {productName}", { productName: l.productName })}
                      className="text-[11px] font-semibold text-accent hover:underline disabled:opacity-40"
                    >
                      {t("All")}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder={t("Refund reason (logged to Electronic Journal)")}
                aria-label={t("Refund reason")}
                className="bg-card"
              />
              <Select value={refundMethodCode} onChange={(e) => setRefundMethodCode(e.target.value)} aria-label={t("Refund payment method")} className="bg-card">
                <option value="">{t("Pay back as the customer paid")}</option>
                {methods
                  .filter((m) => m.isActive)
                  .map((m) => (
                    <option key={m.id} value={m.code}>
                      {t("Pay back by")} {m.code} — {m.description}
                    </option>
                  ))}
              </Select>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-warning-foreground">
              <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="accent-accent" />
              {t("Put returned goods back in stock (untick for damaged goods)")}
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={refundBusy || refundSelection.length === 0}
                onClick={() => handleRefund(false)}
                className="rounded-xl bg-error px-4 py-2 text-xs font-bold text-white hover:bg-error/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error disabled:opacity-50"
              >
                {refundBusy ? t("Processing...") : refundSelection.length ? t("Refund selected (≈ {amount})", { amount: formatDkk(refundEstimate) }) : t("Refund selected")}
              </button>
              <Button variant="danger" disabled={refundBusy} onClick={() => handleRefund(true)}>
                {tx.status === "partially_refunded" ? t("Refund everything left") : t("Refund entire receipt")}
              </Button>
            </div>
          </section>
        )}
      </div>
    </ModalDrawer>
  );
}
