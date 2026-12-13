import React, { useEffect, useState } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const ok = <T,>(data: T) => Promise.resolve({ statusCode: 200, data, message: "ok", success: true });

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: {
      inventory: { list: vi.fn(), bulkSettings: vi.fn(), movements: vi.fn(), adjust: vi.fn(), updateSettings: vi.fn() },
      settings: { get: vi.fn(), update: vi.fn(), testEmail: vi.fn() },
      reports: { sales: vi.fn(), vat: vi.fn(), downloadSalesCsv: vi.fn(), downloadVatCsv: vi.fn() },
      paymentMethods: { list: vi.fn() },
      customers: { list: vi.fn(), get: vi.fn() },
      loyalty: { get: vi.fn(), update: vi.fn() },
    },
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/dashboard" }));

import { api } from "@/lib/api";
import InventoryPage from "@/app/dashboard/inventory/page";
import AnalyticsPage from "@/app/dashboard/analytics/page";
import CustomersPage from "@/app/dashboard/customers/page";
import NotificationSettings from "@/components/dashboard/NotificationSettings";
import PaymentMethodSplit from "@/components/payments/PaymentMethodSplit";
import { RefreshProvider, useRefreshControl, useRefreshKey } from "@/components/dashboard/RefreshContext";
import type { InventoryItem, MerchantSettings, SalesAnalyticsReport } from "@/types/api";

const m = api as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>;

const invItem = (id: string, name: string, over: Partial<InventoryItem> = {}): InventoryItem => ({
  productId: id, name, barcode: `57${id}`, productCode: null, unit: "pcs", categoryId: "c1", isActive: true,
  trackStock: false, stockQuantity: 0, lowStockThreshold: null, purchasePrice: 5, salePrice: 10, stockValue: 0, status: "untracked", ...over,
});
const settings = (over: Partial<MerchantSettings> = {}): MerchantSettings => ({
  lowMarginPct: 60, notificationEmails: ["owner@example.dk"], usesOwnerEmail: true,
  emailGroups: { stock: true, cash: true, registers: true, billing: true, margin: true }, requireTeam2fa: false, blockOtherBranchLogin: false, updatedAt: null, ...over,
});
const paymentReport: SalesAnalyticsReport = {
  groupBy: "payment",
  period: { from: "2026-12-08", to: "2026-12-08", timeZone: "Europe/Copenhagen" },
  rows: [
    { key: "pm1", label: "Kontant (CASH)", code: "CASH", transactionCount: 3, saleCount: 2, refundCount: 1, saleAmount: 150, refundAmount: -40, grossAmount: 110 },
    { key: "pm2", label: "Kort (CARD)", code: "CARD", transactionCount: 1, saleCount: 1, refundCount: 0, saleAmount: 80, refundAmount: 0, grossAmount: 80 },
  ],
  totals: { saleCount: 3, refundCount: 1, netAmount: 152, vatAmount: 38, grossAmount: 190, averageSale: 76.67 },
};

beforeEach(() => {
  vi.clearAllMocks();
  m.inventory.list.mockReturnValue(ok({
    items: [invItem("1", "Cola"), invItem("2", "Fanta")],
    pagination: { page: 1, limit: 50, total: 2, totalPages: 1 },
    summary: { trackedCount: 0, lowCount: 0, outCount: 0, stockValue: 0 },
  }));
  m.settings.get.mockReturnValue(ok(settings()));
  m.reports.sales.mockReturnValue(ok(paymentReport));
  m.paymentMethods.list.mockReturnValue(ok([
    { id: "pm1", merchantId: "u", code: "CASH", description: "Kontant", isDigital: false, isActive: true, createdAt: "", updatedAt: "" },
    { id: "pm2", merchantId: "u", code: "CARD", description: "Kort", isDigital: true, isActive: true, createdAt: "", updatedAt: "" },
    { id: "pm3", merchantId: "u", code: "MOBILEPAY", description: "MobilePay", isDigital: true, isActive: true, createdAt: "", updatedAt: "" },
  ]));
  m.reports.vat.mockReturnValue(ok({ period: paymentReport.period, rates: [], totals: { netAmount: 0, vatAmount: 0, grossAmount: 0, zeroRatedNet: 0 } }));
});

