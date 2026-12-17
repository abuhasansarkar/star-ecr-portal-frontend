import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const ok = <T,>(data: T) => Promise.resolve({ statusCode: 200, data, message: "ok", success: true });

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: {
      auth: { getSession: vi.fn(), me: vi.fn() },
      customers: { list: vi.fn(), get: vi.fn(), changePoints: vi.fn() },
      loyalty: { get: vi.fn(), update: vi.fn() },
      paymentMethods: { list: vi.fn() },
      reports: { sales: vi.fn() },
      transactions: { create: vi.fn(), refund: vi.fn() },
      branches: { list: vi.fn() },
      compliance: { listSaftExports: vi.fn(), journal: vi.fn(), auditLogs: vi.fn(), outboundSync: vi.fn(), generateSaftExport: vi.fn() },
      cvrOwnership: { adminListUnverified: vi.fn(), adminVerify: vi.fn(), adminRelease: vi.fn() },
      whitelist: { list: vi.fn(), update: vi.fn() },
    },
  };
});

import { api, ApiError } from "@/lib/api";
import { AuthContext } from "@/context/AuthContext";
import CustomersPage from "@/app/dashboard/customers/page";
import CompliancePage from "@/app/dashboard/compliance/page";
import MerchantVerificationPage from "@/app/admin/compliance/cvr/page";
import WhitelistPage from "@/app/admin/whitelist/page";
import PaymentMethodSplit from "@/components/payments/PaymentMethodSplit";
import ReceiptDrawer from "@/components/payments/ReceiptDrawer";
import SaleModal from "@/components/payments/SaleModal";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { translateServerMessageDa } from "@/i18n/da/server";
import { addDays, danishDay, isoWeek, monthStart, weekStart } from "@/utils/danishDate";
import { downloadCsv } from "@/utils/format";
import { buildPerformance, performanceQuery } from "@/utils/performance";
import { permissionsFor } from "@/utils/permissions";
import type { PaymentMethod, PosTransaction, Product, SalesAnalyticsRow } from "@/types/api";

const m = api as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>;

/** Renders as a team member with a role (the owner when no role is given). */
const as = (teamRole: string | null, ui: React.ReactElement) =>
  render(
    <AuthContext.Provider value={{ user: teamRole ? { role: "team", teamRole } : { role: "merchant" } } as never}>{ui}</AuthContext.Provider>
  );

beforeEach(() => {
  for (const group of Object.values(m)) for (const fn of Object.values(group)) fn.mockReset();
});

describe("Danish days", () => {
  it("uses the Danish date around midnight, in winter and summer", () => {
    expect(danishDay(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(danishDay(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07-01");
    expect(danishDay(new Date("2026-06-30T21:30:00Z"))).toBe("2026-06-30");
  });
  it("finds weeks and months across year boundaries", () => {
    expect(weekStart("2027-01-03")).toBe("2026-12-28");
    expect(weekStart("2026-12-28")).toBe("2026-12-28");
    expect(isoWeek("2027-01-01")).toEqual({ year: 2026, week: 53 });
    expect(monthStart("2026-01-31", -1)).toBe("2025-12-01");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
  });
});

describe("Chart figures", () => {
  const row = (key: string, saleAmount: number): SalesAnalyticsRow => ({ key, label: key, grossAmount: saleAmount, saleAmount, saleCount: 1, refundAmount: -5, refundCount: 1 }) as SalesAnalyticsRow;
  const text = { locale: "en-GB", weekLabel: (w: number) => `W${w}` };

  it("compares whole weeks and starts the weeks on a Monday", () => {
    const q = performanceQuery("weekly", "2026-12-16");
    expect(q.current).toEqual({ from: "2026-11-09", to: "2026-12-16" });
    expect(q.previous).toEqual({ from: "2026-09-28", to: "2026-11-08" });
    const weeks = buildPerformance("weekly", "2026-12-16", [row("2026-12-14", 100), row("2026-12-16", 50)], [row("2026-11-03", 30)], text);
    expect(weeks).toHaveLength(6);
    expect(weeks[5]).toMatchObject({ label: "W51", revenue: 150, sales: 2, refunds: 10, previous: { revenue: 30 } });
    expect(weeks[0].revenue).toBe(0);
  });
  it("puts an hour in its two-hour slot", () => {
    const hours = buildPerformance("hourly", "2026-12-16", [row("9", 10), row("8", 5)], [], text);
    expect(hours.find((h) => h.id === "08")?.revenue).toBe(15);
  });
});

describe("What a role may do", () => {
  it("matches the server's rules", () => {
    const can = (teamRole: string) => permissionsFor({ role: "team", teamRole } as never);
    expect(permissionsFor({ role: "merchant" } as never).eraseCustomers).toBe(true);
    expect(can("administrator").shop).toBe(true);
    expect(can("manager")).toMatchObject({ catalog: true, shop: true, eraseCustomers: false });
    expect(can("supervisor")).toMatchObject({ catalog: false, shop: false, sales: true, customers: true, customerData: false });
    // Read-only, except for the bookkeeping itself: e-conomic accounts and sending Z-reports.
    expect(Object.entries(can("accountant")).filter(([, allowed]) => allowed).map(([name]) => name)).toEqual(["accounting"]);
  });
});

describe("CSV files", () => {
  it("suits Danish Excel and never starts a cell with a formula", async () => {
    let blob: Blob | null = null;
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: (b: Blob) => ((blob = b), "blob:x"), revokeObjectURL: () => undefined }));
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    downloadCsv("x.csv", ["Navn", "Beløb"], [["=HYPERLINK(1)", 12.5], ["a;b", -3], ["+45 12 34", null]]);
    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blob!);
    });
    expect(text.replace("\uFEFF", "").split("\r\n")).toEqual(["Navn;Beløb", "'=HYPERLINK(1);12,5", '"a;b";-3', "+45 12 34;"]);
    vi.restoreAllMocks();
  });
});

