"use client";

import React, { useEffect, useRef, useState } from "react";
import { api, createClientTransactionId } from "@/lib/api";
import { formatDkk, getErrorMessage, parseMoneyInput, roundToCash } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { Button, Field, Input, MoneyInput, Select } from "@/components/ui/primitives";
import type { ToastMessage } from "@/components/ui/ToastBanner";
import { useT } from "@/i18n";
import type { Branch, CashDrawerShift, Customer, PaymentConfig, PaymentIntent, PaymentMethod, PosRegister, PosStaffAccount, Product } from "@/types/api";

type CartLine = { productId: string; quantity: number };

export interface SaleModalProps {
  /** False while the panel slides out (the page keeps it rendered until then). Default true. */
  open?: boolean;
  onClose: () => void;
  /** Called after a sale was recorded, so the ledger can reload. */
  onRecorded: () => void | Promise<void>;
  notify: (toast: ToastMessage) => void;
  methods: PaymentMethod[];
  branches: Branch[];
  products: Product[];
  shifts: CashDrawerShift[];
  staff: PosStaffAccount[];
  registers: PosRegister[];
  cardConfig: PaymentConfig | null;
  /** Live sales need a verified company (CVR); until then every sale is a training sale. */
  cvrVerified: boolean;
}

/**
 * The portal's checkout: builds a cart, takes cash or charges the card terminal, and records the sale.
 * Mounted fresh for each sale, so the idempotency key and card state never leak between sales.
 */
