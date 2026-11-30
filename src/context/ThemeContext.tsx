"use client";

import React, { createContext, useContext, useEffect, useSyncExternalStore } from "react";

type Theme = "light" | "dark";

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const listeners = new Set<() => void>();

function applyThemeClass(t: Theme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (t === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

function readThemeSnapshot(): Theme {
  if (typeof window === "undefined") return "light";
  try {
    const saved = localStorage.getItem("starpay-theme");
    if (saved === "dark" || saved === "light") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

function subscribeTheme(callback: () => void) {
  listeners.add(callback);

  const onStorage = (e: StorageEvent) => {
    if (e.key === "starpay-theme") callback();
  };
  const media =
    typeof window !== "undefined" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const onMediaChange = () => callback();

  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  media?.addEventListener?.("change", onMediaChange);

  return () => {
    listeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
    media?.removeEventListener?.("change", onMediaChange);
  };
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Always returns "light" on SSR and initial hydration pass, then syncs to client preference cleanly.
  const theme = useSyncExternalStore<Theme>(
    subscribeTheme,
    readThemeSnapshot,
    () => "light"
  );

  useEffect(() => {
    applyThemeClass(theme);
  }, [theme]);

  const setTheme = (newTheme: Theme) => {
    try {
      localStorage.setItem("starpay-theme", newTheme);
    } catch {
      // ignore storage failures
    }
    applyThemeClass(newTheme);
    listeners.forEach((listener) => listener());
  };

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
