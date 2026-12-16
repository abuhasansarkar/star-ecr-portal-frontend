"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { request } from "@/lib/api";
import { useT } from "@/i18n";
import { buildQueryString, formatDkk, getErrorMessage, getErrorStatus } from "@/utils/format";

export type Staff = { role: string; permissions: string[] };
export const StaffContext = createContext<Staff>({ role: "", permissions: [] });
/** The signed-in staff member. The API checks every permission again; this only decides what is shown. */
export const useStaff = () => {
  const staff = useContext(StaffContext);
  return useMemo(() => ({ ...staff, can: (permission: string) => staff.permissions.includes(permission) }), [staff]);
};

/** The console and the support pages keep both languages next to each other: `l("Merchants", "Virksomheder")`. */
export function useLabels() {
  const { lang } = useT();
  return useCallback((en: string, da: string) => (lang === "da" ? da : en), [lang]);
}
export type Label = ReturnType<typeof useLabels>;

/** Calls `/api/v1/<path>` and returns its data. */
export async function platform<T>(path: string, body?: object, method = body ? "POST" : "GET"): Promise<T> {
  const response = await request<{ data: T }>(`/api/v1/${path}`, { method, body: body ? JSON.stringify(body) : undefined });
  return response.data;
}

export type Page<T> = { items: T[]; total: number; page: number; limit: number };

/**
 * Loads `path` (null: nothing) and keeps showing the last result while the same path reloads, also when a
 * reload fails for a moment. A refusal (access ended, record gone) removes it at once.
 * `refreshMs` repeats the request while the tab is visible.
 */
export function useData<T>(path: string | null, refreshMs = 0) {
  const [state, setState] = useState<{ path: string; data?: T; error?: string } | null>(null);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((v) => v + 1), []);
  useEffect(() => {
    if (!path) return;
    let active = true;
    const load = () =>
      platform<T>(path)
        .then((data) => active && setState({ path, data }))
        .catch((error: unknown) => {
          if (!active) return;
          const refused = [401, 403, 404].includes(getErrorStatus(error));
          setState((last) => (!refused && last?.path === path && last.data !== undefined ? last : { path, error: getErrorMessage(error) }));
        });
    void load();
    const timer = refreshMs ? setInterval(() => document.visibilityState === "visible" && void load(), refreshMs) : undefined;
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [path, refreshMs, revision]);
  const current = state?.path === path ? state : null;
  return { data: current?.data, error: current?.error ?? null, loading: Boolean(path) && !current, reload };
}

/** List filters, sorting and page number live in the address bar, so a view can be linked and reloaded. */
export function useFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const values = useMemo(() => Object.fromEntries(params.entries()) as Record<string, string | undefined>, [params]);
  const set = useCallback(
    (changes: Record<string, string | number | null | undefined>) => {
      // Any new filter starts at the first page again.
      const next = { ...values, page: undefined, ...changes };
      router.replace(`${pathname}${buildQueryString(next)}`, { scroll: false });
    },
    [router, pathname, values]
  );
  return { values, set, query: buildQueryString(values) };
}

/** The filters as a query string, without the page's chosen tab and with fixed values such as one merchant. */
export function useListQuery(fixed: Record<string, string | undefined> = {}) {
  const { values } = useFilters();
  return buildQueryString({ ...values, tab: undefined, ...fixed });
}

/** Amounts arrive as whole øre. */
export const ore = (value: number | null | undefined) => (value === null || value === undefined ? "—" : formatDkk(value / 100));
/** Amount without øre, for chart axes. */
export const wholeKroner = (value: number) => (value / 100).toLocaleString("da-DK", { maximumFractionDigits: 0 });
