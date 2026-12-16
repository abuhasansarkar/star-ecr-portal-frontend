import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const ok = <T,>(data: T) => Promise.resolve({ statusCode: 200, data, message: "ok", success: true });

// Mock only the network surface; keep real helpers such as createClientTransactionId.
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: {
      paymentMethods: { list: vi.fn(), create: vi.fn(), update: vi.fn() },
      branches: { list: vi.fn() },
      products: { list: vi.fn() },
      shifts: { list: vi.fn() },
      staff: { list: vi.fn(), listRoles: vi.fn(), listSessions: vi.fn(), update: vi.fn() },
      registers: { syncStatus: vi.fn() },
      transactions: { list: vi.fn(), create: vi.fn(), get: vi.fn(), refund: vi.fn(), receiptHtml: vi.fn(), emailReceipt: vi.fn() },
      reports: {
        x: vi.fn(), xHtml: vi.fn(), createZ: vi.fn(), listZ: vi.fn(), getZ: vi.fn(), zHtml: vi.fn(), verify: vi.fn(),
        sales: vi.fn(), vat: vi.fn(), downloadSalesCsv: vi.fn(), downloadVatCsv: vi.fn(),
      },
      devices: { list: vi.fn(), createPairingCode: vi.fn(), revoke: vi.fn(), listPairingCodes: vi.fn(), cancelPairingCode: vi.fn() },
      payments: { config: vi.fn(), createIntent: vi.fn(), getIntent: vi.fn(), cancelIntent: vi.fn(), listIntents: vi.fn() },
      customers: { list: vi.fn(), get: vi.fn() },
      cvrOwnership: { sendCode: vi.fn(), verifyCode: vi.fn(), adminListUnverified: vi.fn(), adminVerify: vi.fn() },
      compliance: {
        listSaftExports: vi.fn(),
        journal: vi.fn(),
        auditLogs: vi.fn(),
        outboundSync: vi.fn(),
        verifyJournal: vi.fn(),
        downloadSaftExport: vi.fn(),
        generateSaftExport: vi.fn(),
        ackOutboundSync: vi.fn(),
      },
    },
  };
});

// Auth state the pages read; tests flip cvrVerifiedAt to exercise the ownership gate.
const authState = {
  user: { id: "u", email: "owner@example.dk", emailVerified: true, cvr: "12345678", companyName: "Kaffe ApS", cvrVerifiedAt: "2026-12-01T00:00:00Z" as string | null },
  refreshUser: vi.fn(),
};
vi.mock("@/hooks", () => ({ useAuth: () => authState }));
vi.mock("@/utils/print", () => ({ printHtml: vi.fn(() => Promise.resolve()) }));

import { api, ApiError } from "@/lib/api";
import { printHtml } from "@/utils/print";
import ReportsPage from "@/app/dashboard/reports/page";
import CompanyOwnershipCard from "@/components/dashboard/CompanyOwnershipCard";
import CvrOwnershipStep from "@/components/auth/CvrOwnershipStep";
import DevicesPage from "@/app/dashboard/devices/page";
import AnalyticsPage from "@/app/dashboard/analytics/page";
import PaymentsPage from "@/app/dashboard/payments/page";
import StaffPage from "@/app/dashboard/staff/page";
import CompliancePage from "@/app/dashboard/compliance/page";

const m = api as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>;

const product = {
  id: "p1", barcode: "570", name: "Cafe Latte", unit: "pcs", sequence: 1, description: "", currency: "DKK",
  salePrice: 42.3, purchasePrice: 9.5, taxRate: 25, isTaxInclusive: true, isStarred: false, isActive: true,
  categoryId: "c1", netPrice: 33.84, grossPrice: 42.3, grossMarginPct: 71.9, isLowMargin: false, version: 1,
  createdAt: "", updatedAt: "",
};

const receipt = {
  id: "t1", receiptNumber: 1001, transactionDatetime: "2026-12-05T10:00:00Z", netAmount: 33.84, totalVatAmount: 8.46,
  grossAmount: 42.3, rounding: 0.2, amountDue: 42.5, status: "completed", isTraining: false, createdAt: "",
};