export default function SaleModal({ open = true, onClose, onRecorded, notify, methods, branches, products, shifts, staff, registers, cardConfig, cvrVerified }: SaleModalProps) {
  const { t } = useT();

  // `null` = untouched: fall back to a default derived from the (possibly still loading) catalog.
  const [linesState, setLinesState] = useState<CartLine[] | null>(null);
  const [branchState, setBranchState] = useState<string | null>(null);
  const [tenderState, setTenderState] = useState<string | null>(null);
  const [paymentCode, setPaymentCode] = useState("CASH");
  const [shiftId, setShiftId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [customerRef, setCustomerRef] = useState("");
  const [training, setTraining] = useState(false);
  const [creating, setCreating] = useState(false);
  const [cardIntent, setCardIntent] = useState<PaymentIntent | null>(null);
  const cardCancelRef = useRef(false);
  // Loyalty customer (optional): search by name, phone, email or customer number.
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState<Customer[]>([]);

  useEffect(() => {
    const q = customerQuery.trim();
    if (q.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      api.customers
        .list({ search: q, limit: 5 })
        .then((res) => active && setCustomerResults(res.data.items))
        .catch(() => active && setCustomerResults([]));
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [customerQuery]);
  // Idempotency key, kept across retries so a timed-out submit that reached the server is never
  // recorded twice. Generated once per mounted sale.
  const [clientTxId] = useState(() => createClientTransactionId());

  const lines = linesState ?? (products[0] ? [{ productId: products[0].id, quantity: 1 }] : []);
  const setLines = (update: (prev: CartLine[]) => CartLine[]) => setLinesState(update(lines));
  const branchId = branchState ?? branches[0]?.id ?? "";

  const estimatedTotal = lines.reduce((sum, line) => {
    const prod = products.find((p) => p.id === line.productId);
    return sum + (prod ? prod.grossPrice * line.quantity : 0);
  }, 0);
  const tenderAmount = tenderState ?? Math.max(10, Math.ceil(estimatedTotal)).toFixed(2);
  const selectedMethod = methods.find((m) => m.code === paymentCode);
  const isCash = Boolean(selectedMethod && !selectedMethod.isDigital);
  // The CARD method goes through the payment terminal; the card is charged the exact amount.
  const usesTerminal = Boolean(cardConfig && paymentCode === cardConfig.cardMethodCode);
  const trainingEffective = training || !cvrVerified || Boolean(usesTerminal && cardConfig && !cardConfig.liveAllowed);
  const cardWaiting = cardIntent?.status === "pending";
  // Danish rule: all-cash sales are rounded to the nearest 0.50 DKK.
  const estimatedDue = isCash ? roundToCash(estimatedTotal) : estimatedTotal;

  /** Polls the terminal until the customer has paid, the card was declined, or the cashier cancels. */
  const waitForCard = async (intent: PaymentIntent): Promise<PaymentIntent> => {
    let current = intent;
    while (current.status === "pending") {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const res = cardCancelRef.current ? await api.payments.cancelIntent(current.id) : await api.payments.getIntent(current.id);
      current = res.data;
      setCardIntent(current);
    }
    return current;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0 || creating) return;

    const tender = parseMoneyInput(tenderAmount);
    if (tender === null || tender <= 0) {
      notify({ type: "error", message: t("Enter a valid tendered amount, e.g. 125,50.") });
      return;
    }
    // The client total is an estimate (the server rounds VAT per line); only block clearly short tenders.
    if (tender + 0.5 < estimatedDue) {
      notify({ type: "error", message: t("Tendered amount must cover the amount due (about {amount}).", { amount: formatDkk(estimatedDue) }) });
      return;
    }

    setCreating(true);
    let approvedIntent: PaymentIntent | null = null;
    try {
      if (usesTerminal) {
        cardCancelRef.current = false;
        const started = await api.payments.createIntent({ amount: tender, isTraining: trainingEffective, deviceId: deviceId || null });
        setCardIntent(started.data);
        const finished = await waitForCard(started.data);
        if (finished.status !== "approved") {
          notify({ type: "error", message: finished.failureReason || t("Card payment {status}.", { status: t(finished.status) }) });
          return;
        }
        approvedIntent = finished;
      }
      const res = await api.transactions.create({
        clientTransactionId: clientTxId,
        branchId: branchId || null,
        shiftId: shiftId || null,
        staffUserId: staffId || null,
        deviceId: deviceId || null,
        customerReference: customerRef.trim() || null,
        ...(customer ? { customerId: customer.id } : {}),
        isTraining: trainingEffective,
        lines: lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        payments: [
          approvedIntent
            ? { paymentMethodCode: paymentCode, amount: tender, paymentIntentId: approvedIntent.id }
            : { paymentMethodCode: paymentCode, amount: tender },
        ],
      });
      const roundingNote = res.data.rounding ? t(", cash rounding {amount}", { amount: formatDkk(res.data.rounding) }) : "";
      const pointsNote = res.data.loyalty?.pointsEarned && customer ? t(" {name} earned {points} points.", { name: customer.name, points: res.data.loyalty.pointsEarned }) : "";
      notify({
        type: "success",
        message: res.data.idempotentReplay
          ? t("This sale was already recorded as receipt #{receiptNumber}; no duplicate was created.", { receiptNumber: res.data.receiptNumber })
          : t("Recorded receipt #{receiptNumber} ({amount}{roundingNote}).", { receiptNumber: res.data.receiptNumber, amount: formatDkk(res.data.amountDue ?? res.data.grossAmount), roundingNote }) + pointsNote,
      });
      onClose();
      await onRecorded();
    } catch (err: unknown) {
      // Never leave an approved card payment hanging when the sale could not be recorded.
      if (approvedIntent) await api.payments.cancelIntent(approvedIntent.id).catch(() => undefined);
      notify({ type: "error", message: getErrorMessage(err, t("Failed to create POS transaction.")) });
    } finally {
      setCreating(false);
    }
  };

  const close = () => {
    // While the terminal waits for a card, "close" means cancel the card payment first.
    if (cardWaiting) {
      cardCancelRef.current = true;
      return;
    }
    onClose();
  };

  const terminalTone =
    cardIntent?.status === "approved"
      ? "border-success/40 bg-success-subtle"
      : cardIntent && cardIntent.status !== "pending"
        ? "border-error/30 bg-error-subtle"
        : "border-border bg-background-subtle";

  return (
    <ModalDrawer
      open={open}
      onClose={close}
      title={t("New POS Sale (Live Checkout Simulator)")}
      subtitle={t("Creates a SAF-T sequential receipt via POST /api/v1/transactions")}
      variant="modal"
      size="xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono text-xs font-bold text-foreground">
            {t("Estimated total:")} {formatDkk(estimatedTotal)}
            {isCash && estimatedDue !== estimatedTotal && (
              <span className="ml-2 font-normal text-foreground-muted">
                {t("(cash due")} {formatDkk(estimatedDue)})
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={close}>
              {cardWaiting ? t("Cancel card payment") : t("Cancel")}
            </Button>
            <Button type="submit" form="pos-sale-form" disabled={creating || lines.length === 0}>
              {cardWaiting ? t("Waiting for card...") : creating ? t("Recording...") : usesTerminal ? t("Charge card") : t("Complete POS Sale")}
            </Button>
          </div>
        </div>
      }
    >
      <form id="pos-sale-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t("Branch")}>
            <Select value={branchId} onChange={(e) => setBranchState(e.target.value)}>
              <option value="">{t("None")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("Open Shift")}>
            <Select value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
              <option value="">{t("No shift linked")}</option>
              {shifts
                .filter((s) => !s.endTime)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {t("Open Shift (")}
                    {formatDkk(s.openingFloat)} float)
                  </option>
                ))}
            </Select>
          </Field>
          <Field label={t("Staff")}>
            <Select value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              <option value="">{t("Merchant Admin")}</option>
              {staff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.username}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("POS Terminal")}>
            <Select value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
              <option value="">{t("Portal Web Terminal")}</option>
              {registers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.terminalId} ({r.name})
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <fieldset className="space-y-2">
          <div className="flex items-center justify-between">
            <legend className="font-bold text-foreground">{t("Cart Lines")}</legend>
            <button
              type="button"
              onClick={() => {
                if (products[0]?.id) setLines((prev) => [...prev, { productId: products[0].id, quantity: 1 }]);
              }}
              className="font-semibold text-accent hover:underline"
            >
              {t("+ Add Item")}
            </button>
          </div>

          {lines.map((line, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <Select
                aria-label={t("Product, line {n}", { n: idx + 1 })}
                value={line.productId}
                onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, productId: e.target.value } : l)))}
                className="flex-1"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatDkk(p.grossPrice)})
                  </option>
                ))}
              </Select>
              <Input
                type="number"
                min={1}
                aria-label={t("Quantity, line {n}", { n: idx + 1 })}
                value={line.quantity}
                onChange={(e) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, quantity: Math.max(1, Number(e.target.value)) } : l)))}
                className="!w-20 font-mono"
              />
              <button
                type="button"
                aria-label={t("Remove line")}
                disabled={lines.length <= 1}
                onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                className="rounded-lg px-2 py-1 font-bold text-error hover:bg-error-subtle disabled:opacity-30"
              >
                ✕
              </button>
            </div>
          ))}
        </fieldset>

        <div className="grid gap-3 border-t border-border pt-3 sm:grid-cols-3">
          <Field label={t("Payment method")}>
            <Select
              value={paymentCode}
              onChange={(e) => {
                setPaymentCode(e.target.value);
                if (cardConfig && e.target.value === cardConfig.cardMethodCode) setTenderState(estimatedTotal.toFixed(2));
              }}
            >
              {methods
                .filter((m) => m.isActive)
                .map((m) => (
                  <option key={m.id} value={m.code}>
                    {m.code} — {m.description}
                  </option>
                ))}
            </Select>
          </Field>
          <Field
            label={usesTerminal ? t("Card amount (DKK)") : t("Tendered Amount (DKK)")}
            hint={usesTerminal ? t("The card is charged exactly this amount; it must equal the total.") : t("Change is calculated by the server.")}
          >
            <MoneyInput id="sale-tender" value={tenderAmount} onChange={(e) => setTenderState(e.target.value)} placeholder="125,50" />
          </Field>
          <Field label={t("Customer Reference")}>
            <Input value={customerRef} onChange={(e) => setCustomerRef(e.target.value)} placeholder={t("Table 4 / Order #...")} />
          </Field>
        </div>

        <div className="rounded-xl border border-border p-3">
          {customer ? (
            <div className="flex flex-wrap items-center justify-between gap-2" data-testid="sale-customer">
              <div>
                <div className="font-semibold text-foreground">
                  {customer.name} <span className="font-mono text-foreground-subtle">#{customer.customerNumber}</span>
                </div>
                <div className="text-[11px] text-foreground-muted">{t("{points} points before this sale", { points: customer.pointsBalance })}</div>
              </div>
              <button type="button" onClick={() => setCustomer(null)} className="text-[11px] font-semibold text-accent hover:underline">
                {t("Remove customer")}
              </button>
            </div>
          ) : (
            <div className="relative">
              <Field label={t("Loyalty customer (optional)")}>
                <Input
                  type="search"
                  value={customerQuery}
                  onChange={(e) => {
                    setCustomerQuery(e.target.value);
                    if (e.target.value.trim().length < 2) setCustomerResults([]);
                  }}
                  placeholder={t("Name, phone, email or no.")}
                  autoComplete="off"
                />
              </Field>
              {customerResults.length > 0 ? (
                <ul aria-label={t("Matching customers")} className="mt-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                  {customerResults.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomer(c);
                          setCustomerQuery("");
                          setCustomerResults([]);
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-card-hover"
                      >
                        <span className="font-semibold text-foreground">{c.name}</span>
                        <span className="text-[11px] text-foreground-muted">{[c.phone, c.email].filter(Boolean).join(" · ") || `#${c.customerNumber}`}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}
        </div>

        {usesTerminal && cardConfig ? (
          <div role="status" data-testid="card-terminal-status" className={`rounded-xl border p-3 ${terminalTone}`}>
            <p className="font-semibold text-foreground">
              {!cardIntent
                ? t("Card terminal: {label}", { label: cardConfig.label })
                : cardIntent.status === "pending"
                  ? t("Waiting for the customer to present the card ({amount})...", { amount: formatDkk(cardIntent.amount) })
                  : cardIntent.status === "approved"
                    ? t("Approved: {cardBrand} {maskedPan} · auth {authCode}", { cardBrand: cardIntent.cardBrand ?? "card", maskedPan: cardIntent.maskedPan ?? "", authCode: cardIntent.authCode ?? "-" })
                    : cardIntent.failureReason
                      ? t("Card payment {status}: {reason}", { status: t(cardIntent.status), reason: cardIntent.failureReason })
                      : t("Card payment {status}.", { status: t(cardIntent.status) })}
            </p>
            {cardConfig.simulated && !cardIntent ? (
              <p className="mt-1 text-foreground-muted">
                {t("Test mode, no money moves. Amounts ending in ,51 or ,52 are declined; ,53 never gets a card.")}
                {!cardConfig.liveAllowed ? t(" On this server card payments are recorded as training sales.") : ""}
              </p>
            ) : null}
          </div>
        ) : null}

        <label className="flex cursor-pointer items-center gap-2 font-semibold text-foreground">
          <input type="checkbox" checked={training || !cvrVerified} disabled={!cvrVerified} onChange={(e) => setTraining(e.target.checked)} className="accent-accent" />
          {t("Record as Training Mode receipt (excluded from SAF-T totals)")}
        </label>
        {!cvrVerified && (
          <p role="note" className="rounded-xl border border-warning/40 bg-warning-subtle p-3 text-warning-foreground">
            {t("Live sales unlock once you verify that you own this company (CVR). Until then every sale is recorded in training mode.")}
          </p>
        )}
      </form>
    </ModalDrawer>
  );
}
