"use client";

import React, { useState } from "react";
import { useT, type Translate } from "@/i18n";
import { formatDate, formatDkk, getErrorMessage } from "@/utils/format";
import { Badge, Button } from "@/components/ui/primitives";
import type { AccountingDelivery, AccountingDeliveryHistory, AccountingProblem, AccountingProvider, AccountingZReport } from "@/types/api";
import DeliveryStageChips from "./DeliveryStageChips";

export const PROVIDER_LABEL: Record<AccountingProvider, string> = { economic: "e-conomic", dinero: "Dinero" };

const CASH_FIELDS: Record<string, string> = {
  drawerAccount: "the cash drawer",
  cashInAccount: "cash put in",
  cashOutAccount: "cash taken out",
  differenceAccount: "cash differences",
};

/** What must be fixed before a Z-report can be sent, in the person's words. */
export function problemText(p: AccountingProblem, t: Translate, provider: AccountingProvider = "economic"): string {
  switch (p.code) {
    case "journal":
      return t("Choose a journal.");
    case "vat":
      return t("Choose an account for sales with {rate}% VAT.", { rate: (p.rateBps ?? 0) / 100 });
    case "payment":
      return t("Choose an account for the payment method {name}.", { name: p.name || p.paymentCode });
    case "rounding":
      return t("Choose an account for cash rounding.");
    case "empty":
      return t("No sales to book.");
    case "discount":
      return t("Choose a discount account for {rate}% VAT.", { rate: (p.rateBps ?? 0) / 100 });
    case "refund":
      return t("Choose a refund account for {rate}% VAT.", { rate: (p.rateBps ?? 0) / 100 });
    case "cash":
      return t("Choose an account for {what}.", { what: t(CASH_FIELDS[p.field ?? ""] ?? "the cash drawer") });
    case "currency":
      return t("A payment in another currency than DKK cannot be booked yet. Contact StarPay support.");
    case "inventory":
      return t("Choose the stock accounts.");
    case "cost_missing":
      return p.more
        ? t("Add a buy price to {products} and {more} more.", { products: (p.products ?? []).join(", "), more: p.more })
        : t("Add a buy price to {products}.", { products: (p.products ?? []).join(", ") });
    case "vat_difference":
      return provider === "dinero"
        ? t("Dinero would calculate {ore} øre more or less VAT than the receipts. Choose an account for VAT rounding differences.", { ore: Math.abs(p.diffOre ?? 0) })
        : t("e-conomic would calculate {ore} øre more or less VAT than the receipts. Choose an account for VAT rounding differences.", { ore: Math.abs(p.diffOre ?? 0) });
    case "facts_mismatch":
      return t("The receipts do not add up to the Z-report. Contact StarPay support.");
    default:
      return t("Sales and payments do not add up. Contact StarPay support.");
  }
}

/** Where one voucher stands in the bookkeeping system. */
export function DeliveryBadge({ delivery, provider }: { delivery: AccountingDelivery; provider?: "economic" | "dinero" }) {
  const { t } = useT();
  const d = delivery;
  if (d.status === "sent") {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <Badge tone="success">{d.bookedAt ? t("Booked") : provider === "economic" ? t("Draft in e-conomic") : provider === "dinero" && d.stage ? t("Draft in Dinero") : t("Sent")}</Badge>
        {d.kind === "correction" ? <Badge tone="info">{t("Correction")}</Badge> : null}
        {d.voucherNumber ? <span className="text-foreground-muted">{t("Voucher {number}", { number: d.voucherNumber })}</span> : null}
      </span>
    );
  }
  if (d.status === "blocked") return <Badge tone="warning">{t("Period closed")}</Badge>;
  if (d.status === "failed") return <Badge tone="error">{d.stage === "verify" && d.verification ? t("Booking differs") : t("Failed")}</Badge>;
  if (d.status === "retry") return <Badge tone="warning">{t("Trying again automatically")}</Badge>;
  if (d.status === "unknown") return <Badge tone="warning">{t("Check in Dinero")}</Badge>;
  return <Badge tone="info">{t("Sending...")}</Badge>;
}

/** Where one Z-report stands in the connected bookkeeping system. */
export function DeliveryStatus({ report, provider }: { report: AccountingZReport; provider?: "economic" | "dinero" }) {
  const { t } = useT();
  const d = report.delivery;
  if (!d) return report.problems.some((p) => p.code === "empty") ? <Badge>{t("No sales to book.")}</Badge> : <Badge>{t("Not sent")}</Badge>;
  return <DeliveryBadge delivery={d} provider={provider} />;
}

