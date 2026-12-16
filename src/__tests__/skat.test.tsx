import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

vi.mock("@/lib/api", () => ({
  api: {
    skat: { transactions: vi.fn(), transaction: vi.fn(), journalEvents: vi.fn(), zReports: vi.fn(), auditLogs: vi.fn(), verify: vi.fn() },
  },
}));

import { api } from "@/lib/api";
import SkatRecords from "@/components/compliance/SkatRecords";

const m = api.skat as unknown as Record<string, ReturnType<typeof vi.fn>>;
const ok = (data: unknown) => Promise.resolve({ success: true, statusCode: 200, message: "", data });
const list = (items: unknown[], total = items.length) => ok({ items, pagination: { page: 1, limit: 25, total, totalPages: Math.max(1, Math.ceil(total / 25)) } });

const register = { registerName: "Kasse 1", registerPrefix: "ECR1" };
const receipt = {
  id: "t1", ...register, receiptNumber: "ECR1-000042", transactionType: "SALE", ecrTransactionAt: "2026-12-13T14:22:10.000Z",
  totalNetAmount: "32.0000", totalVatAmount: "8.0000", totalGrossAmount: "43.0000", signature: "SIGNATURE==", previousSignature: "GENESIS",
  certificateSerialNumber: "a1b", signatureAlgorithm: "SHA256withRSA",
};
const intact = { valid: true, checked: 2, brokenAt: null };

beforeEach(() => {
  vi.clearAllMocks();
  m.transactions.mockReturnValue(list([receipt]));
  m.transaction.mockReturnValue(ok({
    ...receipt,
    lines: [{ id: "l1", quantity: "1.0000", productName: "Kaffe, stor", productCode: "COF-01", vatRate: "25.0000", lineGrossAmount: "40.0000" }],
    payments: [{ id: "p1", paymentMethodCode: "CASH", amount: "43.0000", tenderedAmount: "50.0000", changeAmount: "7.0000" }],
  }));
});

describe("Signed till records", () => {
  it("lists receipts and opens one with its lines, payments and signature", async () => {
    render(<SkatRecords />);
    const row = await screen.findByRole("button", { name: "ECR1-000042" });
    expect(screen.getByText("ECR1 · Kasse 1")).toBeInTheDocument();
    expect(screen.getByText("43,00 DKK")).toBeInTheDocument();
    fireEvent.click(row);
    expect(await screen.findByText(/Kaffe, stor/)).toBeInTheDocument();
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/change 7,00 DKK/)).toBeInTheDocument();
    expect(screen.getByText("SIGNATURE==")).toBeInTheDocument();
    expect(m.transaction).toHaveBeenCalledWith("t1");
  });

  it("shows where a chain is broken", async () => {
    m.verify.mockReturnValue(ok({
      valid: false,
      registers: [{ deviceId: "d1", ...register, transactions: { valid: false, checked: 2, brokenAt: { sequence: 4, number: "ECR1-000004", reason: "SEQUENCE_GAP" } }, events: intact, zReports: intact }],
    }));
    render(<SkatRecords />);
    fireEvent.click(await screen.findByRole("button", { name: "Check signatures" }));
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Problems found in the signed records");
    expect(status).toHaveTextContent("Receipts: problem at ECR1-000004, a record is missing before it");
    expect(status).toHaveTextContent("Z-reports: 2 verified");
  });

  it("switches to alerts and goes back to page 1", async () => {
    m.transactions.mockReturnValue(list([receipt], 60));
    m.auditLogs.mockReturnValue(list([{ id: "a1", ...register, auditCategory: "SIGNATURE_CHAIN_GAP_ALERT", recordedAt: "2026-12-13T14:22:10.000Z", auditDetails: { reasons: ["SEQUENCE_GAP"] } }]));
    render(<SkatRecords />);
    fireEvent.click(await screen.findByRole("button", { name: "Page 2" }));
    await waitFor(() => expect(m.transactions).toHaveBeenLastCalledWith({ page: 2, limit: 25 }));
    fireEvent.change(screen.getByRole("combobox", { name: "Record type" }), { target: { value: "audit" } });
    expect(await screen.findByText("SIGNATURE_CHAIN_GAP_ALERT")).toBeInTheDocument();
    expect(m.auditLogs).toHaveBeenCalledWith({ page: 1, limit: 25 });
  });

  it("shows a load error instead of an endless loading text", async () => {
    m.transactions.mockReturnValue(Promise.reject(new Error("Server unavailable")));
    render(<SkatRecords />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Server unavailable");
    expect(screen.queryByText("Loading...")).not.toBeInTheDocument();
  });
});
