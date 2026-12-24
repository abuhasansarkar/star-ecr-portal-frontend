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
      inventory: { list: vi.fn(), movements: vi.fn(), updateSettings: vi.fn(), adjust: vi.fn() },
      customers: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), erase: vi.fn(), changePoints: vi.fn() },
      loyalty: { get: vi.fn(), update: vi.fn() },
      notifications: { list: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() },
      billing: { overview: vi.fn(), choosePlan: vi.fn(), cancel: vi.fn(), resume: vi.fn(), invoiceHtml: vi.fn() },
    },
  };
});
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/dashboard" }));
vi.mock("@/utils/print", () => ({ printHtml: vi.fn(() => Promise.resolve()) }));

import { api, ApiError } from "@/lib/api";
import { printHtml } from "@/utils/print";
import InventoryPage from "@/app/dashboard/inventory/page";
import CustomersPage from "@/app/dashboard/customers/page";
import BillingPage from "@/app/dashboard/billing/page";
import NotificationBell from "@/components/dashboard/NotificationBell";
import type { BillingOverview, Customer, CustomerDetail, InventoryItem } from "@/types/api";

const m = api as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>;

const item = (over: Partial<InventoryItem> = {}): InventoryItem => ({
  productId: "p1", name: "Øl", barcode: "5701", productCode: null, unit: "pcs", categoryId: "c1", isActive: true,
  trackStock: true, stockQuantity: 2, lowStockThreshold: 3, purchasePrice: 8, salePrice: 20, stockValue: 16, status: "low", ...over,
});

const customer = (over: Partial<Customer> = {}): Customer => ({
  id: "cu1", customerNumber: 1, name: "Anna Jensen", email: "anna@example.dk", phone: "+4512345678", notes: "", marketingConsent: true,
  marketingConsentAt: "2026-12-01T10:00:00Z", pointsBalance: 120, totalSpent: 240, visitCount: 3, lastVisitAt: "2026-12-04T10:00:00Z",
  anonymized: false, createdAt: "2026-11-01T10:00:00Z", updatedAt: "2026-12-04T10:00:00Z", ...over,
});
const detail = (over: Partial<CustomerDetail> = {}): CustomerDetail => ({
  ...customer(),
  ledger: [{ id: "l1", kind: "earn", points: 120, balanceAfter: 120, transactionId: "t1", reason: null, createdAt: "2026-12-04T10:00:00Z" }],
  receipts: [{ id: "t1", receiptNumber: 1001, transactionDatetime: "2026-12-04T10:00:00Z", amountDue: 120, status: "completed", isRefund: false }],
  ...over,
});
const loyalty = { enabled: true, pointsPerDkk: 1, rewardThresholdPoints: 100, rewardDescription: "Gratis kaffe", updatedAt: null };

const day = 86_400_000;
const overview = (over: Partial<BillingOverview> = {}): BillingOverview => ({
  subscription: { plan: "pro", planName: "Pro", status: "trialing", billingInterval: "month", provider: "manual", trialEndsAt: new Date(Date.now() + 12 * day).toISOString(), currentPeriodStart: null, currentPeriodEnd: null, cancelAtPeriodEnd: false, canceledAt: null },
  active: true,
  limits: { registers: null, branches: null, staff: null, teamMembers: null },
  usage: { registers: 1, branches: 1, staff: 2, teamMembers: 0 },
  plans: [
    { code: "starter", name: "Starter", price: 149, priceInclVat: 186.25, yearlyPrice: null, yearlyPriceInclVat: null, extraRegisterPrice: null, features: [], limits: { registers: 1, branches: 1, staff: 5, teamMembers: 1 } },
    { code: "business", name: "Business", price: 349, priceInclVat: 436.25, yearlyPrice: null, yearlyPriceInclVat: null, extraRegisterPrice: null, features: [], limits: { registers: 3, branches: 3, staff: 25, teamMembers: 5 } },
    { code: "pro", name: "Pro", price: 799, priceInclVat: 998.75, yearlyPrice: null, yearlyPriceInclVat: null, extraRegisterPrice: null, features: [], limits: { registers: null, branches: null, staff: null, teamMembers: null } },
  ],
  invoices: [],
  provider: { name: "manual", label: "Invoice", simulated: false },
  trialDays: 30,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.inventory.list.mockReturnValue(ok({
    items: [item(), item({ productId: "p2", name: "Kaffe", trackStock: false, stockQuantity: 0, lowStockThreshold: null, stockValue: 0, status: "untracked" })],
    pagination: { page: 1, limit: 50, total: 2, totalPages: 1 },
    summary: { trackedCount: 1, lowCount: 1, outCount: 0, stockValue: 16 },
  }));
  m.inventory.movements.mockReturnValue(ok({ items: [], pagination: { page: 1, limit: 30, total: 0, totalPages: 1 } }));
  m.customers.list.mockReturnValue(ok({ items: [customer()], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } }));
  m.customers.get.mockReturnValue(ok(detail()));
  m.loyalty.get.mockReturnValue(ok(loyalty));
  m.billing.overview.mockReturnValue(ok(overview()));
});