const cardConfig = {
  provider: "simulated", label: "Simulated terminal (test mode, no money moves)", simulated: true, liveAllowed: true,
  cardMethodCode: "CARD", intentTtlSeconds: 180,
};
const intent = (status: string, extra: Record<string, unknown> = {}) => ({
  id: "pi1", kind: "sale", provider: "simulated", providerReference: "SIM-1", registerId: null, amount: 42.3, currency: "DKK",
  status, isTraining: false, cardBrand: null, maskedPan: null, authCode: null, failureReason: null, transactionId: null,
  refundedAmount: 0, expiresAt: "", completedAt: null, createdAt: "", ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  authState.user.cvrVerifiedAt = "2026-12-01T00:00:00Z";
  m.paymentMethods.list.mockReturnValue(ok([
    { id: "pm1", merchantId: "u", code: "CASH", description: "Kontant", isDigital: false, isActive: true, createdAt: "", updatedAt: "" },
    { id: "pm2", merchantId: "u", code: "CARD", description: "Kort", isDigital: true, isActive: true, createdAt: "", updatedAt: "" },
  ]));
  m.branches.list.mockReturnValue(ok([{ id: "b1", merchantId: "u", name: "Nørrebro", timeZone: "Europe/Copenhagen", active: true, createdAt: "", updatedAt: "" }]));
  m.products.list.mockReturnValue(ok({ items: [product], pagination: { page: 1, limit: 100, total: 1, totalPages: 1 }, summary: {}, categoryCounts: [] }));
  m.payments.config.mockReturnValue(ok(cardConfig));
  m.payments.listIntents.mockReturnValue(ok([]));
  m.reports.sales.mockReturnValue(ok({ groupBy: "payment", period: { from: "2026-12-08", to: "2026-12-08", timeZone: "Europe/Copenhagen" }, rows: [], totals: { saleCount: 0, refundCount: 0, netAmount: 0, vatAmount: 0, grossAmount: 0, averageSale: 0 } }));
  m.shifts.list.mockReturnValue(ok([]));
  m.staff.list.mockReturnValue(ok([]));
  m.staff.listRoles.mockReturnValue(ok([]));
  m.staff.listSessions.mockReturnValue(ok([]));
  m.registers.syncStatus.mockReturnValue(ok({ registers: [], totalRegisters: 0 }));
  m.transactions.list.mockReturnValue(ok({ items: [receipt], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 }, summary: { transactionCount: 1, totalNetAmount: 33.84, totalVatAmount: 8.46, totalGrossAmount: 42.3 } }));
});

