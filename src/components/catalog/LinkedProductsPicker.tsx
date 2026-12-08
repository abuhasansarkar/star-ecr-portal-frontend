"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDkk } from "@/utils/format";
import { useT } from "@/i18n";
import type { Product, ProductLink } from "@/types/api";

export const MAX_LINKS = 5;

/**
 * Products sold automatically with this one, at the same quantity and on their own receipt line
 * (e.g. bottle deposit with a drink). Saved together with the product.
 */
export default function LinkedProductsPicker({
  productId,
  links,
  onChange,
}: {
  productId: string | null;
  links: ProductLink[];
  onChange: (links: ProductLink[]) => void;
}) {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);
      api.products
        .list({ q, limit: 8 })
        .then((res) => {
          if (active) setResults(res.data.items);
        })
        .catch(() => {
          if (active) setResults([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const linkedIds = new Set(links.map((l) => l.id));
  const visibleResults = query.trim().length < 2 ? [] : results.filter((p) => p.id !== productId && !linkedIds.has(p.id));
  const full = links.length >= MAX_LINKS;

  const add = (p: Product) => {
    if (full) return;
    onChange([...links, { id: p.id, name: p.name, barcode: p.barcode, salePrice: p.salePrice, isActive: p.isActive }]);
    setQuery("");
    setResults([]);
  };

  return (
    <fieldset className="rounded-xl border border-border bg-background-subtle p-3">
      <legend className="px-1 text-xs font-semibold text-foreground">{t("Linked products")}</legend>
      <p className="mb-2 text-[11px] text-foreground-muted">
        {t("Added automatically to the basket with this product, same quantity, e.g. bottle deposit 1,00 DKK with a drink.")}
      </p>

      {links.length > 0 ? (
        <ul className="mb-2 space-y-1.5" aria-label={t("Linked products")}>
          {links.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-xs">
              <span className="min-w-0 truncate">
                <span className="font-semibold text-foreground">{l.name}</span>{" "}
                <span className="font-mono text-foreground-muted">{l.barcode}</span>
                {!l.isActive ? <span className="ml-2 text-warning">{t("(inactive, not added)")}</span> : null}
              </span>
              <span className="flex shrink-0 items-center gap-3">
                <span className="font-mono font-semibold text-foreground">+ {formatDkk(l.salePrice)}</span>
                <button
                  type="button"
                  onClick={() => onChange(links.filter((x) => x.id !== l.id))}
                  aria-label={t("Remove {name}", { name: l.name })}
                  className="text-foreground-muted hover:text-error"
                >
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {full ? (
        <p className="text-[11px] text-foreground-muted">{t("At most {max} linked products.", { max: MAX_LINKS })}</p>
      ) : (
        <div className="relative">
          <label htmlFor="linked-product-search" className="sr-only">
            {t("Search product to link")}
          </label>
          <input
            id="linked-product-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("Search product to link (name or barcode)")}
            className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:border-accent focus:outline-none"
          />
          {query.trim().length >= 2 ? (
            <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-border bg-card shadow-sm">
              {searching && visibleResults.length === 0 ? (
                <div className="px-3 py-2 text-xs text-foreground-muted">{t("Searching...")}</div>
              ) : visibleResults.length === 0 ? (
                <div className="px-3 py-2 text-xs text-foreground-muted">{t("No matching products")}</div>
              ) : (
                visibleResults.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => add(p)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-xs hover:bg-card-hover"
                  >
                    <span className="truncate">
                      {p.name} <span className="font-mono text-foreground-muted">{p.barcode}</span>
                    </span>
                    <span className="font-mono text-foreground-muted">{formatDkk(p.salePrice)}</span>
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>
      )}
    </fieldset>
  );
}
