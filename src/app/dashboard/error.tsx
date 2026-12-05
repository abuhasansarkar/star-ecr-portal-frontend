"use client";

import React, { useEffect } from "react";
import Link from "next/link";

import { useT } from "@/i18n";
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useT();
  useEffect(() => {
    console.error("Dashboard view error:", error);
  }, [error]);

  return (
    <div className="flex flex-1 min-h-[60vh] items-center justify-center px-4 py-12">
      <div className="max-w-md w-full rounded-2xl border border-error/30 bg-card p-7 text-center shadow-xs space-y-4">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-error-subtle text-error">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-foreground">{t("Unable to load dashboard view")}</h2>
          <p className="text-xs text-foreground-muted leading-relaxed">
            {t("A temporary error occurred while loading this merchant section.")}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 transition-colors"
          >
            {t("Retry")}
          </button>
          <Link
            href="/dashboard"
            className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors"
          >
            {t("Overview")}
          </Link>
        </div>
      </div>
    </div>
  );
}
