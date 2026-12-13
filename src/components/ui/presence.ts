"use client";

import { useEffect, useState } from "react";

/** How long closing elements stay on screen for their exit animation (matches globals.css). */
export const EXIT_MS = 220;

/**
 * True when the browser can animate and the user has not asked for reduced motion.
 * Without matchMedia (tests, very old browsers) nothing animates and elements close at once.
 */
export function canAnimate(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Equal values; arrays are compared item by item, so a fresh [a, b] each render is fine. */
function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
  return Object.is(a, b);
}

/**
 * Keeps an element mounted for its exit animation after `shown` turns false.
 * `value` is what the element displays (e.g. the toast message): the last value seen while shown is
 * kept during the exit, so the element does not change or go blank as it slides out.
 *
 * Returns `mounted` (render it at all), `closing` (render its exit state) and the value to display.
 */
export function usePresence<T>(value: T, shown: boolean, exitMs: number = EXIT_MS) {
  const [kept, setKept] = useState<{ value: T } | null>(shown ? { value } : null);
  const [prev, setPrev] = useState({ value, shown });

  // Adjust state while rendering (React's pattern for "state derived from changed props").
  if (!same(prev.value, value) || prev.shown !== shown) {
    setPrev({ value, shown });
    if (shown) setKept({ value });
    else if (kept && !canAnimate()) setKept(null);
  }

  const closing = !shown && kept !== null;
  useEffect(() => {
    if (!closing) return;
    const id = window.setTimeout(() => setKept(null), exitMs);
    return () => window.clearTimeout(id);
  }, [closing, exitMs]);

  return { mounted: kept !== null, closing, value: shown ? value : (kept?.value ?? value) };
}
