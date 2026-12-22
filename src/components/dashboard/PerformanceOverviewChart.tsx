"use client";

import React, { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { danishDay } from "@/utils/danishDate";
import { getErrorMessage } from "@/utils/format";
import { buildPerformance, performanceQuery, sumFigures, type Figures, type Timeframe } from "@/utils/performance";
import type { SalesAnalyticsRow } from "@/types/api";

import { useT } from "@/i18n";
type MetricKey = "revenue" | "transactions" | "refunds";

interface PerformanceOverviewChartProps {
  /** Changes when the page is refreshed, so the chart loads again. */
  refreshKey?: number;
}

const TIMEFRAMES: { key: Timeframe; label: string; compared: string }[] = [
  { key: "hourly", label: "Today", compared: "Dashed line: the same weekday last week" },
  { key: "daily", label: "7 days", compared: "Dashed line: the 7 days before" },
  { key: "weekly", label: "6 weeks", compared: "Dashed line: the 6 weeks before" },
];

const metricValue = (f: Figures, m: MetricKey) => (m === "revenue" ? f.revenue : m === "transactions" ? f.sales : f.refunds);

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
    label: "Sales",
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
    // Kept between the two points, so the curve never dips below zero or above a peak.
    const within = (y: number) => Math.min(Math.max(y, Math.min(p1.y, p2.y)), Math.max(p1.y, p2.y));
    const cp1y = within(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = within(p2.y - (p3.y - p1.y) / 6);

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/**
 * Sales, number of sales and refunds over time, from the server's sales report: live receipts only,
 * Danish days, and every receipt in the period. Compared with the period before.
 */
export default function PerformanceOverviewChart({ refreshKey = 0 }: PerformanceOverviewChartProps) {
  const { t, lang } = useT();
  const [metric, setMetric] = useState<MetricKey>("revenue");
  const [timeframe, setTimeframe] = useState<Timeframe>("daily");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [data, setData] = useState<{ timeframe: Timeframe; today: string; current: SalesAnalyticsRow[]; previous: SalesAnalyticsRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const today = danishDay();
    const q = performanceQuery(timeframe, today);
    Promise.all([api.reports.sales({ ...q.current, groupBy: q.groupBy }), api.reports.sales({ ...q.previous, groupBy: q.groupBy })])
      .then(([current, previous]) => {
        if (!active) return;
        setError(null);
        setData({ timeframe, today, current: current.data.rows, previous: previous.data.rows });
      })
      .catch((err: unknown) => {
        if (active) setError(getErrorMessage(err, t("The chart could not be loaded.")));
      });
    return () => {
      active = false;
    };
  }, [timeframe, refreshKey, t]);

  // Figures of another timeframe are never shown under the new one.
  const loading = data?.timeframe !== timeframe;
  const buckets = useMemo(
    () =>
      data
        ? buildPerformance(data.timeframe, data.today, data.current, data.previous, {
            locale: lang === "da" ? "da-DK" : "en-GB",
            weekLabel: (week) => t("Week {week}", { week }),
          })
        : [],
    [data, lang, t]
  );

  const peakIdx = useMemo(() => {
    let best = 0;
    let maxVal = -1;
    buckets.forEach((b, i) => {
      const val = metricValue(b, metric);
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
      peak = Math.max(peak, metricValue(b, metric), metricValue(b.previous, metric));
    }
    if (peak <= 0) return metric === "transactions" ? 10 : 1000;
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
        const val = metricValue(b, metric);
        const y = padTop + plotHeight - (val / maxVal) * plotHeight;
        return { x, y };
      }),
    [buckets, metric, maxVal, plotHeight]
  );

  const baselinePoints = useMemo(
    () =>
      buckets.map((b, i) => {
        const x = buckets.length > 1 ? (i / (buckets.length - 1)) * svgWidth : svgWidth / 2;
        const val = metricValue(b.previous, metric);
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

  const totals = useMemo(() => sumFigures(buckets), [buckets]);
  const refundRatePct = (totals.sales > 0 ? (totals.refundCount / totals.sales) * 100 : 0).toLocaleString("da-DK", { maximumFractionDigits: 1 });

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
            {t("Live sales incl. VAT, without training receipts.")}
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
            {TIMEFRAMES.map(({ key: tf, label }) => {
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
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    isActive
                      ? "bg-card text-foreground shadow-xs border border-border/60"
                      : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  {t(label)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Chart Canvas */}
      <div className="relative pt-2">
        {error ? (
          <div role="alert" className="h-60 flex items-center justify-center text-xs text-error-foreground">
            {error}
          </div>
        ) : loading ? (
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
                      // Half the card's width from either edge, so it stays inside the chart on phones too.
                      left: `clamp(6.5rem, ${activePctX}%, calc(100% - 6.5rem))`,
                      top: `${activePctY}%`,
                      transform:
                        activePctY < 45
                          ? "translate(-50%, 14px)"
                          : "translate(-50%, calc(-100% - 14px))",
                    }}
                  >
                    <div className="w-52 rounded-xl border border-border bg-card/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg">
                      <div className="flex items-center justify-between gap-3 text-[11px] text-foreground-muted">
                        <span className="font-medium truncate">
                          {activeBucket.fullLabel}
                          {activeIdx === peakIdx && metricValue(activeBucket, metric) > 0
                            ? t(" (Peak)") : ""}
                        </span>
                        <span className="h-2 w-2 rounded-full bg-success shrink-0" />
                      </div>
                      <div className="mt-1 text-base font-extrabold text-foreground tracking-tight font-mono">
                        {metric === "transactions"
                          ? t("{count} sales", { count: formatDkkWhole(activeBucket.sales) })
                          : `${formatDkkWhole(metricValue(activeBucket, metric))} DKK`}
                      </div>
                      <div className="text-[11px] text-foreground-muted">
                        {t("Before: {amount}", {
                          amount: `${formatDkkWhole(metricValue(activeBucket.previous, metric))}${metric === "transactions" ? "" : " DKK"}`,
                        })}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] font-medium">
                        <span className="text-purple-700 dark:text-purple-300">
                          {t("{count} sales", { count: activeBucket.sales })}
                        </span>
                        <span className="text-foreground-subtle">•</span>
                        <span className="text-rose-700 dark:text-rose-300">
                          {t("{count} refunds ({amount} DKK)", { count: activeBucket.refundCount, amount: formatDkkWhole(activeBucket.refunds) })}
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
              {t("Sales in the period:")}{" "}
              <strong className="text-foreground font-mono">
                {formatDkkWhole(totals.revenue)} DKK
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-1 w-3 rounded-full bg-purple-500" />
            <span className="text-foreground-muted">
              {t("Number of sales:")}{" "}
              <strong className="text-foreground font-mono">
                {formatDkkWhole(totals.sales)}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-1 w-3 rounded-full bg-rose-500" />
            <span className="text-foreground-muted">
              {t("Refunds:")}{" "}
              <strong className="text-foreground font-mono">
                {formatDkkWhole(totals.refunds)} DKK ({refundRatePct}%)
              </strong>
            </span>
          </div>
        </div>

        <div className="text-[11px] text-foreground-muted">{t(TIMEFRAMES.find((f) => f.key === timeframe)?.compared ?? "")}</div>
      </div>
    </section>
  );
}
