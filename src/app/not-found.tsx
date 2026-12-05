"use client";

import Link from "next/link";

import { useT } from "@/i18n";
export default function NotFound() {
  const { t } = useT();
  return (
    <div className="flex flex-1 min-h-[75vh] items-center justify-center px-4 py-16 bg-background">
      <div className="max-w-md w-full rounded-2xl border border-border bg-card p-8 text-center shadow-sm space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10 text-accent font-mono text-xl font-extrabold">
          404
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            {t("Page not found")}
          </h1>
          <p className="text-sm text-foreground-muted leading-relaxed">
            {t("The StarPay page you requested does not exist or may have been moved.")}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link
            href="/dashboard"
            className="w-full sm:w-auto rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent/90 transition-colors shadow-xs"
          >
            {t("Go to Dashboard")}
          </Link>
          <Link
            href="/"
            className="w-full sm:w-auto rounded-xl border border-border bg-card px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-card-hover transition-colors"
          >
            {t("Back to Home")}
          </Link>
        </div>
      </div>
    </div>
  );
}
