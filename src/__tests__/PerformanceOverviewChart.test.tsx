import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import PerformanceOverviewChart from "@/components/dashboard/PerformanceOverviewChart";
import type { TransactionListResponse } from "@/types/api";

const sampleTxData: TransactionListResponse = {
  items: [
    {
      id: "tx-1",
      receiptNumber: 1001,
      transactionDatetime: new Date().toISOString(),
      netAmount: 800,
      totalVatAmount: 200,
      grossAmount: 1000,
      rounding: 0,
      amountDue: 1000,
      status: "completed",
      isTraining: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: "tx-2",
      receiptNumber: 1002,
      transactionDatetime: new Date().toISOString(),
      netAmount: 160,
      totalVatAmount: 40,
      grossAmount: 200,
      rounding: 0,
      amountDue: 200,
      status: "refunded",
      isTraining: false,
      createdAt: new Date().toISOString(),
    },
  ],
  pagination: { page: 1, limit: 200, total: 2, totalPages: 1 },
  summary: {
    transactionCount: 2,
    totalNetAmount: 960,
    totalVatAmount: 240,
    totalGrossAmount: 1200,
  },
};

describe("PerformanceOverviewChart", () => {
  it("renders title, legend totals, and switches metric & timeframe tabs", () => {
    render(<PerformanceOverviewChart txData={sampleTxData} loading={false} />);

    expect(screen.getByText("Performance Overview")).toBeInTheDocument();
    expect(screen.getByText(/DKK 1.200/)).toBeInTheDocument();
    expect(screen.getByText(/2 receipts/)).toBeInTheDocument();

    const txTab = screen.getByRole("tab", { name: "Transactions" });
    fireEvent.click(txTab);
    expect(txTab).toHaveAttribute("aria-selected", "true");

    const weeklyTab = screen.getByRole("tab", { name: "weekly" });
    fireEvent.click(weeklyTab);
    expect(weeklyTab).toHaveAttribute("aria-selected", "true");
  });
});
