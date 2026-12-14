"use client";

import React from "react";
import { formatDateTime, formatDkk } from "@/utils/format";
import { useIsMobile } from "@/hooks/useMediaQuery";
import { Badge, CardSkeleton, EmptyState, TableSkeleton, TransactionStatusBadge } from "@/components/ui/primitives";
import { useT } from "@/i18n";
import type { PosTransaction } from "@/types/api";

interface LedgerTableProps {
  transactions: PosTransaction[];
  loading: boolean;
  onOpen: (id: string) => void;
}

/** The sales ledger: a table on desktop, tappable cards on phones. */
export default function LedgerTable({ transactions, loading, onOpen }: LedgerTableProps) {
  const { t } = useT();
  const isMobile = useIsMobile();

  const empty = <EmptyState title={t("No Transactions Found")} description={t('Click "+ New POS Sale" to record a receipt or adjust your filters.')} icon="🧾" />;

  const paidNote = (tx: PosTransaction) =>
    tx.rounding ? t("paid {amount} (rounding {rounding})", { amount: formatDkk(tx.amountDue), rounding: formatDkk(tx.rounding) }) : null;

  if (isMobile) {
    if (loading) return <div className="p-4"><CardSkeleton count={4} className="h-24" /></div>;
    if (transactions.length === 0) return empty;
    return (
      <ul className="divide-y divide-border">
        {transactions.map((tx) => (
          <li key={tx.id}>
            <button
              type="button"
              onClick={() => onOpen(tx.id)}
              aria-label={t("Open receipt {receiptNumber}", { receiptNumber: tx.receiptNumber })}
              className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-background-subtle focus-visible:bg-background-subtle focus-visible:outline-none"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-sm font-bold text-foreground">#{tx.receiptNumber}</span>
                  {tx.originalTransactionId ? <Badge tone="warning">{t("REFUND RECEIPT")}</Badge> : null}
                </div>
                <div className="text-[11px] text-foreground-muted">{formatDateTime(tx.transactionDatetime)}</div>
                <TransactionStatusBadge status={tx.status} isTraining={tx.isTraining} />
                {tx.customerReference ? <div className="truncate text-[11px] text-foreground-subtle">{tx.customerReference}</div> : null}
              </div>
              <div className="shrink-0 text-right">
                <div className="font-mono text-sm font-bold text-foreground">{formatDkk(tx.grossAmount)}</div>
                <div className="font-mono text-[10px] text-foreground-subtle">
                  {t("VAT")} {formatDkk(tx.totalVatAmount)}
                </div>
                {paidNote(tx) ? <div className="text-[10px] text-foreground-subtle">{paidNote(tx)}</div> : null}
              </div>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">
        <caption className="sr-only">{t("Live POS Transaction Ledger")}</caption>
        <thead>
          <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
            <th scope="col" className="p-3.5">{t("Receipt #")}</th>
            <th scope="col" className="p-3.5">{t("Timestamp")}</th>
            <th scope="col" className="p-3.5">{t("Status")}</th>
            <th scope="col" className="p-3.5">{t("Net")}</th>
            <th scope="col" className="p-3.5">{t("VAT")}</th>
            <th scope="col" className="p-3.5">{t("Gross")}</th>
            <th scope="col" className="p-3.5">{t("Customer Ref")}</th>
            <th scope="col" className="p-3.5 text-right">{t("Details")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {loading ? (
            <TableSkeleton rows={6} cols={8} />
          ) : transactions.length === 0 ? (
            <tr>
              <td colSpan={8}>{empty}</td>
            </tr>
          ) : (
            transactions.map((tx) => (
              <tr
                key={tx.id}
                onClick={() => onOpen(tx.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpen(tx.id);
                  }
                }}
                tabIndex={0}
                aria-label={t("Open receipt {receiptNumber}", { receiptNumber: tx.receiptNumber })}
                className="cursor-pointer transition-colors hover:bg-background-subtle focus:bg-background-subtle focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
              >
                <td className="p-3.5 font-mono font-bold text-foreground">
                  #{tx.receiptNumber}
                  {tx.originalTransactionId ? <Badge tone="warning" className="ml-2">{t("REFUND RECEIPT")}</Badge> : null}
                </td>
                <td className="p-3.5 text-foreground-muted">{formatDateTime(tx.transactionDatetime)}</td>
                <td className="p-3.5">
                  <TransactionStatusBadge status={tx.status} isTraining={tx.isTraining} />
                </td>
                <td className="p-3.5 font-mono text-foreground-muted">{formatDkk(tx.netAmount)}</td>
                <td className="p-3.5 font-mono text-foreground-muted">{formatDkk(tx.totalVatAmount)}</td>
                <td className="p-3.5 font-mono font-bold text-foreground">
                  {formatDkk(tx.grossAmount)}
                  {paidNote(tx) ? <div className="text-[10px] font-normal text-foreground-subtle">{paidNote(tx)}</div> : null}
                </td>
                <td className="p-3.5 text-foreground-muted">{tx.customerReference || "—"}</td>
                <td className="p-3.5 text-right">
                  <span className="font-semibold text-accent">{t("Inspect →")}</span>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
