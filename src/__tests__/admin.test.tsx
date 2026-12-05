import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const ok = <T,>(data: T) => Promise.resolve({ statusCode: 200, data, message: "ok", success: true });

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: {
      billing: { adminInvoices: vi.fn(), adminInvoiceHtml: vi.fn(), adminMarkPaid: vi.fn() },
      whitelist: { list: vi.fn(), check: vi.fn(), add: vi.fn(), update: vi.fn(), remove: vi.fn() },
    },
  };
});
vi.mock("@/utils/print", () => ({ printHtml: vi.fn(() => Promise.resolve()) }));

import { api } from "@/lib/api";
import { printHtml } from "@/utils/print";
import AdminInvoicesPage from "@/app/admin/invoices/page";
import WhitelistPage from "@/app/admin/whitelist/page";
import type { AdminBillingInvoice } from "@/types/api";

const m = api as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>;

const invoice = (over: Partial<AdminBillingInvoice> = {}): AdminBillingInvoice => ({
  id: "inv1", invoiceNumber: "SP-000007", plan: "starter", description: "StarPay Starter", periodStart: "2026-11-01T00:00:00Z", periodEnd: "2026-12-01T00:00:00Z",
  net: 149, vatRate: 25, vat: 37.25, gross: 186.25, currency: "DKK", status: "open", issuedAt: "2026-11-01T00:00:00Z", dueAt: "2026-11-15T00:00:00Z",
  paidAt: null, overdue: true, merchantEmail: "ejer@cafe.dk", companyName: "Café Nord ApS", ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.billing.adminInvoices.mockReturnValue(ok([invoice(), invoice({ id: "inv2", invoiceNumber: "SP-000008", overdue: false, gross: 436.25, companyName: "Bager ApS", merchantEmail: "bager@example.dk" })]));
  m.billing.adminInvoiceHtml.mockReturnValue(Promise.resolve("<html>Faktura</html>"));
  m.billing.adminMarkPaid.mockReturnValue(ok(invoice({ status: "paid" })));
  m.whitelist.list.mockReturnValue(ok([]));
  m.whitelist.add.mockReturnValue(ok({ id: 1 }));
});

describe("Admin subscription invoices", () => {
  it("lists open invoices with overdue status and totals", async () => {
    render(<AdminInvoicesPage />);
    const table = await screen.findByRole("table");
    expect(await within(table).findByText("SP-000007")).toBeInTheDocument();
    expect(within(table).getByText("Café Nord ApS")).toBeInTheDocument();
    expect(within(table).getByText("Overdue")).toBeInTheDocument();
    expect(m.billing.adminInvoices).toHaveBeenCalledWith("open");
    expect(screen.getByText("Outstanding incl. VAT").parentElement).toHaveTextContent("622,50");
  });

  it("marks an invoice paid after confirmation and reloads", async () => {
    render(<AdminInvoicesPage />);
    await screen.findByText("SP-000007");
    fireEvent.click(screen.getAllByRole("button", { name: "Mark paid" })[0]);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Café Nord ApS");
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark paid" }));
    await waitFor(() => expect(m.billing.adminMarkPaid).toHaveBeenCalledWith("inv1"));
    await waitFor(() => expect(m.billing.adminInvoices).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Invoice SP-000007 is marked as paid.")).toBeInTheDocument();
  });

  it("opens the invoice and switches filters", async () => {
    render(<AdminInvoicesPage />);
    await screen.findByText("SP-000007");
    fireEvent.click(screen.getByRole("button", { name: "Open invoice SP-000007" }));
    await waitFor(() => expect(printHtml).toHaveBeenCalledWith("<html>Faktura</html>", "Faktura SP-000007"));
    fireEvent.click(screen.getByRole("button", { name: "Paid" }));
    await waitFor(() => expect(m.billing.adminInvoices).toHaveBeenLastCalledWith("paid"));
  });
});

describe("Admin international merchants", () => {
  it("requires a country code and registration number before approving", async () => {
    render(<WhitelistPage />);
    fireEvent.change(await screen.findByLabelText(/Merchant Email/), { target: { value: "finance@nordic.se" } });
    fireEvent.change(screen.getByLabelText(/Merchant \/ Business Name/), { target: { value: "Nordic Trading AB" } });
    fireEvent.change(screen.getByLabelText(/^Country/), { target: { value: "s" } });
    fireEvent.change(screen.getByLabelText(/Registration number/), { target: { value: "556677-8899" } });
    fireEvent.submit(screen.getByLabelText(/Registration number/).closest("form")!);
    expect(await screen.findByText("Enter the country as a 2-letter code, e.g. SE or DE.")).toBeInTheDocument();
    expect(m.whitelist.add).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/^Country/), { target: { value: "se" } });
    fireEvent.submit(screen.getByLabelText(/Registration number/).closest("form")!);
    await waitFor(() =>
      expect(m.whitelist.add).toHaveBeenCalledWith({ email: "finance@nordic.se", merchantName: "Nordic Trading AB", country: "SE", registrationNumber: "556677-8899", notes: undefined })
    );
  });
});
