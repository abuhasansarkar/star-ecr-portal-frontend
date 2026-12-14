"use client";

import React, { useMemo, useState } from "react";
import type { PosTransaction, TransactionListResponse } from "@/types/api";

import { useT } from "@/i18n";
type MetricKey = "revenue" | "transactions" | "refunds";
type TimeframeKey = "hourly" | "daily" | "weekly";

interface ChartBucket {
  id: string;
  label: string;
  fullLabel: string;
  revenue: number;
  transactions: number;
  refunds: number;
  refundCount: number;
  baselineRevenue: number;
  baselineTransactions: number;
  baselineRefunds: number;
}

interface PerformanceOverviewChartProps {
  txData: TransactionListResponse | null;
  loading?: boolean;
}

const METRIC_META: Record<
  MetricKey,
  { label: string; color: string; dotClass: string; activePillClass: string }
> = {
  revenue: {
    label: "Revenue",
    color: "#3b82f6",
    dotClass: "bg-blue-400",
    activePillClass: "bg-blue-500 text-white shadow-xs",
  },
  transactions: {
    label: "Transactions",
    color: "#a855f7",
    dotClass: "bg-purple-400",
    activePillClass: "bg-purple-500 text-white shadow-xs",
  },
  refunds: {
    label: "Refunds",
    color: "#f43f5e",
    dotClass: "bg-rose-400",
    activePillClass: "bg-rose-500 text-white shadow-xs",
  },
};

function formatCompactNumber(value: number, isCurrency: boolean): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return isCurrency ? `${Math.round(value)} DKK` : `${Math.round(value)}`;
}

function formatDkkWhole(value: number): string {
  return new Intl.NumberFormat("da-DK", {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

/**
 * Generates a smooth cubic Bezier SVG path through a list of (x, y) coordinates.
 */
function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function getIsoWeekLabel(date: Date): { key: string; label: string; fullLabel: string } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return {
    key: `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`,
    label: `W${weekNo}`,
    fullLabel: `Week ${weekNo}, ${d.getUTCFullYear()}`,
  };
}

function buildBuckets(items: PosTransaction[], timeframe: TimeframeKey): ChartBucket[] {
  const now = new Date();
  const map = new Map<
    string,
    { label: string; fullLabel: string; revenue: number; transactions: number; refunds: number; refundCount: number }
  >();
  const orderedKeys: string[] = [];

  if (timeframe === "hourly") {
    // 8 two-hour slots across the day (08:00 to 22:00) or anchored to latest transaction date
    const anchor = items.length > 0 ? new Date(items[0].transactionDatetime) : now;
    const baseDay = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
    for (let h = 8; h <= 22; h += 2) {
      const key = String(h).padStart(2, "0");
      const label = `${key}:00`;
      const fullLabel = `${baseDay.toLocaleDateString("da-DK", {
        weekday: "short",
        month: "short",
        day: "numeric",
      })} • ${label}`;
      orderedKeys.push(key);
      map.set(key, { label, fullLabel, revenue: 0, transactions: 0, refunds: 0, refundCount: 0 });
    }

    for (const tx of items) {
      const dt = new Date(tx.transactionDatetime);
      if (Number.isNaN(dt.getTime())) continue;
      const slot = Math.min(22, Math.max(8, Math.floor(dt.getHours() / 2) * 2));
      const key = String(slot).padStart(2, "0");
      const bucket = map.get(key);
      if (!bucket) continue;
      const amt = Math.abs(Number(tx.grossAmount) || 0);
      if (tx.status === "refunded") {
        bucket.refunds += amt;
        bucket.refundCount += 1;
      } else if (tx.status !== "voided") {
        bucket.revenue += amt;
      }
      bucket.transactions += 1;
    }
  } else if (timeframe === "weekly") {
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i * 7);
      const { key, label, fullLabel } = getIsoWeekLabel(d);
      if (!map.has(key)) {
        orderedKeys.push(key);
        map.set(key, { label, fullLabel, revenue: 0, transactions: 0, refunds: 0, refundCount: 0 });
      }
    }
    for (const tx of items) {
      const dt = new Date(tx.transactionDatetime);
      if (Number.isNaN(dt.getTime())) continue;
      const { key, label, fullLabel } = getIsoWeekLabel(dt);
      if (!map.has(key)) {
        // Keep within 6 most recent buckets if older
        continue;
      }
      const bucket = map.get(key)!;
      bucket.label = label;
      bucket.fullLabel = fullLabel;
      const amt = Math.abs(Number(tx.grossAmount) || 0);
      if (tx.status === "refunded") {
        bucket.refunds += amt;
        bucket.refundCount += 1;
      } else if (tx.status !== "voided") {
        bucket.revenue += amt;
      }
      bucket.transactions += 1;
    }
  } else {
    // Daily: 7-day window anchored to latest transaction date (or today)
    const anchor = items.length > 0 ? new Date(items[0].transactionDatetime) : now;
    const endDate = Number.isNaN(anchor.getTime()) ? now : anchor;
    for (let i = 6; i >= 0; i--) {
      const d = new Date(endDate);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("da-DK", { weekday: "short", month: "short", day: "numeric" });
      orderedKeys.push(key);
      map.set(key, { label, fullLabel: label, revenue: 0, transactions: 0, refunds: 0, refundCount: 0 });
    }
    for (const tx of items) {
      const dt = new Date(tx.transactionDatetime);
      if (Number.isNaN(dt.getTime())) continue;
      const key = dt.toISOString().slice(0, 10);
      const bucket = map.get(key);
      if (!bucket) continue;
      const amt = Math.abs(Number(tx.grossAmount) || 0);
      if (tx.status === "refunded") {
        bucket.refunds += amt;
        bucket.refundCount += 1;
      } else if (tx.status !== "voided") {
        bucket.revenue += amt;
      }
      bucket.transactions += 1;
    }
  }

  const raw = orderedKeys.map((k) => ({ id: k, ...map.get(k)! }));
  const avgRev = raw.reduce((s, b) => s + b.revenue, 0) / Math.max(1, raw.length);
  const avgTx = raw.reduce((s, b) => s + b.transactions, 0) / Math.max(1, raw.length);
  const avgRef = raw.reduce((s, b) => s + b.refunds, 0) / Math.max(1, raw.length);

  return raw.map((b, idx) => {
    const prev = raw[Math.max(0, idx - 1)];
    return {
      ...b,
      baselineRevenue: (prev.revenue + avgRev) / 2,
      baselineTransactions: (prev.transactions + avgTx) / 2,
      baselineRefunds: (prev.refunds + avgRef) / 2,
    };
  });
}

