"use client";

import React from "react";
import { useT } from "@/i18n";
import { formatDate } from "@/utils/format";
import type { AccountingDelivery, AccountingProvider } from "@/types/api";

/**
 * The steps of one voucher: created, Bilag attached, and (when StarPay books) booked and checked. A step that is done
 * is ticked; the step a failed attempt stopped at is marked. Dinero gets the Bilag first, because a voucher takes its
 * file when it is made.
 */
export default function DeliveryStageChips({ delivery, provider = "economic" }: { delivery: AccountingDelivery; provider?: AccountingProvider }) {
  const { t } = useT();
  const d = delivery;
  if (!d.stage) return null; // sent before the steps existed
  const voucher = { key: "create", label: t("Voucher"), done: d.created ?? Boolean(d.voucherNumber) };
  const bilag = { key: "attach", label: t("Bilag"), done: Boolean(d.attachedAt) };
  const steps: { key: string; label: string; done: boolean }[] = provider === "dinero" ? [bilag, voucher] : [voucher, bilag];
  if (d.bookingMode === "book" || d.bookedAt) {
    steps.push({ key: "book", label: t("Booked"), done: Boolean(d.bookedAt) }, { key: "verify", label: t("Checked"), done: Boolean(d.verifiedAt) });
  }
  const stuck = d.status !== "sent" && d.status !== "sending" ? d.stage : null;

  return (
    <span className="inline-flex flex-wrap items-center gap-1" aria-label={t("Steps")}>
      {steps.map((s) => {
        const tone = s.done
          ? "border-success/30 bg-success-subtle text-success-foreground"
          : s.key === stuck
            ? "border-error/30 bg-error-subtle text-error-foreground"
            : "border-border bg-background-subtle text-foreground-muted";
        return (
          <span key={s.key} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${tone}`}>
            <span aria-hidden>{s.done ? "✓" : s.key === stuck ? "!" : "·"}</span>
            {s.label}
          </span>
        );
      })}
      {d.originalDate && d.entryDate ? (
        <span className="text-[10px] text-foreground-muted">{t("Booked on {date} (sales {original})", { date: formatDate(d.entryDate), original: formatDate(d.originalDate) })}</span>
      ) : null}
    </span>
  );
}
