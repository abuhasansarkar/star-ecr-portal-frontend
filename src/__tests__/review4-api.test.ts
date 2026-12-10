import { describe, it, expect, vi, afterEach } from "vitest";
import { api } from "@/lib/api";
import { translateServerMessageDa } from "@/i18n/da/server";

const failWith = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue({
    ok: false,
    status,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => body,
  });

describe("server error messages in Danish (D1)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.lang = "";
  });

  it("translates known messages, fills in names and dates, and leaves unknown ones alone", () => {
    expect(translateServerMessageDa("Product not found.")).toBe("Varen blev ikke fundet.");
    expect(translateServerMessageDa("Your role (supervisor) does not allow this. Ask the account owner.")).toBe(
      "Din rolle (supervisor) giver ikke adgang til dette. Spørg kontoens ejer."
    );
    expect(translateServerMessageDa("This staff account expired on 01.12.2026.")).toBe("Medarbejderkontoen udløb den 01.12.2026.");
    expect(translateServerMessageDa("Something brand new.")).toBe("Something brand new.");
  });

  it("shows API errors in Danish when the portal is Danish, with validation details too", async () => {
    document.documentElement.lang = "da";
    vi.stubGlobal(
      "fetch",
      failWith(400, { message: "Validation failed", errors: ["body.password: This PIN is too easy to guess (such as 0000 or 1234). Choose another."] })
    );
    await expect(api.settings.get()).rejects.toMatchObject({
      message: "Nogle felter er ikke udfyldt korrekt",
      errors: ["body.password: Denne PIN-kode er for let at gætte (f.eks. 0000 eller 1234). Vælg en anden."],
    });
  });

  it("keeps the English message when the portal is in English", async () => {
    document.documentElement.lang = "en";
    vi.stubGlobal("fetch", failWith(404, { message: "Product not found." }));
    await expect(api.settings.get()).rejects.toMatchObject({ statusCode: 404, message: "Product not found." });
  });
});