describe("Payments page", () => {
  it("lists card payment attempts, including declined ones", async () => {
    m.payments.listIntents.mockReturnValue(ok([
      intent("approved", { id: "pi1", cardBrand: "Visa", maskedPan: "**** 4242", authCode: "123456", createdAt: "2026-12-05T10:00:00Z" }),
      intent("declined", { id: "pi2", failureReason: "Declined by the card issuer: insufficient funds.", createdAt: "2026-12-05T10:05:00Z" }),
    ]));
    render(<PaymentsPage />);
    const section = (await screen.findByRole("heading", { name: "Card payment attempts" })).closest("section") ?? document.body;
    expect(await within(section as HTMLElement).findByText("Declined by the card issuer: insufficient funds.")).toBeInTheDocument();
    expect(within(section as HTMLElement).getByText("Visa **** 4242")).toBeInTheDocument();
    expect(within(section as HTMLElement).getByText("Auth code 123456")).toBeInTheDocument();
    expect(m.payments.listIntents).toHaveBeenCalledWith(25);
    expect(screen.getByText("No receipt linked. Check the payment before charging again.")).toBeInTheDocument();
    m.payments.listIntents.mockReturnValue(ok([]));
    fireEvent.click(screen.getByRole("checkbox", { name: "Only live approvals without a receipt" }));
    expect(await screen.findByText("No unmatched approvals on this page")).toBeInTheDocument();
    expect(m.payments.listIntents).toHaveBeenCalledWith(26, "unlinked", 0);
  });

  it("shows cash rounding on ledger rows", async () => {
    render(<PaymentsPage />);
    expect(await screen.findByText(/paid 42,50 DKK/)).toBeInTheDocument();
  });

  it("retries a failed sale with the SAME idempotency key and reports a replay", async () => {
    m.transactions.create
      .mockRejectedValueOnce(new ApiError(0, "The server took too long to respond. Please try again."))
      .mockReturnValueOnce(ok({ ...receipt, idempotentReplay: true }));

    render(<PaymentsPage />);
    fireEvent.click(await screen.findByRole("button", { name: /new pos sale/i }));
    await screen.findByText(/cash due 42,50 DKK/);

    const form = document.getElementById("pos-sale-form") as HTMLFormElement;
    fireEvent.submit(form);
    expect(await screen.findByText(/took too long/i)).toBeInTheDocument();
    fireEvent.submit(form);
    expect(await screen.findByText(/already recorded as receipt #1001/i)).toBeInTheDocument();

    expect(m.transactions.create).toHaveBeenCalledTimes(2);
    const firstKey = m.transactions.create.mock.calls[0][0].clientTransactionId;
    const secondKey = m.transactions.create.mock.calls[1][0].clientTransactionId;
    expect(firstKey).toMatch(/.{8,}/);
    expect(secondKey).toBe(firstKey);
    expect(m.transactions.create.mock.calls[0][0].payments[0].amount).toBe(43);
    expect(m.transactions.create.mock.calls[0][0].isTraining).toBe(false);
  });

  it("forces training mode while company ownership is unverified", async () => {
    authState.user.cvrVerifiedAt = null;
    m.transactions.create.mockReturnValueOnce(ok({ ...receipt, isTraining: true }));
    render(<PaymentsPage />);
    fireEvent.click(await screen.findByRole("button", { name: /new pos sale/i }));
    const checkbox = await screen.findByRole("checkbox", { name: /training mode/i });
    expect(checkbox).toBeChecked();
    expect(checkbox).toBeDisabled();
    expect(screen.getByText(/live sales unlock once you verify/i)).toBeInTheDocument();
    fireEvent.submit(document.getElementById("pos-sale-form") as HTMLFormElement);
    await waitFor(() => expect(m.transactions.create).toHaveBeenCalledTimes(1));
    expect(m.transactions.create.mock.calls[0][0].isTraining).toBe(true);
  });

  it("prints and emails a receipt copy from the receipt drawer", async () => {
    m.transactions.get.mockReturnValue(ok({ ...receipt, lines: [], payments: [] }));
    m.transactions.receiptHtml.mockReturnValue(Promise.resolve("<html>KOPI</html>"));
    m.transactions.emailReceipt.mockReturnValue(ok({ delivered: true, receiptNumber: 1001 }));
    render(<PaymentsPage />);
    fireEvent.click(await screen.findByLabelText(/open receipt 1001/i));

    fireEvent.click(await screen.findByRole("button", { name: /print receipt/i }));
    await waitFor(() => expect(printHtml).toHaveBeenCalledWith("<html>KOPI</html>", "Receipt 1001"));
    expect(m.transactions.receiptHtml).toHaveBeenCalledWith("t1");

    fireEvent.change(screen.getByLabelText(/customer email/i), { target: { value: "kunde@example.dk" } });
    fireEvent.click(screen.getByRole("button", { name: /email receipt/i }));
    expect(await screen.findByText(/emailed to kunde@example\.dk/i)).toBeInTheDocument();
    expect(m.transactions.emailReceipt).toHaveBeenCalledWith("t1", "kunde@example.dk");
  });

  it("does not offer email for training receipts", async () => {
    m.transactions.get.mockReturnValue(ok({ ...receipt, isTraining: true, lines: [], payments: [] }));
    render(<PaymentsPage />);
    fireEvent.click(await screen.findByLabelText(/open receipt 1001/i));
    expect(await screen.findByText(/training receipts cannot be emailed/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /email receipt/i })).not.toBeInTheDocument();
  });

  it("blocks a clearly short tender before calling the server", async () => {
    render(<PaymentsPage />);
    fireEvent.click(await screen.findByRole("button", { name: /new pos sale/i }));
    const tender = await screen.findByPlaceholderText("125,50");
    fireEvent.change(tender, { target: { value: "20,00" } });
    fireEvent.submit(document.getElementById("pos-sale-form") as HTMLFormElement);
    expect(await screen.findByText(/must cover the amount due/i)).toBeInTheDocument();
    expect(m.transactions.create).not.toHaveBeenCalled();
  });
});

describe("Loyalty at checkout", () => {
  it("adds a customer to the sale and reports the points earned", async () => {
    m.customers.list.mockReturnValue(ok({
      items: [{ id: "cu1", customerNumber: 7, name: "Anna Jensen", email: "anna@example.dk", phone: null, notes: "", marketingConsent: false, marketingConsentAt: null, pointsBalance: 40, totalSpent: 0, visitCount: 0, lastVisitAt: null, anonymized: false, createdAt: "", updatedAt: "" }],
      pagination: { page: 1, limit: 5, total: 1, totalPages: 1 },
    }));
    m.transactions.create.mockReturnValue(ok({ ...receipt, customerId: "cu1", loyalty: { pointsEarned: 42 } }));
    render(<PaymentsPage />);
    fireEvent.click(await screen.findByRole("button", { name: /new pos sale/i }));
    fireEvent.change(await screen.findByLabelText(/loyalty customer/i), { target: { value: "anna" } });
    fireEvent.click(await screen.findByRole("button", { name: /anna jensen/i }));
    expect(screen.getByTestId("sale-customer")).toHaveTextContent("40 points before this sale");
    fireEvent.submit(document.getElementById("pos-sale-form") as HTMLFormElement);
    await waitFor(() => expect(m.transactions.create).toHaveBeenCalledTimes(1));
    expect(m.transactions.create.mock.calls[0][0].customerId).toBe("cu1");
    expect(await screen.findByText(/anna jensen earned 42 points/i)).toBeInTheDocument();
  });

  it("can refund without putting goods back in stock", async () => {
    m.transactions.get.mockReturnValue(ok({ ...receipt, lines: [], payments: [] }));
    m.transactions.refund.mockReturnValue(ok({ ...receipt, id: "r9", receiptNumber: 1009, amountDue: -42.5 }));
    render(<PaymentsPage />);
    fireEvent.click(await screen.findByLabelText(/open receipt 1001/i));
    fireEvent.click(await screen.findByLabelText(/put returned goods back in stock/i));
    fireEvent.click(screen.getByRole("button", { name: /refund entire receipt/i }));
    await waitFor(() => expect(m.transactions.refund).toHaveBeenCalledTimes(1));
    expect(m.transactions.refund.mock.calls[0][1]).toMatchObject({ restock: false });
  });
});

describe("Card terminal", () => {
  const openCardSale = async () => {
    render(<PaymentsPage />);
    fireEvent.click(await screen.findByRole("button", { name: /new pos sale/i }));
    fireEvent.change(await screen.findByLabelText("Payment method"), { target: { value: "CARD" } });
    expect(await screen.findByLabelText(/card amount/i)).toHaveValue("42.30");
  };

  it("charges the card, waits for approval and records the sale with the payment", async () => {
    m.payments.createIntent.mockReturnValue(ok(intent("pending")));
    m.payments.getIntent.mockReturnValue(ok(intent("approved", { cardBrand: "Visa", maskedPan: "**** 4242", authCode: "123456" })));
    m.transactions.create.mockReturnValue(ok({ ...receipt, rounding: 0, amountDue: 42.3 }));
    await openCardSale();
    expect(screen.getByTestId("card-terminal-status")).toHaveTextContent(/simulated terminal/i);
    fireEvent.click(screen.getByRole("button", { name: /charge card/i }));
    await waitFor(() => expect(m.payments.createIntent).toHaveBeenCalledWith({ amount: 42.3, isTraining: false, deviceId: null }));
    await waitFor(() => expect(m.transactions.create).toHaveBeenCalled(), { timeout: 3000 });
    expect(m.transactions.create.mock.calls[0][0].payments[0]).toEqual({ paymentMethodCode: "CARD", amount: 42.3, paymentIntentId: "pi1" });
    expect(await screen.findByText(/recorded receipt #1001/i)).toBeInTheDocument();
  });

  it("shows a decline and records nothing", async () => {
    m.payments.createIntent.mockReturnValue(ok(intent("pending")));
    m.payments.getIntent.mockReturnValue(ok(intent("declined", { failureReason: "Declined by the card issuer: insufficient funds." })));
    await openCardSale();
    fireEvent.click(screen.getByRole("button", { name: /charge card/i }));
    expect(await screen.findAllByText(/insufficient funds/i, {}, { timeout: 3000 })).not.toHaveLength(0);
    expect(m.transactions.create).not.toHaveBeenCalled();
  });

  it("releases the approval when the sale cannot be recorded", async () => {
    m.payments.createIntent.mockReturnValue(ok(intent("approved")));
    m.transactions.create.mockRejectedValue(new ApiError(400, "Shift is closed."));
    m.payments.cancelIntent.mockReturnValue(ok(intent("canceled")));
    await openCardSale();
    fireEvent.click(screen.getByRole("button", { name: /charge card/i }));
    expect(await screen.findByText(/shift is closed/i)).toBeInTheDocument();
    expect(m.payments.cancelIntent).toHaveBeenCalledWith("pi1");
  });
});

describe("Staff page", () => {
  it("flags locked accounts and accounts without a role", async () => {
    m.staff.listRoles.mockReturnValue(ok([{ id: "r1", merchantId: "u", name: "kasserer", permissionsBlob: '{"sale":true,"refund":"yes"}', createdAt: "", updatedAt: "" }]));
    m.staff.list.mockReturnValue(ok([
      { id: "s1", merchantId: "u", username: "anna", roleId: "r1", active: true, lockedUntil: "2099-01-01T00:00:00Z", createdAt: "", updatedAt: "" },
      { id: "s2", merchantId: "u", username: "bo", roleId: null, active: true, lockedUntil: null, createdAt: "", updatedAt: "" },
    ]));
    render(<StaffPage />);
    expect(await screen.findByText(/Locked until/)).toBeInTheDocument();
    expect(screen.getByText("No role")).toBeInTheDocument();
    // "refund": "yes" is not exactly true, so it must render as denied (deny-by-default like the backend).
    expect(screen.getByText("Issue refunds")).toHaveClass("line-through");
    expect(screen.getByText("Record sales")).not.toHaveClass("line-through");
  });
});

describe("Compliance page", () => {
  beforeEach(() => {
    m.compliance.listSaftExports.mockReturnValue(ok([]));
    m.compliance.journal.mockReturnValue(ok([{ id: 1, merchantId: "u", eventType: "SALE", eventDatetime: "2026-12-05T10:00:00Z", data: '{"receipt":1001}', chainSeq: 1, hash: "a".repeat(64) }]));
    m.compliance.auditLogs.mockReturnValue(ok([{ id: 1, merchantId: "u", entityType: "product", entityId: "p1", action: "update", changeDatetime: "2026-12-05T10:00:00Z", oldValues: '{"salePrice":40}', newValues: '{"salePrice":42}' }]));
    m.compliance.outboundSync.mockReturnValue(ok([]));
  });

  it("shows a broken journal chain clearly", async () => {
    m.compliance.verifyJournal.mockReturnValue(ok({ valid: false, checkedEvents: 4, legacyUnchainedEvents: 0, brokenAt: { id: 5, chainSeq: 5, reason: "event contents do not match stored hash" } }));
    render(<CompliancePage />);
    fireEvent.click(await screen.findByRole("tab", { name: /electronic journal/i }));
    fireEvent.click(screen.getByRole("button", { name: /verify integrity/i }));
    expect(await screen.findByText(/possible tampering/i)).toBeInTheDocument();
    expect(screen.getAllByText(/do not match stored hash/i).length).toBeGreaterThan(0);
  });

  it("renders audit log dates from changeDatetime (not createdAt)", async () => {
    render(<CompliancePage />);
    fireEvent.click(await screen.findByRole("tab", { name: /config audit logs/i }));
    await waitFor(() => expect(screen.getByText(/05\.12\.2026|05-12-2026|5\.12\.2026/)).toBeInTheDocument());
  });
});

const xReport = {
  id: null, type: "X", scopeKey: "web", scopeLabel: "Portal web terminal", deviceId: null, branchId: null, zNumber: 3,
  periodStart: "2026-12-04T22:00:00Z", periodEnd: "2026-12-05T12:00:00Z", fromReceiptNumber: 1001, toReceiptNumber: 1004,
  transactionCount: 4, saleCount: 3, refundCount: 1, grossSales: 300, refunds: 50, netAmount: 200, vatAmount: 50, grossAmount: 250,
  rounding: 0.25, amountDue: 250.25, trainingCount: 2, trainingGross: 80,
  vatBreakdown: [{ rate: 25, net: 200, vat: 50, gross: 250 }],
  paymentBreakdown: [{ code: "CASH", description: "Kontant", isDigital: false, amount: 250.25, count: 4 }],
  grandTotalSales: 1300, grandTotalRefunds: 50, grandTotal: 1250, hash: null, prevHash: null, createdAt: null,
};
const zReport = { ...xReport, id: "z2", type: "Z", zNumber: 2, hash: "b".repeat(64), prevHash: "a".repeat(64), createdAt: "2026-12-04T22:00:00Z" };

describe("Reports page", () => {
  beforeEach(() => {
    m.reports.x.mockReturnValue(ok(xReport));
    m.reports.listZ.mockReturnValue(ok({ items: [zReport], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } }));
  });

  it("shows the live X-report breakdown and Z history", async () => {
    render(<ReportsPage />);
    expect(await screen.findByText(/next Z-report will be no\. 3/)).toBeInTheDocument();
    expect(m.reports.x).toHaveBeenCalledWith("web");
    expect(screen.getByText("#2")).toBeInTheDocument();
    expect(screen.getByText(/2 training receipts/)).toBeInTheDocument();
    expect(screen.getAllByText("Kontant").length).toBeGreaterThan(0);
  });

  it("closes the day only after confirmation", async () => {
    m.reports.createZ.mockReturnValue(ok({ ...zReport, id: "z3", zNumber: 3 }));
    render(<ReportsPage />);
    fireEvent.click(await screen.findByRole("button", { name: /close day \(z-report\)/i }));
    expect(m.reports.createZ).not.toHaveBeenCalled();
    expect(screen.getByText(/cannot be undone/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^close day$/i }));
    await waitFor(() => expect(m.reports.createZ).toHaveBeenCalledWith(null));
    expect(await screen.findByText(/Z-report no\. 3 closed/)).toBeInTheDocument();
  });

  it("warns loudly when the Z-report chain is broken", async () => {
    m.reports.verify.mockReturnValue(ok({ valid: false, checkedReports: 1, brokenAt: { id: "z2", zNumber: 2, scopeKey: "web", reason: "hash mismatch" } }));
    render(<ReportsPage />);
    fireEvent.click(await screen.findByRole("button", { name: /verify z-report chain/i }));
    expect(await screen.findByText(/BROKEN at Z no\. 2: hash mismatch/)).toBeInTheDocument();
  });
});

describe("CVR ownership (Virk code)", () => {
  it("shows Verified on the company page once ownership is verified", () => {
    render(<CompanyOwnershipCard />);
    expect(screen.getByText("Verified")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /verify now/i })).not.toBeInTheDocument();
  });

  it("lets the owner skip the signup step (training mode only)", () => {
    const onSkip = vi.fn();
    render(<CvrOwnershipStep onVerified={vi.fn()} onSkip={onSkip} />);
    expect(screen.getByText(/training mode only/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /skip for now/i }));
    expect(onSkip).toHaveBeenCalled();
  });

  it("calls onVerified after the code is accepted", async () => {
    const onVerified = vi.fn();
    m.cvrOwnership.sendCode.mockReturnValue(ok({ sentTo: "i***@kaffe.dk", delivered: true, expiresInMinutes: 30 }));
    m.cvrOwnership.verifyCode.mockReturnValue(ok({ verified: true }));
    render(<CvrOwnershipStep onVerified={onVerified} />);
    fireEvent.click(screen.getByRole("button", { name: /send code/i }));
    fireEvent.change(await screen.findByLabelText(/verification code/i), { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: /^verify$/i }));
    await waitFor(() => expect(onVerified).toHaveBeenCalled());
    expect(m.cvrOwnership.verifyCode).toHaveBeenCalledWith("654321");
  });

  it("sends a code to the masked CVR email and verifies it", async () => {
    authState.user.cvrVerifiedAt = null;
    m.cvrOwnership.sendCode.mockReturnValue(ok({ sentTo: "i***@kaffe.dk", delivered: false, expiresInMinutes: 30, devCode: "123456" }));
    m.cvrOwnership.verifyCode.mockReturnValue(ok({ verified: true }));
    render(<CompanyOwnershipCard />);
    expect(screen.getByText("Not verified")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /verify now/i }));
    fireEvent.click(await screen.findByRole("button", { name: /send code/i }));
    expect(await screen.findByText("i***@kaffe.dk")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/verification code/i), { target: { value: "12a3456" } });
    fireEvent.click(screen.getByRole("button", { name: /^verify$/i }));
    await waitFor(() => expect(m.cvrOwnership.verifyCode).toHaveBeenCalledWith("123456"));
    expect(authState.refreshUser).toHaveBeenCalled();
  });

  it("explains manual verification when Virk has no email", async () => {
    authState.user.cvrVerifiedAt = null;
    m.cvrOwnership.sendCode.mockRejectedValue(new ApiError(422, "The CVR register has no email address for this company."));
    render(<CvrOwnershipStep onVerified={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /send code/i }));
    expect(await screen.findByText(/no email address/i)).toBeInTheDocument();
    expect(screen.getByText(/verify your company manually/i)).toBeInTheDocument();
  });
});