describe("Unsaved changes", () => {
  it("asks before a click on the cross throws away what was typed", () => {
    const onClose = vi.fn();
    render(
      <ModalDrawer open onClose={onClose} title="Product" guardUnsaved>
        <input aria-label="Name" />
      </ModalDrawer>
    );
    fireEvent.input(screen.getByLabelText("Name"), { target: { value: "Latte" } });
    fireEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it("closes at once when nothing was typed", () => {
    const onClose = vi.fn();
    render(<ModalDrawer open onClose={onClose} title="Product" guardUnsaved><input aria-label="Name" /></ModalDrawer>);
    fireEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("Server messages in Danish", () => {
  it.each([
    ["Only cash can be overpaid. Charge exactly 42.30 DKK with the other payment method.", "Kun kontanter giver byttepenge. Træk præcis 42,30 kr. med den anden betalingsmetode."],
    ["Payment total (10.00) is less than the amount due (12.50, including 0.20 cash rounding).", "Betalingen (10,00) er mindre end beløbet (12,50)."],
    ["You cannot add more registers because an invoice is overdue. Open Billing to choose a plan or pay the invoice.", "Du kan ikke tilføje flere kasser, fordi en faktura er forfalden. Åbn Abonnement og fakturering for at vælge et abonnement eller betale fakturaen."],
    ['Sequence 12 is already used by "Latte" in "Kaffe". Choose another sequence.', 'Nummer 12 i rækkefølgen bruges allerede af "Latte" i "Kaffe". Vælg et andet.'],
    ["Selected staff session does not exist for this merchant.", "Medarbejderens login blev ikke fundet."],
    ["Selected shift does not exist for this merchant.", "Den valgte vagt findes ikke."],
    ["This staff account expired on 01.12.2026.", "Medarbejderkontoen udløb den 01.12.2026."],
  ])("%s", (english, danish) => expect(translateServerMessageDa(english)).toBe(danish));
});

describe("Customers", () => {
  const customer = {
    id: "cu1", customerNumber: 1, name: "Anna Jensen", email: null, phone: null, notes: "", marketingConsent: false, marketingConsentAt: null,
    pointsBalance: 120, totalSpent: 240, visitCount: 3, lastVisitAt: null, anonymized: false, createdAt: "2026-11-01T10:00:00Z", updatedAt: "",
  };
  const rules = { enabled: true, pointsPerDkk: 2, rewardThresholdPoints: 100, rewardDescription: "Kaffe", updatedAt: null };
  beforeEach(() => {
    m.customers.list.mockImplementation(() => ok({ items: [customer], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } }));
    m.customers.get.mockImplementation(() => ok({ ...customer, ledger: [], receipts: [] }));
    m.loyalty.get.mockImplementation(() => ok(rules));
  });
  const open = async () => {
    fireEvent.click(await screen.findByRole("row", { name: /open customer anna jensen/i }));
    return screen.findByRole("dialog");
  };

  it("shows no editable form when the customer could not be loaded", async () => {
    m.customers.get.mockRejectedValueOnce(new ApiError(500, "Server error"));
    as(null, <CustomersPage />);
    const dialog = await open();
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Server error");
    expect(within(dialog).queryByLabelText(/^name/i)).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Try again" }));
    expect(await within(dialog).findByDisplayValue("Anna Jensen")).toBeInTheDocument();
  });

  it("keeps a half-typed name when points change", async () => {
    m.customers.changePoints.mockImplementation(() => ok({ entry: {}, customer: { ...customer, pointsBalance: 20 } }));
    as(null, <CustomersPage />);
    const dialog = await open();
    fireEvent.change(await within(dialog).findByDisplayValue("Anna Jensen"), { target: { value: "Anna Holm" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /give reward: kaffe/i }));
    fireEvent.click(await screen.findByRole("button", { name: "Give reward" }));
    await waitFor(() => expect(m.customers.get).toHaveBeenCalledTimes(2));
    expect(within(dialog).getByDisplayValue("Anna Holm")).toBeInTheDocument();
  });

  it("locks the loyalty rules when they could not be loaded", async () => {
    m.loyalty.get.mockRejectedValue(new ApiError(0, "No connection"));
    as(null, <CustomersPage />);
    expect(await screen.findByText("No connection")).toBeInTheDocument();
    expect(screen.getByLabelText(/points per dkk paid/i)).toBeDisabled();
  });

  it("offers a supervisor no download or erasure, and an accountant no changes", async () => {
    const { unmount } = as("supervisor", <CustomersPage />);
    let dialog = await open();
    expect(await within(dialog).findByRole("button", { name: "Save changes" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /download customer data/i })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /erase customer data/i })).not.toBeInTheDocument();
    unmount();
    as("accountant", <CustomersPage />);
    dialog = await open();
    expect(await within(dialog).findByDisplayValue("Anna Jensen")).toBeDisabled();
    expect(within(dialog).queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ New customer" })).not.toBeInTheDocument();
  });
});

describe("Compliance page", () => {
  beforeEach(() => {
    m.branches.list.mockImplementation(() => ok([]));
    m.compliance.listSaftExports.mockImplementation(() => ok([]));
    m.compliance.journal.mockImplementation(() => ok([]));
    m.compliance.auditLogs.mockImplementation(() => ok([]));
    m.compliance.outboundSync.mockImplementation(() => ok([{ id: 1, entityType: "product", operation: "update", payload: "{}", status: "pending" }]));
  });
  it("sends whole Danish days for a SAF-T export", async () => {
    m.compliance.generateSaftExport.mockImplementation(() => ok({ exportType: "PERIODIC", summaryJson: { transactionCount: 3 } }));
    render(<CompliancePage />);
    fireEvent.change(await screen.findByLabelText("Period Start"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Period End"), { target: { value: "2026-11-30" } });
    fireEvent.click(screen.getByRole("button", { name: "Generate SAF-T Export" }));
    await waitFor(() => expect(m.compliance.generateSaftExport).toHaveBeenCalledWith(expect.objectContaining({ periodStart: "2026-11-01", periodEnd: "2026-11-30" })));
  });
  it("shows the rest when one list fails, and cannot mark unsent records as sent", async () => {
    m.compliance.auditLogs.mockRejectedValue(new ApiError(500, "Server error"));
    render(<CompliancePage />);
    fireEvent.click(await screen.findByRole("tab", { name: /outbound sync queue \(1\)/i }));
    expect(await screen.findByText(/product \(update\)/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /acknowledge/i })).not.toBeInTheDocument();
  });
});

describe("Payment method totals", () => {
  const methods = [{ id: "pm1", code: "CASH", description: "Kontant", isDigital: false, isActive: true }];
  const report = { groupBy: "payment", rows: [{ key: "pm1", code: "CASH", label: "Kontant", grossAmount: 100, saleAmount: 100, saleCount: 1, refundAmount: 0, refundCount: 0 }], totals: {} };
  it("never shows yesterday's or zero totals when the new period fails", async () => {
    m.paymentMethods.list.mockImplementation(() => ok(methods));
    m.reports.sales.mockImplementationOnce(() => ok(report));
    render(<PaymentMethodSplit />);
    const overview = await screen.findByTestId("payment-method-overview");
    await waitFor(() => expect(overview).toHaveTextContent("100,00"));
    m.reports.sales.mockRejectedValue(new ApiError(500, "Server error"));
    fireEvent.click(screen.getByRole("button", { name: "This week" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Server error");
    expect(overview).not.toHaveTextContent("00");
    expect(overview).toHaveTextContent("—");
  });
});

describe("StarPay admin", () => {
  it("releases a wrongly claimed CVR after confirmation", async () => {
    m.cvrOwnership.adminListUnverified.mockImplementation(() => ok([{ id: "u9", email: "x@y.dk", name: "X", cvr: "12345678", companyName: "Café", createdAt: "2026-12-01T00:00:00Z" }]));
    m.cvrOwnership.adminRelease.mockImplementation(() => ok({}));
    render(<MerchantVerificationPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Release CVR" }));
    expect(m.cvrOwnership.adminRelease).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Release CVR" }));
    await waitFor(() => expect(m.cvrOwnership.adminRelease).toHaveBeenCalledWith("u9"));
    expect(await screen.findByText(/CVR 12345678 is free again/)).toBeInTheDocument();
  });
  it("adds the missing registration number to an approved business", async () => {
    m.whitelist.list.mockImplementation(() => ok([{ id: 4, email: "a@b.se", merchantName: "Nordic AB", isActive: true, country: null, registrationNumber: null, notes: null }]));
    m.whitelist.update.mockImplementation(() => ok({}));
    render(<WhitelistPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/country/i), { target: { value: "se" } });
    fireEvent.change(within(dialog).getByLabelText(/registration number/i), { target: { value: "556677-8899" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(m.whitelist.update).toHaveBeenCalledWith(4, { merchantName: "Nordic AB", country: "SE", registrationNumber: "556677-8899", notes: "" }));
  });
});

describe("Sales and refunds", () => {
  afterEach(() => vi.useRealTimers());
  const method = (code: string, isDigital: boolean) => ({ id: code, code, description: code, isDigital, isActive: true }) as PaymentMethod;
  const product = { id: "p1", barcode: "1", name: "Latte", salePrice: 42.3, taxRate: 25, isTaxInclusive: true, isActive: true } as Product;

  it("charges MobilePay the exact amount and refuses more", async () => {
    const notify = vi.fn();
    m.transactions.create.mockImplementation(() => ok({ receiptNumber: 1, amountDue: 42.3, grossAmount: 42.3 }));
    render(
      <SaleModal onClose={vi.fn()} onRecorded={vi.fn()} notify={notify} methods={[method("MOBILEPAY", true)]} branches={[]} products={[product]} shifts={[]} staff={[]} registers={[]} cardConfig={null} cvrVerified />
    );
    const amount = await screen.findByLabelText(/amount \(dkk\)/i);
    expect(amount).toHaveValue("42.30");
    fireEvent.change(amount, { target: { value: "50" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Complete POS Sale" })));
    expect(m.transactions.create).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ type: "error", message: expect.stringMatching(/only cash gives change/i) }));
    fireEvent.change(amount, { target: { value: "42,30" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Complete POS Sale" })));
    expect(m.transactions.create).toHaveBeenCalledWith(expect.objectContaining({ payments: [{ paymentMethodCode: "MOBILEPAY", amount: 42.3 }] }));
  });

  const tx = {
    id: "t1", receiptNumber: 7, transactionDatetime: "2026-12-05T10:00:00Z", netAmount: 80, totalVatAmount: 20, grossAmount: 100, rounding: 0, amountDue: 100,
    status: "completed", isTraining: false, createdAt: "", lines: [{ id: "l1", productName: "Latte", quantity: 2, lineGrossAmount: 100, refundableQuantity: 2 }],
  } as unknown as PosTransaction;
  const receipt = <ReceiptDrawer tx={tx} methods={[method("CASH", false)]} onClose={vi.fn()} onOpenReceipt={vi.fn()} onRefunded={vi.fn()} notify={vi.fn()} />;

  it("repeats a refund with the same key, so it is never paid out twice", async () => {
    m.transactions.refund.mockRejectedValue(new ApiError(0, "The server took too long to respond."));
    as(null, receipt);
    const button = screen.getByRole("button", { name: "Refund entire receipt" });
    await act(async () => fireEvent.click(button));
    await act(async () => fireEvent.click(button));
    const keys = m.transactions.refund.mock.calls.map(([, body]) => body.clientTransactionId);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });
  it("offers an accountant no refund", () => {
    as("accountant", receipt);
    expect(screen.queryByRole("button", { name: /refund/i })).not.toBeInTheDocument();
  });
});
