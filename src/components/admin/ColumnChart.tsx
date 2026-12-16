"use client";

import { useId, useState } from "react";
import { useT } from "@/i18n";
import { useLabels } from "./platform";

export type Point = { bucket: string; value: number };

/** Rounds up to 1, 2 or 5 times a power of ten, so the axis ends on a readable number. */
function niceMax(value: number) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 2, 5, 10].find((step) => step * power >= value) ?? 10) * power;
}

/** "2026-12-16" or "2026-12" as a short date in the chosen language. */
function bucketLabel(bucket: string, lang: string) {
  const month = bucket.length === 7;
  return new Date(`${bucket}${month ? "-01" : ""}T12:00:00`).toLocaleDateString(lang === "da" ? "da-DK" : "en-GB", month ? { month: "short", year: "numeric" } : { day: "numeric", month: "short" });
}

/** One measure over time: a column per day or month, values on hover and focus, and the same data as a table. */
export default function ColumnChart({ title, total, points, format, axis = format }: { title: string; total: string; points: Point[]; format: (value: number) => string; axis?: (value: number) => string }) {
  const l = useLabels();
  const { lang } = useT();
  const titleId = useId();
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const shown = active === null ? null : points[active];
  return (
    <figure aria-labelledby={titleId} className="rounded-2xl border border-border bg-card p-5 shadow-xs">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span id={titleId} className="text-sm font-bold text-foreground">
          {title}
        </span>
        <span className="text-xs tabular-nums text-foreground-muted">{shown ? `${bucketLabel(shown.bucket, lang)}: ${format(shown.value)}` : total}</span>
      </figcaption>
      <div className="relative mt-5 h-40" onMouseLeave={() => setActive(null)}>
        {[1, 0.5, 0].map((share) => (
          <div key={share} aria-hidden="true" className="pointer-events-none absolute inset-x-0 border-t border-border" style={{ bottom: `${share * 100}%` }}>
            {share ? <span className="absolute right-0 top-0.5 text-[10px] tabular-nums text-foreground-subtle">{axis(max * share)}</span> : null}
          </div>
        ))}
        <div className="absolute inset-0 flex items-end gap-0.5 pr-16">
          {points.map((point, index) => (
            <button
              key={point.bucket}
              type="button"
              // The whole column height reacts, not only the visible part.
              className="flex h-full min-w-0 flex-1 items-end justify-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label={`${bucketLabel(point.bucket, lang)}: ${format(point.value)}`}
              onMouseEnter={() => setActive(index)}
              onFocus={() => setActive(index)}
              onBlur={() => setActive(null)}
            >
              <span
                className={`block w-full max-w-6 rounded-t bg-accent ${active !== null && active !== index ? "opacity-40" : ""}`}
                style={{ height: `${(point.value / max) * 100}%`, minHeight: point.value > 0 ? 2 : 0 }}
              />
            </button>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="mt-2 flex justify-between pr-16 text-[10px] text-foreground-subtle">
        <span>{points[0] ? bucketLabel(points[0].bucket, lang) : ""}</span>
        <span>{points.length > 1 ? bucketLabel(points[points.length - 1].bucket, lang) : ""}</span>
      </div>
      <details className="mt-3 text-xs">
        <summary className="text-foreground-muted hover:text-foreground">{l("Show as table", "Vis som tabel")}</summary>
        <div className="mt-2 max-h-48 overflow-y-auto">
          <table className="w-full text-left">
            <caption className="sr-only">{title}</caption>
            <tbody className="divide-y divide-border">
              {points.map((point) => (
                <tr key={point.bucket}>
                  <th scope="row" className="py-1 font-normal text-foreground-muted">
                    {bucketLabel(point.bucket, lang)}
                  </th>
                  <td className="py-1 text-right tabular-nums">{format(point.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