describe("Inventory select all (item 10)", () => {
  it("selects every row and turns on stock tracking in one call", async () => {
    m.inventory.bulkSettings.mockReturnValue(ok({ selected: 2, updated: 2 }));
    render(<InventoryPage />);
    await screen.findByText("Cola");
    expect(screen.queryByRole("region", { name: "Bulk stock actions" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Select all on this page"));
    const bar = screen.getByRole("region", { name: "Bulk stock actions" });
    expect(within(bar).getByText("2 selected")).toBeInTheDocument();
    fireEvent.click(within(bar).getByRole("button", { name: "Start tracking" }));
    await waitFor(() => expect(m.inventory.bulkSettings).toHaveBeenCalledWith({ productIds: ["1", "2"], trackStock: true }));
    expect(await screen.findByText("Updated 2 of 2 selected products.")).toBeInTheDocument();
  });

  it("sets the low-stock level for the ticked rows only", async () => {
    m.inventory.bulkSettings.mockReturnValue(ok({ selected: 1, updated: 1 }));
    render(<InventoryPage />);
    await screen.findByText("Fanta");
    fireEvent.click(screen.getByLabelText("Select Fanta"));
    fireEvent.change(screen.getByLabelText("Low-stock level for selected"), { target: { value: "2,5" } });
    fireEvent.click(screen.getByRole("button", { name: "Set levels" }));
    await waitFor(() => expect(m.inventory.bulkSettings).toHaveBeenCalledWith({ productIds: ["2"], lowStockThreshold: 2.5 }));
  });
});

describe("Notification settings (item 9)", () => {
  it("adds a recipient, switches off a group and saves both", async () => {
    m.settings.update.mockImplementation((body: Partial<MerchantSettings>) =>
      ok(settings({ notificationEmails: body.notificationEmails, usesOwnerEmail: false, emailGroups: { stock: true, cash: false, registers: true, billing: true, margin: true } }))
    );
    render(<NotificationSettings />);
    const list = await screen.findByRole("list", { name: "Email recipients" });
    expect(within(list).getByText("owner@example.dk")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Add email address"), { target: { value: "Shop@Example.dk" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(within(list).getByText("shop@example.dk")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Email Cash differences" }));

    // Test email waits until the changes are saved.
    expect(screen.getByRole("button", { name: "Send test email" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(m.settings.update).toHaveBeenCalledWith({
        notificationEmails: ["owner@example.dk", "shop@example.dk"],
        emailGroups: { stock: true, cash: false, registers: true, billing: true, margin: true },
      })
    );
    expect(await screen.findByText("Notification settings saved.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send test email" })).toBeEnabled();
  });

  it("refuses an invalid address and caps the list at five", async () => {
    m.settings.get.mockReturnValue(ok(settings({ notificationEmails: ["a@x.dk", "b@x.dk", "c@x.dk", "d@x.dk"] })));
    render(<NotificationSettings />);
    await screen.findByText("d@x.dk");
    fireEvent.change(screen.getByLabelText("Add email address"), { target: { value: "not-an-email" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Add email address"), { target: { value: "e@x.dk" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.queryByLabelText("Add email address")).not.toBeInTheDocument();
    expect(screen.getByText("At most 5 email addresses.")).toBeInTheDocument();
  });

  it("reports when the server has no mailer", async () => {
    m.settings.testEmail.mockReturnValue(ok({ delivered: false, recipients: ["owner@example.dk"] }));
    render(<NotificationSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Send test email" }));
    expect(await screen.findByText("Email is not set up on the server yet, so no test email was sent.")).toBeInTheDocument();
  });
});

describe("Sale and refund per payment method (items 11 and 16)", () => {
  it("shows sales, refunds and net per method with a total row", async () => {
    render(<PaymentMethodSplit />);
    const table = await screen.findByRole("table");
    const row = (await within(table).findByText("Kontant (CASH)")).closest("tr")!;
    expect(within(row).getByText("150,00 DKK")).toBeInTheDocument();
    expect(within(row).getByText("-40,00 DKK")).toBeInTheDocument();
    expect(within(row).getByText("110,00 DKK")).toBeInTheDocument();
    const total = screen.getByText("Total").closest("tr")!;
    expect(within(total).getByText("230,00 DKK")).toBeInTheDocument();
    expect(within(total).getByText("190,00 DKK")).toBeInTheDocument();
    expect(m.reports.sales).toHaveBeenCalledWith(expect.objectContaining({ groupBy: "payment" }));
  });

  it("lists every configured method, also without sales, with an overview of all of them", async () => {
    render(<PaymentMethodSplit />);
    const table = await screen.findByRole("table");
    const zero = (await within(table).findByText("MobilePay (MOBILEPAY)")).closest("tr")!;
    expect(within(zero).getAllByText("0,00 DKK").length).toBeGreaterThan(0);
    const overview = screen.getByTestId("payment-method-overview");
    expect(within(overview).getByText("MobilePay (MOBILEPAY)")).toBeInTheDocument();
    const all = within(overview).getByText("All payment methods").parentElement!;
    expect(within(all).getByText("190,00 DKK")).toBeInTheDocument();
    expect(within(all).getByText("3 sales · 1 refunds")).toBeInTheDocument();
  });

  it("splits the payment grouping on the Sales & VAT page", async () => {
    render(<AnalyticsPage />);
    fireEvent.click(await screen.findByRole("tab", { name: "Payments" }));
    const headers = (await screen.findAllByRole("columnheader")).map((h) => h.textContent);
    expect(headers).toEqual(expect.arrayContaining(["Sales amount", "Refund amount", "Net"]));
  });
});

describe("Report periods (item 15)", () => {
  it("has no This year preset and shows the dates only for Custom", async () => {
    render(<AnalyticsPage />);
    await screen.findByRole("group", { name: "Period presets" });
    expect(screen.queryByRole("button", { name: "This year" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("From")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-03-31" } });
    await waitFor(() => expect(m.reports.sales).toHaveBeenLastCalledWith(expect.objectContaining({ from: "2026-01-01", to: "2026-03-31" })));
    expect(screen.getByText("Up to 400 days per report.")).toBeInTheDocument();
  });

  it("blocks a period longer than 400 days before calling the API", async () => {
    render(<AnalyticsPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Custom" }));
    const calls = m.reports.sales.mock.calls.length;
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2024-01-01" } });
    expect(await screen.findByText("Choose a period of at most 400 days.")).toBeInTheDocument();
    expect(m.reports.sales.mock.calls.length).toBe(calls);
  });
});

describe("Global refresh (item 13)", () => {
  function Loader({ onLoad }: { onLoad: () => void }) {
    const key = useRefreshKey();
    useEffect(() => onLoad(), [key, onLoad]);
    return null;
  }
  function RefreshButton() {
    const ctl = useRefreshControl();
    return <button onClick={ctl?.refresh}>Refresh</button>;
  }
  function Stateful() {
    const [n] = useState(() => Math.random());
    return <span data-testid="instance">{n}</span>;
  }

  it("reloads pages that listen, without remounting them", () => {
    const onLoad = vi.fn();
    render(
      <RefreshProvider>
        <RefreshButton />
        <Loader onLoad={onLoad} />
      </RefreshProvider>
    );
    expect(onLoad).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(onLoad).toHaveBeenCalledTimes(2);
  });

  it("remounts a page that does not listen", () => {
    function Main({ children }: { children: React.ReactNode }) {
      const key = useRefreshControl()?.remountKey ?? 0;
      return <main key={key}>{children}</main>;
    }
    render(
      <RefreshProvider>
        <RefreshButton />
        <Main>
          <Stateful />
        </Main>
      </RefreshProvider>
    );
    const before = screen.getByTestId("instance").textContent;
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(screen.getByTestId("instance").textContent).not.toBe(before);
  });
});

describe("Loyalty (item 14)", () => {
  it("marks customers who have enough points for the reward", async () => {
    m.loyalty.get.mockReturnValue(ok({ enabled: true, pointsPerDkk: 1, rewardThresholdPoints: 100, rewardDescription: "Gratis kaffe", updatedAt: null }));
    const base = { email: null, phone: null, notes: "", marketingConsent: false, marketingConsentAt: null, totalSpent: 0, visitCount: 1, lastVisitAt: null, anonymized: false, createdAt: "", updatedAt: "" };
    m.customers.list.mockReturnValue(ok({
      items: [
        { ...base, id: "k1", customerNumber: 1, name: "Anna", pointsBalance: 120 },
        { ...base, id: "k2", customerNumber: 2, name: "Bo", pointsBalance: 40 },
      ],
      pagination: { page: 1, limit: 50, total: 2, totalPages: 1 },
    }));
    render(<CustomersPage />);
    const anna = (await screen.findByText("Anna")).closest("tr")!;
    await waitFor(() => expect(within(anna).getByText("Reward available")).toBeInTheDocument());
    const bo = screen.getByText("Bo").closest("tr")!;
    expect(within(bo).queryByText("Reward available")).not.toBeInTheDocument();
    expect(screen.getByText("How loyalty works")).toBeInTheDocument();
  });
});