describe("Partial refunds", () => {
  const detail = {
    ...receipt,
    status: "partially_refunded",
    lines: [
      { id: "l1", sequenceNo: 1, productName: "Tebirkes", quantity: 3, unitPriceExVat: 9.84, lineDiscount: 0, lineNetAmount: 29.52, lineVatRate: 25, lineVatAmount: 7.38, lineGrossAmount: 36.9, refundedQuantity: 1, refundableQuantity: 2 },
      { id: "l2", sequenceNo: 2, productName: "Frimærke", quantity: 1, unitPriceExVat: 10, lineDiscount: 0, lineNetAmount: 10, lineVatRate: 0, lineVatAmount: 0, lineGrossAmount: 10, refundedQuantity: 0, refundableQuantity: 1 },
    ],
    payments: [],
    refunds: [{ id: "r1", receiptNumber: 1002, transactionDatetime: "2026-12-05T11:00:00Z", grossAmount: -12.3, amountDue: -12.3 }],
  };

  it("refunds only the selected units, paid back by the chosen method", async () => {
    m.transactions.get.mockReturnValue(ok(detail));
    m.transactions.refund.mockReturnValue(ok({ ...receipt, id: "r2", receiptNumber: 1003, amountDue: -24.5 }));
    render(<PaymentsPage />);
    fireEvent.click(await screen.findByLabelText(/open receipt 1001/i));
    expect(await screen.findByText("1 returned")).toBeInTheDocument();
    expect(screen.getByText("#1002")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/units of tebirkes to refund/i), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText(/refund payment method/i), { target: { value: "CASH" } });
    fireEvent.click(screen.getByRole("button", { name: /refund selected/i }));
    await waitFor(() => expect(m.transactions.refund).toHaveBeenCalledTimes(1));
    expect(m.transactions.refund.mock.calls[0][1]).toMatchObject({ lines: [{ lineId: "l1", quantity: 2 }], refundPaymentMethodCode: "CASH" });
    expect(await screen.findByText(/refund receipt #1003/i)).toBeInTheDocument();
  });

  it("blocks refunding more units than are left", async () => {
    m.transactions.get.mockReturnValue(ok(detail));
    render(<PaymentsPage />);
    fireEvent.click(await screen.findByLabelText(/open receipt 1001/i));
    fireEvent.change(await screen.findByLabelText(/units of tebirkes to refund/i), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: /refund selected/i }));
    expect(await screen.findByText(/only 2 of tebirkes/i)).toBeInTheDocument();
    expect(m.transactions.refund).not.toHaveBeenCalled();
  });

  it("refunds everything left without a line list", async () => {
    m.transactions.get.mockReturnValue(ok(detail));
    m.transactions.refund.mockReturnValue(ok({ ...receipt, id: "r3", receiptNumber: 1004, amountDue: -34.6 }));
    render(<PaymentsPage />);
    fireEvent.click(await screen.findByLabelText(/open receipt 1001/i));
    fireEvent.click(await screen.findByRole("button", { name: /refund everything left/i }));
    await waitFor(() => expect(m.transactions.refund).toHaveBeenCalledTimes(1));
    expect(m.transactions.refund.mock.calls[0][1].lines).toBeUndefined();
  });
});

