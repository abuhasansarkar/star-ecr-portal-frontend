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
