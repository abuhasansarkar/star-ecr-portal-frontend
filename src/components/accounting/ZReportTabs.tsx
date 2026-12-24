"use client";

import React from "react";
import { useT } from "@/i18n";
import type { AccountingZReportCounts, AccountingZReportTab } from "@/types/api";

export type ZReportTab = "all" | AccountingZReportTab;

const TABS: { id: ZReportTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unsent", label: "Not sent" },
  { id: "draft", label: "Drafts" },
  { id: "booked", label: "Booked" },
  { id: "attention", label: "Needs attention" },
  { id: "empty", label: "No sales" },
];

/** What an empty tab says, except "all" (the panel explains how Z-reports get here). */
export const EMPTY_TAB: Record<AccountingZReportTab, string> = {
  unsent: "Every Z-report with sales has been sent.",
  draft: "No drafts are waiting for your accountant.",
  booked: "StarPay has not booked any Z-reports yet.",
  attention: "Nothing needs your attention.",
  empty: "No Z-reports without sales.",
};

/** The Z-report list by status, with the number in each. `idPrefix` ties the tabs to the panel below them. */
export default function ZReportTabs({ idPrefix, value, counts, onChange }: { idPrefix: string; value: ZReportTab; counts?: AccountingZReportCounts; onChange: (tab: ZReportTab) => void }) {
  const { t } = useT();
  const move = (e: React.KeyboardEvent, index: number) => {
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const tab = TABS[(next + TABS.length) % TABS.length];
    onChange(tab.id);
    document.getElementById(`${idPrefix}-tab-${tab.id}`)?.focus();
  };
  return (
    <div role="tablist" aria-label={t("Z-reports by status")} className="scroll-quiet flex gap-1 overflow-x-auto border-b border-t border-border px-4">
      {TABS.map(({ id, label }, index) => {
        const selected = id === value;
        const count = counts?.[id];
        const alert = id === "attention" && Boolean(count);
        return (
          <button
            key={id}
            id={`${idPrefix}-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={(e) => move(e, index)}
            className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-3 text-xs font-semibold ${selected ? "border-accent text-accent" : "border-transparent text-foreground-muted hover:text-foreground"}`}
          >
            {t(label)}{" "}
            {count === undefined ? null : (
              <span
                className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold tabular-nums ${
                  alert ? "bg-warning-subtle text-warning-foreground" : selected ? "bg-accent-subtle text-accent" : "bg-background-subtle text-foreground-muted"
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
