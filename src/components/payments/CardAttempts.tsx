"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, formatDkk, getErrorMessage } from "@/utils/format";
import { Badge, Button, EmptyState, Section, TableSkeleton } from "@/components/ui/primitives";
import { useT } from "@/i18n";
import type { PaymentIntent, PaymentIntentStatus } from "@/types/api";

const STATUS: Record<PaymentIntentStatus, { tone: "success" | "info" | "warning" | "error" | "neutral"; label: string }> = {
  pending: { tone: "info", label: "Waiting for card" },
  approved: { tone: "success", label: "Approved" },
  declined: { tone: "error", label: "Declined" },
  failed: { tone: "error", label: "Failed" },
  canceled: { tone: "neutral", label: "Canceled" },
  expired: { tone: "warning", label: "Expired" },
};

/**
 * Recent card terminal attempts (GET /payments/intents), including declined, cancelled and expired
 * ones that never became a receipt: what staff need when a customer says "my card was charged".
 */
export default function CardAttempts({ refreshKey = 0 }: { refreshKey?: number }) {
  const { t } = useT();
  const [items, setItems] = useState<PaymentIntent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    api.payments
      .listIntents(25)
      .then((res) => {
        if (!active) return;
        setItems(res.data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setItems([]);
        setError(getErrorMessage(err, t("Could not load card payment attempts.")));
      });
    return () => {
      active = false;
    };
  }, [refreshKey, reloadKey, t]);

  const refresh = () => {
    setItems(null);
    setReloadKey((k) => k + 1);
  };

  return (
    <Section
      title={t("Card payment attempts")}
      description={t("Every card terminal attempt, including declined, cancelled and expired ones that never became a receipt.")}
      actions={
        <Button variant="secondary" size="sm" onClick={refresh} disabled={items === null}>
          {t("↻ Refresh")}
        </Button>
      }
    >
      <div className="overflow-x-auto border-t border-border">
        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">{t("Card payment attempts")}</caption>
          <thead>
            <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
              <th scope="col" className="p-3.5">{t("Time")}</th>
              <th scope="col" className="p-3.5">{t("Type")}</th>
              <th scope="col" className="p-3.5 text-right">{t("Amount")}</th>
              <th scope="col" className="p-3.5">{t("Status")}</th>
              <th scope="col" className="p-3.5">{t("Card")}</th>
              <th scope="col" className="p-3.5">{t("Details")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items === null ? (
              <TableSkeleton rows={3} cols={6} />
            ) : error ? (
              <tr>
                <td colSpan={6} className="p-4 text-error">{error}</td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <EmptyState icon="💳" title={t("No card payments yet")} description={t("Card sales started at a till or in New POS Sale appear here.")} />
                </td>
              </tr>
            ) : (
              items.map((p) => (
                <tr key={p.id} className="hover:bg-background-subtle">
                  <td className="whitespace-nowrap p-3.5 text-foreground-muted">{formatDateTime(p.createdAt)}</td>
                  <td className="p-3.5">
                    <span className="font-semibold text-foreground">{p.kind === "refund" ? t("Refund") : t("Sale")}</span>
                    {p.isTraining ? <Badge tone="warning" className="ml-2">{t("Training")}</Badge> : null}
                  </td>
                  <td className="p-3.5 text-right font-mono font-bold text-foreground">{formatDkk(p.amount)}</td>
                  <td className="p-3.5">
                    <Badge tone={STATUS[p.status]?.tone ?? "neutral"}>{t(STATUS[p.status]?.label ?? p.status)}</Badge>
                  </td>
                  <td className="p-3.5 font-mono text-foreground-muted">{[p.cardBrand, p.maskedPan].filter(Boolean).join(" ") || "—"}</td>
                  <td className="p-3.5 text-foreground-muted">
                    {p.failureReason || (p.authCode ? t("Auth code {code}", { code: p.authCode }) : p.providerReference || "—")}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