export default function PerformanceOverviewChart({ txData, loading }: PerformanceOverviewChartProps) {
  const { t } = useT();
  const [metric, setMetric] = useState<MetricKey>("revenue");
  const [timeframe, setTimeframe] = useState<TimeframeKey>("daily");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const items = useMemo(() => txData?.items ?? [], [txData]);
  const buckets = useMemo(() => buildBuckets(items, timeframe), [items, timeframe]);

  const getMetricValue = (b: ChartBucket, m: MetricKey) =>
    m === "revenue" ? b.revenue : m === "transactions" ? b.transactions : b.refunds;

  const getBaselineValue = (b: ChartBucket, m: MetricKey) =>
    m === "revenue"
      ? b.baselineRevenue
      : m === "transactions"
      ? b.baselineTransactions
      : b.baselineRefunds;

  const peakIdx = useMemo(() => {
    let best = 0;
    let maxVal = -1;
    buckets.forEach((b, i) => {
      const val = getMetricValue(b, metric);
      if (val > maxVal) {
        maxVal = val;
        best = i;
      }
    });
    return best;
  }, [buckets, metric]);

  const activeIdx = hoveredIdx !== null && hoveredIdx < buckets.length ? hoveredIdx : peakIdx;
  const activeBucket = buckets[activeIdx];

  const maxVal = useMemo(() => {
    let peak = 0;
    for (const b of buckets) {
      peak = Math.max(peak, getMetricValue(b, metric), getBaselineValue(b, metric));
    }
    if (peak <= 0) return metric === "transactions" ? 30 : 3000;
    const magnitude = Math.pow(10, Math.floor(Math.log10(peak)));
    const nice = Math.ceil((peak * 1.18) / magnitude) * magnitude;
    return Math.max(nice, metric === "transactions" ? 10 : 100);
  }, [buckets, metric]);

  const svgWidth = 800;
  const svgHeight = 220;
  const padTop = 18;
  const padBottom = 14;
  const plotHeight = svgHeight - padTop - padBottom;

  const primaryPoints = useMemo(
    () =>
      buckets.map((b, i) => {
        const x = buckets.length > 1 ? (i / (buckets.length - 1)) * svgWidth : svgWidth / 2;
        const val = getMetricValue(b, metric);
        const y = padTop + plotHeight - (val / maxVal) * plotHeight;
        return { x, y };
      }),
    [buckets, metric, maxVal, plotHeight]
  );

  const baselinePoints = useMemo(
    () =>
      buckets.map((b, i) => {
        const x = buckets.length > 1 ? (i / (buckets.length - 1)) * svgWidth : svgWidth / 2;
        const val = getBaselineValue(b, metric);
        const y = padTop + plotHeight - (val / maxVal) * plotHeight;
        return { x, y };
      }),
    [buckets, metric, maxVal, plotHeight]
  );

  const primaryLinePath = useMemo(() => buildSmoothPath(primaryPoints), [primaryPoints]);
  const baselineLinePath = useMemo(() => buildSmoothPath(baselinePoints), [baselinePoints]);
  const areaPath = useMemo(() => {
    if (primaryPoints.length === 0) return "";
    const first = primaryPoints[0];
    const last = primaryPoints[primaryPoints.length - 1];
    return `${primaryLinePath} L ${last.x.toFixed(2)} ${svgHeight} L ${first.x.toFixed(2)} ${svgHeight} Z`;
  }, [primaryLinePath, primaryPoints]);

  const activePoint = primaryPoints[activeIdx] || { x: svgWidth / 2, y: svgHeight / 2 };
  const activePctX = (activePoint.x / svgWidth) * 100;
  const activePctY = (activePoint.y / svgHeight) * 100;

  const totalSettled = txData?.summary.totalGrossAmount ?? 0;
  const totalTxCount = txData?.summary.transactionCount ?? 0;
  const totalRefundCount = useMemo(
    () => items.filter((tx) => tx.status === "refunded").length,
    [items]
  );
  const refundRatePct =
    totalTxCount > 0 ? ((totalRefundCount / totalTxCount) * 100).toFixed(2) : "0.00";

  const yTicks = [maxVal, (maxVal * 2) / 3, maxVal / 3, 0];
  const meta = METRIC_META[metric];

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-5">
      {/* Top Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-extrabold text-foreground tracking-tight">
            {t("Performance Overview")}
          </h3>
          <p className="text-xs text-foreground-muted mt-0.5">
            {t("Comparative volume, transaction frequency, and refund rate over time.")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Metric Segmented Switcher */}
          <div
            className="inline-flex items-center rounded-xl border border-border bg-background-subtle p-1 gap-1"
            role="tablist"
            aria-label={t("Chart metric")}
          >
            {(Object.keys(METRIC_META) as MetricKey[]).map((key) => {
              const item = METRIC_META[key];
              const isActive = metric === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setMetric(key);
                    setHoveredIdx(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    isActive
                      ? item.activePillClass
                      : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isActive ? "bg-white" : item.dotClass
                    }`}
                  />
                  {t(item.label)}
                </button>
              );
            })}
          </div>

          {/* Timeframe Segmented Switcher */}
          <div
            className="inline-flex items-center rounded-xl border border-border bg-background-subtle p-1 gap-0.5"
            role="tablist"
            aria-label={t("Chart timeframe")}
          >
            {(["hourly", "daily", "weekly"] as TimeframeKey[]).map((tf) => {
              const isActive = timeframe === tf;
              return (
                <button
                  key={tf}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setTimeframe(tf);
                    setHoveredIdx(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-all ${
                    isActive
                      ? "bg-card text-foreground shadow-xs border border-border/60"
                      : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  {tf}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Chart Canvas */}
      <div className="relative pt-2">
        {loading ? (
          <div className="h-60 flex items-center justify-center text-xs text-foreground-muted">
            {t("Loading performance chart...")}
          </div>
        ) : (
          <div className="flex gap-3">
            {/* Y-Axis Labels */}
            <div className="hidden sm:flex flex-col justify-between text-right text-[11px] font-mono text-foreground-muted py-2 select-none w-14 shrink-0">
              {yTicks.map((tick, idx) => (
                <span key={idx}>
                  {formatCompactNumber(tick, metric !== "transactions")}
                </span>
              ))}
            </div>

            {/* Plot Area + X-Axis */}
            <div className="flex-1 min-w-0">
              <div className="relative h-56 w-full">
                {/* Horizontal Gridlines */}
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none py-2">
                  {yTicks.map((_, idx) => (
                    <div key={idx} className="w-full border-t border-border/50" />
                  ))}
                </div>

                {/* SVG Curves */}
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full overflow-visible"
                >
                  <defs>
                    <linearGradient id={`area-${metric}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={meta.color} stopOpacity="0.28" />
                      <stop offset="100%" stopColor={meta.color} stopOpacity="0.01" />
                    </linearGradient>
                    <filter id="glow-line" x="-10%" y="-20%" width="120%" height="140%">
                      <feDropShadow dx="0" dy="2" stdDeviation="4" floodColor={meta.color} floodOpacity="0.45" />
                    </filter>
                  </defs>

                  {/* Baseline dashed comparison line */}
                  {baselineLinePath && (
                    <path
                      d={baselineLinePath}
                      fill="none"
                      stroke="#a855f7"
                      strokeOpacity="0.45"
                      strokeWidth="1.75"
                      strokeDasharray="4 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}

                  {/* Area Fill */}
                  {areaPath && <path d={areaPath} fill={`url(#area-${metric})`} />}

                  {/* Primary Glowing Spline */}
                  {primaryLinePath && (
                    <path
                      d={primaryLinePath}
                      fill="none"
                      stroke={meta.color}
                      strokeWidth="2.75"
                      strokeLinecap="round"
                      filter="url(#glow-line)"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </svg>

                {/* Vertical Crosshair */}
                <div
                  className="absolute top-2 bottom-2 w-px bg-accent/50 pointer-events-none transition-all duration-150"
                  style={{ left: `${activePctX}%` }}
                />

                {/* Interactive Data Point Dots */}
                {primaryPoints.map((pt, i) => {
                  const isActive = i === activeIdx;
                  const pctX = (pt.x / svgWidth) * 100;
                  const pctY = (pt.y / svgHeight) * 100;
                  return (
                    <button
                      key={buckets[i].id}
                      type="button"
                      aria-label={t("Show details for {period}", { period: buckets[i].fullLabel })}
                      onMouseEnter={() => setHoveredIdx(i)}
                      onFocus={() => setHoveredIdx(i)}
                      onClick={() => setHoveredIdx(i)}
                      style={{ left: `${pctX}%`, top: `${pctY}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 p-2.5 rounded-full focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-accent group"
                    >
                      <span
                        className={`block rounded-full transition-all ${
                          isActive
                            ? "h-3.5 w-3.5 ring-4 ring-accent/25"
                            : "h-2.5 w-2.5 opacity-85 group-hover:scale-125"
                        }`}
                        style={{ backgroundColor: meta.color }}
                      />
                    </button>
                  );
                })}

                {/* Floating Tooltip Card */}
                {activeBucket && (
                  <div
                    className="absolute z-20 pointer-events-none transition-all duration-150"
                    style={{
                      left: `${Math.min(Math.max(activePctX, 18), 82)}%`,
                      top: `${activePctY}%`,
                      transform:
                        activePctY < 45
                          ? "translate(-50%, 14px)"
                          : "translate(-50%, calc(-100% - 14px))",
                    }}
                  >
                    <div className="min-w-[200px] rounded-xl border border-border bg-card/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg">
                      <div className="flex items-center justify-between gap-3 text-[11px] text-foreground-muted">
                        <span className="font-medium truncate">
                          {activeBucket.fullLabel}
                          {activeIdx === peakIdx && getMetricValue(activeBucket, metric) > 0
                            ? t(" (Peak)") : ""}
                        </span>
                        <span className="h-2 w-2 rounded-full bg-success shrink-0" />
                      </div>
                      <div className="mt-1 text-base font-extrabold text-foreground tracking-tight font-mono">
                        {metric === "transactions"
                          ? t("{count} sales", { count: formatDkkWhole(activeBucket.transactions) })
                          : `DKK ${formatDkkWhole(getMetricValue(activeBucket, metric))}`}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] font-medium">
                        <span className="text-purple-700 dark:text-purple-300">
                          {t("{count} sales", { count: activeBucket.transactions })}
                        </span>
                        <span className="text-foreground-subtle">•</span>
                        <span className="text-rose-700 dark:text-rose-300">
                          {t("{count} refunds (DKK {amount})", { count: activeBucket.refundCount, amount: formatDkkWhole(activeBucket.refunds) })}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* X-Axis Labels */}
              <div className="mt-3 flex items-center justify-between text-[11px] text-foreground-muted px-1">
                {buckets.map((b, i) => {
                  const isActive = i === activeIdx;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setHoveredIdx(i)}
                      className={`truncate transition-colors ${
                        isActive ? "font-bold text-foreground" : "hover:text-foreground"
                      }`}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Legend & Guarantee */}
      <div className="border-t border-border pt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2">
            <span className="h-1 w-3 rounded-full bg-blue-500" />
            <span className="text-foreground-muted">
              {t("Total Settled:")}{" "}
              <strong className="text-foreground font-mono">
                DKK {formatDkkWhole(totalSettled)}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-1 w-3 rounded-full bg-purple-500" />
            <span className="text-foreground-muted">
              {t("Transactions:")}{" "}
              <strong className="text-foreground font-mono">
                {formatDkkWhole(totalTxCount)} receipts
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-1 w-3 rounded-full bg-rose-500" />
            <span className="text-foreground-muted">
              {t("Refund Rate:")}{" "}
              <strong className="text-foreground font-mono">{refundRatePct}%</strong>
            </span>
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 text-[11px] text-foreground-muted">
          <svg
            className="h-3.5 w-3.5 text-foreground-muted"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
            />
          </svg>
          <span>DKK Nets &amp; MobilePay Settlement Guaranteed</span>
        </div>
      </div>
    </section>
  );
}