describe("Inventory", () => {
  it("lists stock with status and a summary", async () => {
    render(<InventoryPage />);
    expect(await screen.findByText("Øl")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("Low")).toBeInTheDocument();
    expect(within(table).getByText("Not tracked")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /manage stock for kaffe/i })).toHaveTextContent("Track stock");
    expect(screen.getAllByText("16,00 DKK")).toHaveLength(2); // stat card + row
  });

  it("records goods received and shows the new level", async () => {
    m.inventory.adjust.mockReturnValue(ok({ movement: {}, item: item({ stockQuantity: 14, status: "ok" }) }));
    render(<InventoryPage />);
    fireEvent.click(await screen.findByRole("button", { name: /manage stock for øl/i }));
    const dialog = await screen.findByRole("dialog", { name: "Øl" });
    fireEvent.change(within(dialog).getByLabelText(/quantity received/i), { target: { value: "12" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Record" }));
    await waitFor(() => expect(m.inventory.adjust).toHaveBeenCalledWith("p1", { kind: "receive", quantity: 12, reason: undefined }));
    expect(await within(dialog).findByTestId("stock-level")).toHaveTextContent("14 pcs");
  });

  it("starts tracking with a low-stock level and an opening count", async () => {
    m.inventory.updateSettings.mockReturnValue(ok(item({ productId: "p2", name: "Kaffe", stockQuantity: 24, lowStockThreshold: 5, status: "ok" })));
    render(<InventoryPage />);
    fireEvent.click(await screen.findByRole("button", { name: /manage stock for kaffe/i }));
    const dialog = await screen.findByRole("dialog", { name: "Kaffe" });
    fireEvent.change(within(dialog).getByLabelText(/low level \(yellow\)/i), { target: { value: "5" } });
    fireEvent.change(within(dialog).getByLabelText(/critical level \(red\)/i), { target: { value: "2" } });
    fireEvent.change(within(dialog).getByLabelText(/opening count/i), { target: { value: "24" } });
    const toggle = within(dialog).getByRole("switch", { name: /track stock/i });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    fireEvent.click(toggle);
    await waitFor(() => expect(m.inventory.updateSettings).toHaveBeenCalledWith("p2", { trackStock: true, lowStockThreshold: 5, criticalStockThreshold: 2, initialQuantity: 24 }));
    // The confirmation shows inside the drawer, not behind it.
    expect(await within(dialog).findByTestId("stock-drawer-message")).toHaveTextContent(/stock tracking is on for kaffe/i);
  });

  it("refuses a critical level that is not below the low level", async () => {
    render(<InventoryPage />);
    fireEvent.click(await screen.findByRole("button", { name: /manage stock for kaffe/i }));
    const dialog = await screen.findByRole("dialog", { name: "Kaffe" });
    fireEvent.change(within(dialog).getByLabelText(/low level \(yellow\)/i), { target: { value: "2" } });
    fireEvent.change(within(dialog).getByLabelText(/critical level \(red\)/i), { target: { value: "3" } });
    fireEvent.click(within(dialog).getByRole("switch", { name: /track stock/i }));
    expect(await within(dialog).findByTestId("stock-drawer-message")).toHaveTextContent(/must be below the low-stock level/i);
    expect(m.inventory.updateSettings).not.toHaveBeenCalled();
  });
});

describe("Customers & loyalty", () => {
  it("adds a customer", async () => {
    m.customers.create.mockReturnValue(ok(customer({ id: "cu2", customerNumber: 2, name: "Bo Hansen", email: null, phone: null, pointsBalance: 0 })));
    m.customers.get.mockReturnValue(ok(detail({ id: "cu2", customerNumber: 2, name: "Bo Hansen", pointsBalance: 0, ledger: [], receipts: [] })));
    render(<CustomersPage />);
    await screen.findByText("Anna Jensen");
    fireEvent.click(screen.getByRole("button", { name: "+ New customer" }));
    const dialog = await screen.findByRole("dialog", { name: "New customer" });
    fireEvent.change(within(dialog).getByLabelText(/^name/i), { target: { value: "Bo Hansen" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Add customer" }));
    await waitFor(() => expect(m.customers.create).toHaveBeenCalledWith({ name: "Bo Hansen", email: null, phone: null, notes: "", marketingConsent: false }));
    expect(await screen.findByText(/added bo hansen as customer no\. 2/i)).toBeInTheDocument();
    expect(await screen.findByRole("dialog", { name: "Customer no. 2" })).toBeInTheDocument();
  });

  it("gives a reward once the customer has enough points", async () => {
    m.customers.changePoints.mockReturnValue(ok({ entry: {}, customer: customer({ pointsBalance: 20 }) }));
    render(<CustomersPage />);
    fireEvent.click(await screen.findByRole("row", { name: /open customer anna jensen/i }));
    const dialog = await screen.findByRole("dialog", { name: "Customer no. 1" });
    expect(await within(dialog).findByTestId("points-balance")).toHaveTextContent("120");
    fireEvent.click(within(dialog).getByRole("button", { name: /give reward: gratis kaffe/i }));
    expect(m.customers.changePoints).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Give reward" }));
    await waitFor(() => expect(m.customers.changePoints).toHaveBeenCalledWith("cu1", { kind: "redeem", points: 100, reason: "Gratis kaffe" }));
    expect(await screen.findByText(/anna jensen now has 20 points/i)).toBeInTheDocument();
  });

  it("erases a customer's personal data after confirmation", async () => {
    m.customers.erase.mockReturnValue(ok(customer({ name: "Anonymised customer", email: null, phone: null, anonymized: true, pointsBalance: 0 })));
    render(<CustomersPage />);
    fireEvent.click(await screen.findByRole("row", { name: /open customer anna jensen/i }));
    const dialog = await screen.findByRole("dialog", { name: "Customer no. 1" });
    fireEvent.click(await within(dialog).findByRole("button", { name: "Erase customer data" }));
    fireEvent.click(await screen.findByRole("button", { name: "Erase data" }));
    await waitFor(() => expect(m.customers.erase).toHaveBeenCalledWith("cu1"));
    expect(await screen.findByText(/personal data was erased/i)).toBeInTheDocument();
  });

  it("saves the loyalty programme", async () => {
    m.loyalty.update.mockReturnValue(ok({ ...loyalty, pointsPerDkk: 0.5 }));
    render(<CustomersPage />);
    const rate = await screen.findByLabelText(/points per dkk paid/i);
    await waitFor(() => expect(rate).toHaveValue("1"));
    fireEvent.change(rate, { target: { value: "0,5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save loyalty programme" }));
    await waitFor(() => expect(m.loyalty.update).toHaveBeenCalledWith({ enabled: true, pointsPerDkk: 0.5, rewardThresholdPoints: 100, rewardDescription: "Gratis kaffe" }));
  });
});

describe("Billing", () => {
  it("shows the trial and starts a plan after confirmation", async () => {
    m.billing.choosePlan.mockReturnValue(ok({}));
    render(<BillingPage />);
    expect(await screen.findByTestId("subscription-status")).toHaveTextContent(/12 days left/);
    expect(screen.getByText("Free trial")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Choose Starter" }));
    expect(await screen.findByText(/monthly invoice of 186,25 DKK incl\. VAT/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(m.billing.choosePlan).toHaveBeenCalledWith("starter", "month"));
    expect(await screen.findByText(/you are now on the starter plan/i)).toBeInTheDocument();
  });

  it("sells a paid year, including the registers above the included number", async () => {
    const [starter, business, pro] = overview().plans;
    m.billing.overview.mockReturnValue(ok(overview({
      usage: { registers: 2, branches: 1, staff: 2, teamMembers: 0 },
      plans: [{ ...starter, yearlyPrice: 1490, yearlyPriceInclVat: 1862.5, extraRegisterPrice: 50, features: ["Personal onboarding"] }, business, pro],
    })));
    m.billing.choosePlan.mockReturnValue(ok({}));
    render(<BillingPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Yearly" }));
    expect(screen.getByText("Personal onboarding")).toBeInTheDocument();
    expect(screen.getAllByText("Only sold by the month")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Choose Starter" }));
    // 1.490 + 12 months of one extra register at 50, plus 25 % VAT.
    expect(await screen.findByText(/yearly invoice of 2\.612,50 DKK incl\. VAT/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(m.billing.choosePlan).toHaveBeenCalledWith("starter", "year"));
  });

  it("explains a past-due subscription and opens the invoice", async () => {
    m.billing.overview.mockReturnValue(ok(overview({
      subscription: { plan: "starter", planName: "Starter", status: "past_due", billingInterval: "month", provider: "manual", trialEndsAt: null, currentPeriodStart: "2026-11-05T00:00:00Z", currentPeriodEnd: "2026-12-05T00:00:00Z", cancelAtPeriodEnd: false, canceledAt: null },
      active: false,
      limits: { registers: 1, branches: 1, staff: 5, teamMembers: 1 },
      invoices: [{ id: "i1", invoiceNumber: "SP-000001", plan: "starter", description: "StarPay Starter, monthly subscription", periodStart: "2026-11-05T00:00:00Z", periodEnd: "2026-12-05T00:00:00Z", net: 149, vatRate: 25, vat: 37.25, gross: 186.25, currency: "DKK", status: "open", issuedAt: "2026-11-05T00:00:00Z", dueAt: "2026-11-19T00:00:00Z", paidAt: null, overdue: true }],
    })));
    m.billing.invoiceHtml.mockReturnValue(Promise.resolve("<html>Faktura</html>"));
    render(<BillingPage />);
    expect(await screen.findByTestId("subscription-status")).toHaveTextContent(/invoice is overdue/i);
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    expect(screen.getByText("Current plan")).toBeInTheDocument();
    for (const b of screen.getAllByRole("button", { name: "Upgrade" })) expect(b).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /open invoice sp-000001/i }));
    await waitFor(() => expect(printHtml).toHaveBeenCalledWith("<html>Faktura</html>", "Faktura SP-000001"));
  });
});

describe("Notification bell", () => {
  it("shows unread alerts, opens one and marks it read", async () => {
    m.notifications.list.mockReturnValue(ok({
      items: [{ id: "n1", type: "low_stock", severity: "warning", title: "Øl is running low", body: "", link: "/dashboard/inventory", data: { productId: "p1", name: "Øl", unit: "pcs", quantity: 2, threshold: 3 }, readAt: null, createdAt: "2026-12-05T10:00:00Z" }],
      unreadCount: 1,
    }));
    m.notifications.markRead.mockReturnValue(ok({}));
    render(<NotificationBell />);
    const bell = await screen.findByRole("button", { name: "Notifications (1 unread)" });
    fireEvent.click(bell);
    fireEvent.click(await screen.findByText("Øl is running low: 2 pcs left"));
    expect(m.notifications.markRead).toHaveBeenCalledWith("n1");
    expect(push).toHaveBeenCalledWith("/dashboard/inventory");
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("stays hidden for accounts without notifications", async () => {
    m.notifications.list.mockRejectedValue(new ApiError(403, "Complete your merchant profile."));
    const { container } = render(<NotificationBell />);
    await waitFor(() => expect(m.notifications.list).toHaveBeenCalled());
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("stays visible when the server cannot be reached for a moment", async () => {
    m.notifications.list.mockRejectedValue(new ApiError(503, "Unavailable"));
    render(<NotificationBell />);
    await waitFor(() => expect(m.notifications.list).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });
});
