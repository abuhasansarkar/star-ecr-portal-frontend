import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { LanguageProvider, LanguageToggle, translate, useT } from "@/i18n";
import { da } from "@/i18n/da";

function Sample() {
  const { t } = useT();
  return (
    <div>
      <p>{t("Sign in to StarPay")}</p>
      <p>{t("Invitation sent to {email}.", { email: "bo@kaffe.dk" })}</p>
      <p>{t("A sentence nobody translated")}</p>
    </div>
  );
}

// Some test environments ship without Web Storage; give the provider a real in-memory one.
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
});
Object.defineProperty(window, "localStorage", { value: globalThis.localStorage, configurable: true });

beforeEach(() => window.localStorage.clear());

describe("i18n", () => {
  it("renders Danish by default and switches to English", () => {
    render(
      <LanguageProvider>
        <LanguageToggle />
        <Sample />
      </LanguageProvider>
    );
    expect(screen.getByText("Log ind på StarPay")).toBeInTheDocument();
    expect(screen.getByText("Invitationen er sendt til bo@kaffe.dk.")).toBeInTheDocument();
    expect(screen.getByText("A sentence nobody translated")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("da");

    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getByText("Sign in to StarPay")).toBeInTheDocument();
    expect(window.localStorage.getItem("starpay-lang")).toBe("en");
    expect(document.documentElement.lang).toBe("en");
  });

  it("remembers the saved language", () => {
    window.localStorage.setItem("starpay-lang", "en");
    render(
      <LanguageProvider>
        <Sample />
      </LanguageProvider>
    );
    expect(screen.getByText("Sign in to StarPay")).toBeInTheDocument();
  });

  it("keeps every placeholder in every Danish translation", () => {
    const names = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join(",");
    const broken = Object.entries(da).filter(([en, dk]) => names(en) !== names(dk));
    expect(broken).toEqual([]);
    expect(Object.values(da).every((v) => v.trim().length > 0)).toBe(true);
  });

  it("falls back to English and leaves unknown placeholders visible", () => {
    expect(translate("da", "Nothing here {x}", {})).toBe("Nothing here {x}");
    expect(translate("en", "Hello {name}", { name: "Mette" })).toBe("Hello Mette");
  });
});
