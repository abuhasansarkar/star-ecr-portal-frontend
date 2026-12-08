import type { PosStaffAccount } from "@/types/api";

/** Weekday bits used by the backend: 1 = Monday … 64 = Sunday. */
export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
export const ALL_DAYS = 0b1111111;
const TZ = "Europe/Copenhagen";

export const dayOn = (mask: number, i: number) => ((mask >> i) & 1) === 1;
export const toggleDay = (mask: number, i: number) => mask ^ (1 << i);

/** Last allowed day as "YYYY-MM-DD" (the stored expiry is 00:00 Danish time the day after). */
export function expiryDayInput(expiresAt: string | null | undefined): string {
  if (!expiresAt) return "";
  return new Date(new Date(expiresAt).getTime() - 1).toLocaleDateString("en-CA", { timeZone: TZ });
}

export function isStaffExpired(st: Pick<PosStaffAccount, "expiresAt">, now = Date.now()): boolean {
  return Boolean(st.expiresAt && new Date(st.expiresAt).getTime() <= now);
}

/** "Mon–Fri", "Mon, Wed" or "" for every day; day names go through `t`. */
export function describeDays(mask: number | null | undefined, t: (s: string) => string): string {
  const m = mask ?? ALL_DAYS;
  if ((m & ALL_DAYS) === ALL_DAYS) return "";
  const days = WEEKDAYS.map((_, i) => i).filter((i) => dayOn(m, i));
  const contiguous = days.every((d, i) => i === 0 || d === days[i - 1] + 1);
  return contiguous && days.length > 2 ? `${t(WEEKDAYS[days[0]])}–${t(WEEKDAYS[days[days.length - 1]])}` : days.map((d) => t(WEEKDAYS[d])).join(", ");
}

/** Short summary of when the account may log in, or "" when there are no limits. */
export function describeHours(st: Pick<PosStaffAccount, "loginDays" | "loginFrom" | "loginTo">, t: (s: string) => string): string {
  const days = describeDays(st.loginDays, t);
  const hours = st.loginFrom && st.loginTo ? `${st.loginFrom}–${st.loginTo}` : "";
  return [days, hours].filter(Boolean).join(" ");
}

/**
 * "2027-01-31" → the ISO instant that day ends in Danish time (00:00 the next day, Europe/Copenhagen),
 * so "access until 31.01.2027" includes the whole of that day. Empty input gives null.
 */
export function danishDayEndIso(day: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const [y, m, d] = day.split("-").map(Number);
  const next = Date.UTC(y, m - 1, d + 1);
  // Copenhagen is UTC+1 or UTC+2: take the candidate whose local time is exactly 00:00.
  for (const offsetHours of [1, 2]) {
    const instant = new Date(next - offsetHours * 3_600_000);
    const hour = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Copenhagen", hour: "2-digit", hourCycle: "h23" }).format(instant);
    if (Number(hour) === 0) return instant.toISOString();
  }
  return new Date(next - 3_600_000).toISOString();
}

/** "3 hours ago" style text for a last-login time (Danish via t). */
export function timeAgo(value: string | null | undefined, t: (s: string, v?: Record<string, string | number>) => string, now = Date.now()): string {
  if (!value) return t("Never");
  const minutes = Math.round((now - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return t("Just now");
  if (minutes < 60) return t("{count} min ago", { count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("{count} h ago", { count: hours });
  const days = Math.round(hours / 24);
  if (days < 30) return days === 1 ? t("Yesterday") : t("{count} days ago", { count: days });
  return new Date(value).toLocaleDateString("da-DK", { day: "2-digit", month: "2-digit", year: "numeric" });
}
