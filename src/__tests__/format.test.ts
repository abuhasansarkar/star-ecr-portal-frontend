import { describe, it, expect } from "vitest";
import {
  formatDkk,
  parseMoneyInput,
  formatDate,
  formatDateTime,
  getErrorMessage,
  computeProductPreviewMetrics,
  roundToCash,
  getErrorStatus,
} from "@/utils/format";
import { ApiError } from "@/lib/api";

describe("format utilities", () => {
  it("parses Danish and standard money strings accurately", () => {
    expect(parseMoneyInput("25,50")).toBe(25.5);
    expect(parseMoneyInput("1.250,75")).toBe(1250.75);
    expect(parseMoneyInput("42.00")).toBe(42);
    expect(parseMoneyInput("invalid")).toBeNull();
    expect(parseMoneyInput("")).toBeNull();
  });

  it("refuses English thousands separators instead of reading 1,234.5 as 1.23", () => {
    expect(parseMoneyInput("1,234.5")).toBeNull();
    expect(parseMoneyInput("12,345.50")).toBeNull();
  });

  it("shows Danish time and days wherever the browser is", () => {
    expect(formatDateTime("2026-12-31T23:30:00Z")).toContain("01.01.2027");
    expect(formatDateTime("2026-12-31T23:30:00Z")).toMatch(/00[.:]30/);
    expect(formatDate("2026-12-31T23:30:00Z")).toBe("01.01.2027");
    expect(formatDate("2026-07-01")).toBe("01.07.2026");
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

describe("backend-parity helpers", () => {
  it("parses Danish thousands separators like the backend", () => {
    expect(parseMoneyInput("1.000")).toBe(1000);
    expect(parseMoneyInput("12.500.000")).toBe(12500000);
    expect(parseMoneyInput("1.5")).toBe(1.5);
    expect(parseMoneyInput("-1.000")).toBe(-1000);
  });

  it("rounds cash totals to the nearest 0.50 DKK", () => {
    expect(roundToCash(10.24)).toBe(10);
    expect(roundToCash(10.25)).toBe(10.5);
    expect(roundToCash(10.74)).toBe(10.5);
    expect(roundToCash(10.75)).toBe(11);
    expect(roundToCash(-10.25)).toBe(-10.5);
  });

  it("appends backend validation details to the error message", () => {
    const err = new ApiError(400, "Validation failed", [
      "body.lines.0.quantity: Too small",
      "body.payments: Required",
    ]);
    expect(getErrorMessage(err)).toBe("Validation failed: lines.0.quantity: Too small; payments: Required");
    expect(getErrorStatus(err)).toBe(400);
    expect(getErrorStatus(new Error("x"))).toBe(0);
  });

  it("truncates long validation detail lists", () => {
    const err = new ApiError(400, "Validation failed", ["a", "b", "c", "d", "e"]);
    expect(getErrorMessage(err)).toBe("Validation failed: a; b; c (+2 more)");
  });
});
