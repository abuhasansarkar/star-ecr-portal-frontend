"use client";

import React, { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import { da } from "./da";

export type Lang = "da" | "en";
export type TranslateVars = Record<string, string | number | null | undefined>;
export type Translate = (text: string, vars?: TranslateVars) => string;

const STORAGE_KEY = "starpay-lang";
/** Danish is the portal's default language; English is available from the language switch. */
export const DEFAULT_LANG: Lang = "da";

const dictionaries: Record<Lang, Record<string, string>> = { da, en: {} };

function interpolate(text: string, vars?: TranslateVars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, key: string) => (vars[key] === undefined || vars[key] === null ? match : String(vars[key])));
}

/** English source text is the key; a missing translation falls back to the English text. */
export function translate(lang: Lang, text: string, vars?: TranslateVars) {
  return interpolate(dictionaries[lang][text] ?? text, vars);
}

const listeners = new Set<() => void>();
function readStoredLang(): Lang {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === "en" || saved === "da" ? saved : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: Translate;
}

function setLang(next: Lang) {
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // storage unavailable (private mode): the choice cannot be kept
  }
  listeners.forEach((l) => l());
}

const valueFor = (lang: Lang): I18nValue => ({ lang, setLang, t: (text, vars) => translate(lang, text, vars) });
const values: Record<Lang, I18nValue> = { da: valueFor("da"), en: valueFor("en") };

const ProviderContext = createContext(false);

/**
 * The server always renders Danish; the browser switches to a saved choice right after hydration. Each
 * component reads the choice itself, because parts of the page inside <Suspense> hydrate later than the rest
 * and must also start from the Danish HTML.
 */
const useLang = () => useSyncExternalStore(subscribe, readStoredLang, () => DEFAULT_LANG);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const lang = useLang();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <ProviderContext.Provider value={true}>{children}</ProviderContext.Provider>;
}

/** Without a provider (unit tests, isolated components) the UI renders its English source text. */
export function useT() {
  const lang = useLang();
  return values[useContext(ProviderContext) ? lang : "en"];
}

export function LanguageToggle({ className = "" }: { className?: string }) {
  const { lang, setLang, t } = useT();
  return (
    <div role="group" aria-label={t("Language")} className={`inline-flex rounded-lg border border-border p-0.5 text-[11px] font-bold ${className}`}>
      {(["da", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={`rounded-md px-2 py-1 uppercase ${lang === l ? "bg-accent text-white" : "text-foreground-muted hover:text-foreground"}`}
        >
          {l === "da" ? "DA" : "EN"}
        </button>
      ))}
    </div>
  );
}