/**
 * What happened to a voucher besides its status: steps, a Bilag to attach by hand, a closed period, a booking that
 * differs, and earlier vouchers of the same source. Dinero: a reversal whose arrival is uncertain can be marked as found.
 */
export function DeliveryNotes({
  delivery,
  history,
  provider,
  canEdit = false,
  onConfirmFound,
}: {
  delivery: AccountingDelivery | null;
  history?: AccountingDeliveryHistory[];
  provider: AccountingProvider;
  canEdit?: boolean;
  /** Dinero: the person found this voucher (a reversal) in Dinero. */
  onConfirmFound?: (deliveryId: string) => Promise<void>;
}) {
  const { t } = useT();
  const [marking, setMarking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const d = delivery;
  const dinero = provider === "dinero";
  const blockedDate = formatDate(d?.blocked?.date ?? "");
  const found = async (id: string) => {
    if (!onConfirmFound) return;
    setMarking(id);
    setError(null);
    try {
      await onConfirmFound(id);
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("The change could not be saved.")));
    } finally {
      setMarking(null);
    }
  };
  return (
    <>
      {d ? <DeliveryStageChips delivery={d} provider={provider} /> : null}
      {d?.bilagMissing ? (
        <p className="text-warning-foreground">
          {dinero
            ? t("The Bilag is not attached in Dinero. Download the Bilag and attach it to the voucher in Dinero.")
            : t("Booked in e-conomic before StarPay could attach the Bilag. Download the Bilag and attach it to voucher {number} in e-conomic.", { number: d.voucherNumber ?? "" })}
        </p>
      ) : null}
      {d?.status === "blocked" ? (
        <p className="text-warning-foreground">
          {dinero
            ? d.blocked?.suggestedDate
              ? t("Dinero has no open accounting year for {date}. Choose a day to book it on, for example {suggested}.", { date: blockedDate, suggested: formatDate(d.blocked.suggestedDate) })
              : t("Dinero refused {date}: its accounting year is closed. Choose a day to book it on.", { date: blockedDate })
            : d.blocked?.suggestedDate
              ? t("The period of {date} is closed in e-conomic. Choose a day to book it on, for example {suggested}.", { date: blockedDate, suggested: formatDate(d.blocked.suggestedDate) })
              : t("The period of {date} is closed in e-conomic. Choose a day to book it on.", { date: blockedDate })}
        </p>
      ) : null}
      {d?.verification?.rows?.length ? (
        <ul className="space-y-0.5 text-error">
          {d.verification.rows
            .filter((r) => r.diffOre)
            .map((r) => (
              <li key={String(r.accountNumber)}>
                {r.accountNumber === "vat"
                  ? t("VAT: expected {expected}, booked {booked}", { expected: formatDkk(r.expectedOre / 100), booked: formatDkk(r.bookedOre / 100) })
                  : t("Account {account}: expected {expected}, booked {booked}", { account: r.accountNumber, expected: formatDkk(r.expectedOre / 100), booked: formatDkk(r.bookedOre / 100) })}
              </li>
            ))}
        </ul>
      ) : null}
      {history?.length ? (
        <ul className="space-y-0.5 text-foreground-muted">
          {history.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center gap-2">
              <span>
                {h.kind === "reversal" ? t("Reversal: voucher {number}", { number: h.voucherNumber ?? "—" }) : t("Replaced: voucher {number}", { number: h.voucherNumber ?? "—" })}
                {h.reason ? ` · ${h.reason}` : ""}
              </span>
              {dinero && h.status === "unknown" ? (
                <>
                  <span className="text-warning-foreground">{t("Look in Dinero for a voucher with the reference {reference}.", { reference: h.reference })}</span>
                  {canEdit && onConfirmFound ? (
                    <Button size="sm" variant="secondary" busy={marking === h.id} onClick={() => void found(h.id)}>
                      {t("It is in Dinero")}
                    </Button>
                  ) : null}
                </>
              ) : h.status !== "sent" && h.kind === "reversal" ? (
                <span className="text-warning-foreground">{t("Not finished: press Correct to carry it on.")}</span>
              ) : null}
            </li>
          ))}
          {error ? (
            <li role="alert" className="text-error">
              {error}
            </li>
          ) : null}
        </ul>
      ) : null}
    </>
  );
}
