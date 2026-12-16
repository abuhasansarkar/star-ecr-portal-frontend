/** Days as "YYYY-MM-DD". A shop's day is a Danish day, whatever the time zone of the browser. */
const TZ = "Europe/Copenhagen";

export const danishDay = (date: Date = new Date()): string => date.toLocaleDateString("en-CA", { timeZone: TZ });

/** Calendar arithmetic on "YYYY-MM-DD", unaffected by clock changes. */
export function addDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** First day of the month that is `offset` months from the month of `day`. */
export function monthStart(day: string, offset = 0): string {
  const [y, m] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + offset, 1)).toISOString().slice(0, 10);
}

/** The Monday of the week `day` is in. */
export const weekStart = (day: string): string => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

/** ISO week (Monday first) of a day: the year the week belongs to and its number. */
export function isoWeek(day: string): { year: number; week: number } {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const year = d.getUTCFullYear();
  return { year, week: Math.ceil(((d.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7) };
}

/** Formats a "YYYY-MM-DD" day for display without shifting it to the browser's time zone. */
export function formatDay(day: string, options: Intl.DateTimeFormatOptions, locale = "da-DK"): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(locale, { ...options, timeZone: "UTC" });
}