describe("POS devices page", () => {
  beforeEach(() => {
    m.devices.list.mockReturnValue(ok([
      { id: "d1", registerId: "reg1", tokenPrefix: "spd_AbCdEfGh", lastUsedAt: "2026-12-05T10:00:00Z", lastUsedIp: "10.0.0.5", revokedAt: null, createdAt: "2026-12-01T10:00:00Z", registerName: "Kasse 1", terminalId: "T-1", branchId: "b1", registerStatus: "online", active: true },
    ]));
    m.devices.listPairingCodes.mockReturnValue(ok([]));
  });

  it("creates a pairing code that is valid for 24 hours", async () => {
    m.devices.createPairingCode.mockReturnValue(ok({ id: "pc1", code: "ABCD-2345", expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(), expiresInMinutes: 1440, name: "Kasse 2", branchId: "b1" }));
    render(<DevicesPage />);
    expect(await screen.findByText("Kasse 1")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Nørrebro" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/register name/i), { target: { value: "Kasse 2" } });
    fireEvent.change(screen.getByLabelText(/branch/i), { target: { value: "b1" } });
    fireEvent.click(screen.getByRole("button", { name: /create pairing code/i }));
    expect(await screen.findByTestId("pairing-code")).toHaveTextContent("ABCD-2345");
    expect(m.devices.createPairingCode).toHaveBeenCalledWith({ name: "Kasse 2", branchId: "b1" });
    expect(screen.getByText(/expires in (23 h 59|24 h 0) min/i)).toBeInTheDocument();
    await waitFor(() => expect(m.devices.listPairingCodes).toHaveBeenCalledTimes(2));
  });

  it("lists pending pairing codes and cancels one", async () => {
    m.devices.listPairingCodes.mockReturnValue(ok([
      { id: "pc9", name: "Kasse 3", branchId: "b1", branchName: "Nørrebro", expiresAt: new Date(Date.now() + 20 * 3600_000).toISOString(), createdAt: new Date().toISOString() },
    ]));
    m.devices.cancelPairingCode.mockReturnValue(ok({ id: "pc9", cancelled: true }));
    render(<DevicesPage />);
    const list = await screen.findByTestId("pending-codes");
    expect(within(list).getByText("Kasse 3")).toBeInTheDocument();
    fireEvent.click(within(list).getByRole("button", { name: /cancel code/i }));
    await waitFor(() => expect(m.devices.cancelPairingCode).toHaveBeenCalledWith("pc9"));
    expect(await screen.findByText(/pairing code for Kasse 3 was cancelled/i)).toBeInTheDocument();
  });

  it("revokes a device only after confirmation", async () => {
    m.devices.revoke.mockReturnValue(ok({ revoked: true, id: "d1" }));
    render(<DevicesPage />);
    fireEvent.click(await screen.findByRole("button", { name: /^revoke$/i }));
    expect(m.devices.revoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /revoke device/i }));
    await waitFor(() => expect(m.devices.revoke).toHaveBeenCalledWith("d1"));
    expect(await screen.findByText(/can no longer reach StarPay/i)).toBeInTheDocument();
  });
});

