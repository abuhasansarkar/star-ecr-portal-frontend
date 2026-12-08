"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

type RefreshState = {
  /** Increases on every Refresh click; pages put it in their data-loading effect dependencies. */
  refreshKey: number;
  /** Bumped only when no page reloads itself, so the page is remounted instead. */
  remountKey: number;
  refreshing: boolean;
  refresh: () => void;
  register: () => () => void;
};

const RefreshContext = createContext<RefreshState | null>(null);

/** Global "Refresh" for the dashboard: pages that call useRefreshKey() reload their data in place and keep filters; any other page is remounted. */
export function RefreshProvider({ children }: { children: React.ReactNode }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [remountKey, setRemountKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const listeners = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
    if (listeners.current === 0) setRemountKey((k) => k + 1);
    setRefreshing(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setRefreshing(false), 700);
  }, []);

  const register = useCallback(() => {
    listeners.current += 1;
    return () => {
      listeners.current -= 1;
    };
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const value = useMemo(() => ({ refreshKey, remountKey, refreshing, refresh, register }), [refreshKey, remountKey, refreshing, refresh, register]);
  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>;
}

/** Returns a number that changes when the user clicks Refresh in the top bar. Outside the provider it is always 0. */
export function useRefreshKey(): number {
  const ctx = useContext(RefreshContext);
  const register = ctx?.register;
  useEffect(() => (register ? register() : undefined), [register]);
  return ctx?.refreshKey ?? 0;
}

export function useRefreshControl() {
  return useContext(RefreshContext);
}
