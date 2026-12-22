"use client";

import React from "react";
import { useT, type Translate } from "@/i18n";
import { Badge } from "@/components/ui/primitives";
import type { AccountingProblem, AccountingZReport } from "@/types/api";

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
    default:
      return t("Sales and payments do not add up. Contact StarPay support.");
  }
}

/** Where one Z-report stands in the connected bookkeeping system. */
export function DeliveryStatus({ report }: { report: AccountingZReport }) {
  const { t } = useT();
  const d = report.delivery;
  if (!d) return report.problems.some((p) => p.code === "empty") ? <Badge>{t("No sales to book.")}</Badge> : <Badge>{t("Not sent")}</Badge>;
  if (d.status === "sent") {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <Badge tone="success">{t("Sent")}</Badge>
        {d.voucherNumber ? <span className="text-foreground-muted">{t("Voucher {number}", { number: d.voucherNumber })}</span> : null}
      </span>
    );
  }
  if (d.status === "failed") return <Badge tone="error">{t("Failed")}</Badge>;
  if (d.status === "retry") return <Badge tone="warning">{t("Trying again automatically")}</Badge>;
  if (d.status === "unknown") return <Badge tone="warning">{t("Check in Dinero")}</Badge>;
  return <Badge tone="info">{t("Sending...")}</Badge>;
}
