"use client";

import React, { useEffect } from "react";
import Link from "next/link";

import { useT } from "@/i18n";
export default function GlobalSegmentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useT();
  useEffect(() => {
    console.error("Unhandled application error:", error);
  }, [error]);

  return (
    <div className="flex flex-1 min-h-[75vh] items-center justify-center px-4 py-16 bg-background">
      <div className="max-w-md w-full rounded-2xl border border-error/30 bg-card p-8 text-center shadow-sm space-y-5">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-error-subtle text-error">
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
            />
          </svg>
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-extrabold tracking-tight text-foreground">
            {t("Something went wrong")}
          </h1>
          <p className="text-xs sm:text-sm text-foreground-muted leading-relaxed">
            {t("An unexpected error occurred while rendering this view. You can retry or return to the portal home.")}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent/90 transition-colors shadow-xs"
          >
            {t("Try Again")}
          </button>
          <Link
            href="/"
            className="w-full sm:w-auto rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-card-hover transition-colors"
          >
            {t("Return Home")}
          </Link>
        </div>
      </div>
    </div>
  );
}
