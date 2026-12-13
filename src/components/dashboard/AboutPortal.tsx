"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/utils/format";
import { useT } from "@/i18n";
import type { HealthCheckResponse } from "@/types/api";

/** Set at build time in next.config.ts. */
const PORTAL_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "unknown";
const NEXT_VERSION = process.env.NEXT_PUBLIC_NEXT_VERSION || "unknown";
const BUILD_TIME = process.env.NEXT_PUBLIC_BUILD_TIME || "";
const PORTAL_ENV = process.env.NODE_ENV || "production";

function Row({ label, value, testId }: { label: string; value: React.ReactNode; testId?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-t border-border first:border-t-0">
      <dt className="text-xs text-foreground-muted">{label}</dt>
      <dd className="font-mono text-xs font-semibold text-foreground text-right" data-testid={testId}>{value}</dd>
    </div>
  );
}

/**
 * Settings card with the portal and API versions, mainly for developers and support: which build
 * is running, against which backend, in which environment. "Copy" puts it all on the clipboard for
 * a bug report.
 */
export default function AboutPortal() {
  const { t } = useT();
  const [health, setHealth] = useState<HealthCheckResponse | null>(null);
  const [apiDown, setApiDown] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    api.health
      .checkHealth()
      .then((res) => {
        if (active) setHealth(res.data);
      })
      .catch(() => {
        if (active) setApiDown(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const isDev = PORTAL_ENV !== "production";
  const apiVersion = health?.version ?? (apiDown ? t("Not reachable") : "…");
  const summary = [
    `StarPay portal ${PORTAL_VERSION} (${PORTAL_ENV})`,
    `API ${health?.version ?? "?"} (${health?.environment ?? "?"})`,
    `Next.js ${NEXT_VERSION}`,
    BUILD_TIME ? `Built ${BUILD_TIME}` : "",
  ].filter(Boolean).join(" · ");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section aria-labelledby="about-portal-title" className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="about-portal-title" className="text-base font-bold text-foreground flex items-center gap-2">
            {t("About this portal")}
            {isDev ? (
              <span className="rounded-full bg-warning-subtle px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-warning-foreground">
                {t("Development")}
              </span>
            ) : null}
          </h2>
          <p className="text-xs text-foreground-muted mt-0.5">{t("Versions in use. Include them when you report a problem.")}</p>
        </div>
        <button
          type="button"
          onClick={copy}
          className="shrink-0 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover"
        >
          {copied ? t("Copied") : t("Copy version info")}
        </button>
      </div>

      <dl>
        <Row label={t("Portal version")} value={PORTAL_VERSION} testId="portal-version" />
        <Row label={t("API version")} value={apiVersion} testId="api-version" />
        <Row label={t("Portal environment")} value={PORTAL_ENV} />
        <Row label={t("API environment")} value={health?.environment ?? "…"} />
        <Row label="Next.js" value={NEXT_VERSION} />
        {BUILD_TIME ? <Row label={t("Portal built")} value={formatDateTime(BUILD_TIME)} /> : null}
        {health?.startedAt ? <Row label={t("API running since")} value={formatDateTime(health.startedAt)} /> : null}
      </dl>
    </section>
  );
}