describe("Sales & VAT reports page", () => {
  beforeEach(() => {
    m.reports.sales.mockImplementation(({ groupBy }: { groupBy: string }) =>
      ok({
        groupBy,
        period: { from: "2026-12-01", to: "2026-12-05", timeZone: "Europe/Copenhagen" },
        rows: groupBy === "category"
          ? [{ key: "c1", label: "Bageri", transactionCount: 2, quantity: 5, netAmount: 46, vatAmount: 11.5, grossAmount: 57.5 }]
          : [
              { key: "p1", label: "Tebirkes", transactionCount: 2, quantity: 3, netAmount: 30, vatAmount: 7.5, grossAmount: 37.5 },
              { key: "p2", label: "Frimærke", transactionCount: 1, quantity: 2, netAmount: 20, vatAmount: 0, grossAmount: 20 },
            ],
        totals: { saleCount: 2, refundCount: 1, netAmount: 66, vatAmount: 11.5, grossAmount: 77.5, averageSale: 45 },
      })
    );
    m.reports.vat.mockReturnValue(ok({
      period: { from: "2026-12-01", to: "2026-12-05", timeZone: "Europe/Copenhagen" },
      rates: [
        { rate: 25, salesNet: 56, salesVat: 14, refundNet: -10, refundVat: -2.5, netAmount: 46, vatAmount: 11.5, grossAmount: 57.5 },
        { rate: 0, salesNet: 20, salesVat: 0, refundNet: 0, refundVat: 0, netAmount: 20, vatAmount: 0, grossAmount: 20 },
      ],
      totals: { netAmount: 66, vatAmount: 11.5, grossAmount: 77.5, zeroRatedNet: 20 },
    }));
    m.reports.downloadSalesCsv.mockResolvedValue(undefined);
  });

  it("shows sales rows, KPIs and the VAT to report", async () => {
    render(<AnalyticsPage />);
    expect(await screen.findByText("Tebirkes")).toBeInTheDocument();
    expect(screen.getByTestId("vat-total")).toHaveTextContent(/11,50/);
    expect(screen.getByText(/VAT-free turnover/)).toBeInTheDocument();
    expect(screen.getByText("65,2 %")).toBeInTheDocument(); // share of 37,50 in 57,50
  });

  it("switches grouping, period and downloads CSV", async () => {
    render(<AnalyticsPage />);
    await screen.findByText("Tebirkes");
    fireEvent.click(screen.getByRole("tab", { name: "Categories" }));
    expect(await screen.findByText("Bageri")).toBeInTheDocument();
    expect(m.reports.sales).toHaveBeenLastCalledWith(expect.objectContaining({ groupBy: "category" }));

    fireEvent.click(screen.getByRole("button", { name: "Last month" }));
    await waitFor(() => {
      const last = m.reports.vat.mock.calls.at(-1)?.[0];
      expect(last.from.endsWith("-01")).toBe(true);
      expect(last.to < last.from).toBe(false);
    });

    fireEvent.click(screen.getByRole("button", { name: /download csv/i }));
    await waitFor(() => expect(m.reports.downloadSalesCsv).toHaveBeenCalledWith(expect.objectContaining({ groupBy: "category" })));
  });

  it("blocks a reversed period without calling the API", async () => {
    render(<AnalyticsPage />);
    await screen.findByText("Tebirkes");
    const calls = m.reports.sales.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2030-01-01" } });
    expect(await screen.findByText(/end date must be on or after/i)).toBeInTheDocument();
    expect(m.reports.sales.mock.calls.length).toBe(calls);
  });
});
