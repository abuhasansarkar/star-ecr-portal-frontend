import type { SalesAnalyticsRow } from "@/types/api";
import { addDays, formatDay, isoWeek, weekStart } from "@/utils/danishDate";

export type Timeframe = "hourly" | "daily" | "weekly";

export interface Figures {
  /** Sales before refunds, in DKK. */
  revenue: number;
  sales: number;
  /** Money paid back, as a positive amount. */
  refunds: number;
  refundCount: number;
}

export interface PerformanceBucket extends Figures {
  id: string;
  label: string;
  fullLabel: string;
  /** The same figures one period earlier (last week, or the six weeks before). */
  previous: Figures;
}

export interface PerformanceQuery {
  groupBy: "day" | "hour";
  /** The period on screen, and the one it is compared with. */
  current: { from: string; to: string };
  previous: { from: string; to: string };
}

const WEEKS = 6;
const EMPTY: Figures = { revenue: 0, sales: 0, refunds: 0, refundCount: 0 };


export function performanceQuery(timeframe: Timeframe, today: string): PerformanceQuery {
  if (timeframe === "hourly") {
    const lastWeek = addDays(today, -7);
    return { groupBy: "hour", current: { from: today, to: today }, previous: { from: lastWeek, to: lastWeek } };
  }
  if (timeframe === "daily") {
    return { groupBy: "day", current: { from: addDays(today, -6), to: today }, previous: { from: addDays(today, -13), to: addDays(today, -7) } };
  }
  const start = addDays(weekStart(today), -7 * (WEEKS - 1));
  return { groupBy: "day", current: { from: start, to: today }, previous: { from: addDays(start, -7 * WEEKS), to: addDays(start, -1) } };
}

function add(a: Figures, row: SalesAnalyticsRow): Figures {
  return {
    revenue: a.revenue + (row.saleAmount ?? 0),
    sales: a.sales + (row.saleCount ?? 0),
    refunds: a.refunds + Math.abs(row.refundAmount ?? 0),
    refundCount: a.refundCount + (row.refundCount ?? 0),
  };
}

export const sumFigures = (list: Figures[]): Figures =>
  list.reduce((a, b) => ({ revenue: a.revenue + b.revenue, sales: a.sales + b.sales, refunds: a.refunds + b.refunds, refundCount: a.refundCount + b.refundCount }), EMPTY);

/** Turns the report rows of both periods into the points on the chart, with empty days and hours as 0. */
export function buildPerformance(
  timeframe: Timeframe,
  today: string,
  current: SalesAnalyticsRow[],
  previous: SalesAnalyticsRow[],
  { locale, weekLabel }: { locale: string; weekLabel: (week: number) => string }
): PerformanceBucket[] {
  const collect = (rows: SalesAnalyticsRow[], slot: (key: string) => string) => {
    const out = new Map<string, Figures>();
    for (const row of rows) out.set(slot(row.key), add(out.get(slot(row.key)) ?? EMPTY, row));
    return out;
  };

  if (timeframe === "hourly") {
    const slot = (key: string) => String(Math.floor(Number(key) / 2) * 2).padStart(2, "0");
    const now = collect(current, slot);
    const before = collect(previous, slot);
    const day = formatDay(today, { weekday: "short", day: "numeric", month: "short" }, locale);
    return Array.from({ length: 12 }, (_, i) => {
      const id = String(i * 2).padStart(2, "0");
      const end = String(i * 2 + 2).padStart(2, "0");
      return { id, label: id, fullLabel: `${day} ${id}:00–${end}:00`, ...(now.get(id) ?? EMPTY), previous: before.get(id) ?? EMPTY };
    });
  }

  if (timeframe === "daily") {
    const now = collect(current, (k) => k);
    const before = collect(previous, (k) => k);
    return Array.from({ length: 7 }, (_, i) => {
      const id = addDays(today, i - 6);
      return {
        id,
        label: formatDay(id, { weekday: "short", day: "numeric" }, locale),
        fullLabel: formatDay(id, { weekday: "long", day: "numeric", month: "long" }, locale),
        ...(now.get(id) ?? EMPTY),
        previous: before.get(addDays(id, -7)) ?? EMPTY,
      };
    });
  }

  const now = collect(current, weekStart);
  const before = collect(previous, weekStart);
  return Array.from({ length: WEEKS }, (_, i) => {
    const id = addDays(weekStart(today), -7 * (WEEKS - 1 - i));
    const { year, week } = isoWeek(id);
    return { id, label: weekLabel(week), fullLabel: `${weekLabel(week)}, ${year}`, ...(now.get(id) ?? EMPTY), previous: before.get(addDays(id, -7 * WEEKS)) ?? EMPTY };
  });
}
