"use client";

import React from "react";
import { useT, type Translate } from "@/i18n";
import { Badge } from "@/components/ui/primitives";
import type { AccountingDelivery, AccountingProblem, AccountingZReport } from "@/types/api";

const CASH_FIELDS: Record<string, string> = {
  drawerAccount: "the cash drawer",
  cashInAccount: "cash put in",
  cashOutAccount: "cash taken out",
  differenceAccount: "cash differences",
};

/** What must be fixed before a Z-report can be sent, in the person's words. */
export function problemText(p: AccountingProblem, t: Translate): string {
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
      return t("e-conomic would calculate {ore} øre more or less VAT than the receipts. Choose an account for VAT rounding differences.", { ore: Math.abs(p.diffOre ?? 0) });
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
        <Badge tone="success">{d.bookedAt ? t("Booked") : provider === "economic" ? t("Draft in e-conomic") : t("Sent")}</Badge>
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
