import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, api: { reports: { sales: vi.fn() } } };
});

import { api } from "@/lib/api";
import PerformanceOverviewChart from "@/components/dashboard/PerformanceOverviewChart";
import { addDays, danishDay } from "@/utils/danishDate";

const sales = vi.mocked(api.reports.sales);
const answer = (rows: unknown[]) => ({ statusCode: 200, success: true, message: "ok", data: { rows } }) as never;
const row = (key: string, saleAmount: number, saleCount: number, refundAmount = 0, refundCount = 0) => ({ key, label: key, grossAmount: saleAmount + refundAmount, saleAmount, saleCount, refundAmount, refundCount });

describe("PerformanceOverviewChart", () => {
  const today = danishDay();

  beforeEach(() => {
    sales.mockReset();
    sales.mockImplementation((q) => Promise.resolve(answer(q.to === today ? [row(today, 1200, 2, -200, 1)] : [row(addDays(today, -7), 800, 4)])));
  });

  it("adds up the server's figures and asks for the period before as well", async () => {
    render(<PerformanceOverviewChart />);
    expect(await screen.findByText(/^1\.200 DKK$/, { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByText(/200 DKK \(50%\)/)).toBeInTheDocument();
    expect(sales).toHaveBeenCalledWith({ from: addDays(today, -6), to: today, groupBy: "day" });
    expect(sales).toHaveBeenCalledWith({ from: addDays(today, -13), to: addDays(today, -7), groupBy: "day" });
  });

  it("switches metric and timeframe", async () => {
    render(<PerformanceOverviewChart />);
    await screen.findByText(/^1\.200 DKK$/, { selector: "strong" });
    fireEvent.click(screen.getByRole("tab", { name: "Refunds" }));
    expect(screen.getByRole("tab", { name: "Refunds" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "Today" }));
    await waitFor(() => expect(sales).toHaveBeenCalledWith({ from: today, to: today, groupBy: "hour" }));
  });

  it("shows an error instead of an empty chart", async () => {
    sales.mockRejectedValue(new Error("No connection"));
    render(<PerformanceOverviewChart />);
    expect(await screen.findByRole("alert")).toHaveTextContent("No connection");
  });
});
