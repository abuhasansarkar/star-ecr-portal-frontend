import { describe, it, expect } from "vitest";
import {
  formatDkk,
  parseMoneyInput,
  getErrorMessage,
  computeProductPreviewMetrics,
} from "@/utils/format";

describe("format utilities", () => {
  it("parses Danish and standard money strings accurately", () => {
    expect(parseMoneyInput("25,50")).toBe(25.5);
    expect(parseMoneyInput("1.250,75")).toBe(1250.75);
    expect(parseMoneyInput("42.00")).toBe(42);
    expect(parseMoneyInput("invalid")).toBeNull();
    expect(parseMoneyInput("")).toBeNull();
  });

  it("formats DKK amounts with Danish locale", () => {
    expect(formatDkk(125.5)).toContain("125,50");
    expect(formatDkk(125.5)).toContain("DKK");
    expect(formatDkk(0, false)).toBe("0,00");
  });

  it("computes ex-VAT margin metrics for tax-inclusive pricing", () => {
    const res = computeProductPreviewMetrics({
      salePrice: "125,00",
      purchasePrice: "50,00",
      taxRate: 25,
      isTaxInclusive: true,
    });
    expect(res.grossPrice).toBeCloseTo(125, 2);
    expect(res.netPrice).toBeCloseTo(100, 2);
    expect(res.grossMarginPct).toBeCloseTo(50, 2);
    expect(res.isLowMargin).toBe(true);
  });

  it("extracts readable error messages safely", () => {
    expect(getErrorMessage(new Error("Boom"))).toBe("Boom");
    expect(getErrorMessage("Plain error")).toBe("Plain error");
    expect(getErrorMessage(null, "Fallback")).toBe("Fallback");
  });
});
