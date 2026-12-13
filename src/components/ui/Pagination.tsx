"use client";

import React, { useEffect } from "react";
import { useT } from "@/i18n";

export const PAGE_SIZES = [25, 50, 100] as const;

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPageChange: (page: number) => void;
  /** When given, a rows-per-page picker is shown; the page should go back to 1. */
  onLimitChange?: (limit: number) => void;
  disabled?: boolean;
}

/** Page numbers to show: always the first and last, the current one with a neighbour on each side, gaps as null. */
export function pageItems(page: number, totalPages: number): (number | null)[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const wanted = new Set([1, totalPages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => wanted.add(n));
  if (page >= totalPages - 2) [totalPages - 3, totalPages - 2, totalPages - 1].forEach((n) => wanted.add(n));
  const sorted = [...wanted].filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}

const navBtn =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-border bg-card px-2 text-xs font-semibold text-foreground hover:bg-card-hover disabled:cursor-not-allowed disabled:opacity-40";

/** "Showing 51–100 of 230" with first/previous/numbers/next/last and an optional rows-per-page picker. */
export default function Pagination({ page, totalPages, total, limit, onPageChange, onLimitChange, disabled = false }: PaginationProps) {
  const { t } = useT();
  const pages = Math.max(1, totalPages);
  // Rows removed from the last page (paused, filtered out…) can leave the current page past the
  // end: step back to the last page that still exists instead of showing an empty list.
  useEffect(() => {
    if (total > 0 && page > pages) onPageChange(pages);
  }, [page, pages, total, onPageChange]);
  if (total <= 0) return null;
  const current = Math.min(Math.max(1, page), pages);
  const from = (current - 1) * limit + 1;
  const to = Math.min(current * limit, total);
  const go = (p: number) => {
    if (!disabled && p !== current && p >= 1 && p <= pages) onPageChange(p);
  };

  return (
    <nav
      aria-label={t("Pagination")}
      className="flex flex-col gap-3 border-t border-border px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-wrap items-center gap-3 text-foreground-muted">
        <span data-testid="pagination-range">
          {t("Showing {from}–{to} of {total}", { from, to, total })}
        </span>
        {onLimitChange ? (
          <label className="inline-flex items-center gap-1.5">
            <span>{t("Rows per page")}</span>
            <select
              value={limit}
              disabled={disabled}
              onChange={(e) => onLimitChange(Number(e.target.value))}
              className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-semibold text-foreground"
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {pages > 1 ? (
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" className={navBtn} onClick={() => go(1)} disabled={disabled || current === 1} aria-label={t("First page")}>«</button>
          <button type="button" className={navBtn} onClick={() => go(current - 1)} disabled={disabled || current === 1} aria-label={t("Previous page")}>‹</button>
          {pageItems(current, pages).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-foreground-subtle">…</span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => go(p)}
                disabled={disabled}
                aria-label={t("Page {page}", { page: p })}
                aria-current={p === current ? "page" : undefined}
                className={p === current ? `${navBtn} border-accent bg-accent text-white hover:bg-accent` : navBtn}
              >
                {p}
              </button>
            )
          )}
          <button type="button" className={navBtn} onClick={() => go(current + 1)} disabled={disabled || current === pages} aria-label={t("Next page")}>›</button>
          <button type="button" className={navBtn} onClick={() => go(pages)} disabled={disabled || current === pages} aria-label={t("Last page")}>»</button>
        </div>
      ) : null}
    </nav>
  );
}
