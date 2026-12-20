import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

/** A small address bar: router.replace() changes it and the page renders again, as in the browser. */
const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = { path: "/admin", query: "", visited: [] as string[] };
  const go = (href: string) => {
    const [path, query = ""] = href.split("?");
    state.path = path;
    state.query = query;
    state.visited.push(href);
    listeners.forEach((listener) => listener());
  };
  return { state, go, subscribe: (listener: () => void) => (listeners.add(listener), () => listeners.delete(listener)), router: { replace: go, push: go } };
});
const mocks = vi.hoisted(() => ({ request: vi.fn(), signIn: vi.fn(), signOut: vi.fn(), lang: "en", auth: {} as Record<string, unknown> }));

vi.mock("next/navigation", async () => {
  const { useMemo, useSyncExternalStore } = await import("react");
  return {
    usePathname: () => useSyncExternalStore(nav.subscribe, () => nav.state.path),
    useSearchParams: () => {
      const query = useSyncExternalStore(nav.subscribe, () => nav.state.query);
      return useMemo(() => new URLSearchParams(query), [query]);
    },
    useRouter: () => nav.router,
  };
});
vi.mock("@/hooks", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/i18n", () => {
  const t = (text: string, values: Record<string, unknown> = {}) => Object.entries(values).reduce((out, [key, value]) => out.replace(`{${key}}`, String(value)), text);
  return { useT: () => ({ lang: mocks.lang, t }), LanguageToggle: () => null };
});
vi.mock("@/lib/api", () => ({ request: mocks.request, getApiBaseUrl: () => "", downloadFileFromApi: vi.fn(() => Promise.resolve()), api: { billing: { adminInvoiceHtml: vi.fn(() => Promise.resolve("<html>Faktura</html>")) } } }));
vi.mock("@/utils/print", () => ({ printHtml: vi.fn(() => Promise.resolve()) }));
vi.mock("@/components/dashboard/TwoFactorSettings", () => ({ default: () => <div>Two-factor settings</div> }));
vi.mock("@/components/ThemeToggle", () => ({ default: () => null }));

import { downloadFileFromApi } from "@/lib/api";
import { printHtml } from "@/utils/print";
import Dashboard from "@/components/admin/Dashboard";
import { DeviceTable } from "@/components/admin/Devices";
import { Invoices, Plans, Subscriptions } from "@/components/admin/Finance";
import MerchantDetail from "@/components/admin/MerchantDetail";
import Merchants from "@/components/admin/Merchants";
import { Announcements } from "@/components/admin/Notifications";
import PlatformShell from "@/components/admin/PlatformShell";
import { StaffContext } from "@/components/admin/platform";
import { Roles } from "@/components/admin/Staff";
import { StaffTicket, SupportSession } from "@/components/admin/Support";
import { SystemHealth } from "@/components/admin/System";
import MerchantSupport from "@/components/support/MerchantSupport";
import RestrictionNotice from "@/components/dashboard/RestrictionNotice";
import StaffInvitePage from "@/app/platform-invite/page";

const ROLES: Record<string, string[]> = {
  super_admin: ["overview", "directory", "contacts", "export", "invite", "activate", "verify", "whitelist", "team", "suspend", "devices", "sync", "revoke", "revenue", "subscriptions", "billing", "invoices", "invoice", "exceptions", "payments", "compliance", "evidence", "tickets", "tickets_all", "assist", "announce", "broadcast", "audit", "audit_all", "staff", "settings", "system"],
  support: ["directory", "devices", "sync", "subscriptions", "exceptions", "compliance", "tickets", "tickets_all", "assist", "audit"],
  finance: ["directory", "contacts", "revenue", "subscriptions", "billing", "invoices", "invoice", "exceptions", "payments", "tickets", "audit"],
};

type Handler = unknown | ((path: string, body: Record<string, unknown> | undefined) => unknown);
let routes: [method: string, path: string, handler: Handler][] = [];
/** Answers one API call; the last matching registration wins. `path` may end with * for any ending. */
const on = (method: string, path: string, handler: Handler) => routes.unshift([method, path, handler]);
const list = (items: unknown[], total = items.length) => ({ items, total, page: 1, limit: 25 });
const apiError = (message: string, status: number) => Object.assign(new Error(message), { status, statusCode: status, response: { status } });
const sent = (method: string, path: string) =>
  mocks.request.mock.calls.filter(([url, options]) => url === `/api/v1/${path}` && (options?.method ?? "GET") === method).map(([, options]) => (typeof options?.body === "string" ? JSON.parse(options.body) : options?.body));

beforeEach(() => {
  routes = [];
  nav.state.path = "/admin";
  nav.state.query = "";
  nav.state.visited = [];
  mocks.lang = "en";
  mocks.auth = { user: { id: "me", name: "Agent", email: "agent@starpay.test", role: "admin", twoFactorEnabled: true }, isLoading: false, signIn: mocks.signIn, signOut: mocks.signOut };
  vi.clearAllMocks();
  mocks.signIn.mockResolvedValue({ twoFactorRequired: false });
  mocks.signOut.mockResolvedValue(undefined);
  mocks.request.mockImplementation(async (url: string, options: { method?: string; body?: unknown } = {}) => {
    const path = url.replace("/api/v1/", "");
    const found = routes.find(([method, match]) => method === (options.method ?? "GET") && (match.endsWith("*") ? path.startsWith(match.slice(0, -1)) : match === path));
    if (!found) throw apiError(`No answer for ${options.method ?? "GET"} ${path}`, 404);
    const body = typeof options.body === "string" ? JSON.parse(options.body) : undefined;
    return { data: typeof found[2] === "function" ? (found[2] as (p: string, b: unknown) => unknown)(path, body) : found[2] };
  });
});
afterEach(() => vi.useRealTimers());

const as = (role: string, node: React.ReactNode) => render(<StaffContext.Provider value={{ role, permissions: ROLES[role] }}>{node}</StaffContext.Provider>);
const reasonAndConfirm = async (confirm: string, reason = "Checked with the owner") => {
  const dialog = await screen.findByRole("dialog");
  const field = within(dialog).queryByLabelText(/^Reason/);
  if (field) fireEvent.change(field, { target: { value: reason } });
  fireEvent.click(within(dialog).getByRole("button", { name: confirm }));
};

const merchant = (over = {}) => ({
  id: "m1", company: "Café Nord ApS", cvr: "12345678", owner: "Mette", email: "mette@cafe.dk", phone: "+4512345678", country: "DK", international: false, branches: 2, devices: 3,
  plan: "starter", subscription: "active", trial_ends_at: null, billing_interval: "month", current_period_end: null, cancel_at_period_end: false, verification: "verified", cvr_verified_at: "2026-11-01T10:00:00Z",
  account_status: "active", status_reason: null, status_since: null, reviewed: true, lifecycle: "active", created_at: "2026-10-01T10:00:00Z", last_activity: "2026-12-10T10:00:00Z", ...over,
});

describe("Console frame", () => {
  const staff = (role: string) => {
    on("GET", "admin/me", { role, permissions: ROLES[role] });
    on("GET", "admin/support/counts", { mine: 2, unassigned: 1, awaiting_reply: 0, open: 3 });
  };

  it("sends visitors to the login page and merchants to their own portal", () => {
    mocks.auth = { ...mocks.auth, user: null };
    const { unmount } = render(<PlatformShell>Secret</PlatformShell>);
    expect(nav.state.visited).toEqual(["/login"]);
    unmount();
    nav.state.visited = [];
    mocks.auth = { ...mocks.auth, user: { id: "m", role: "merchant" } };
    render(<PlatformShell>Secret</PlatformShell>);
    expect(nav.state.visited).toEqual(["/dashboard"]);
    expect(screen.queryByText("Secret")).toBeNull();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("opens without two-factor sign-in and offers it under Security", async () => {
    mocks.auth = { ...mocks.auth, user: { id: "me", role: "admin", twoFactorEnabled: false } };
    staff("super_admin");
    render(<PlatformShell>Overview page</PlatformShell>);
    expect(await screen.findByText("Overview page")).toBeInTheDocument();
    expect(nav.state.path).toBe("/admin");
    expect(screen.queryByText("Two-factor settings")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Security" }));
    expect(within(await screen.findByRole("dialog")).getByText("Two-factor settings")).toBeInTheDocument();
  });

  it("starts support in the merchant list, shows only its menu and never the overview", async () => {
    staff("support");
    render(<PlatformShell>Work area</PlatformShell>);
    await waitFor(() => expect(nav.state.path).toBe("/admin/merchants"));
    expect(screen.getByText("Work area")).toBeInTheDocument();
    act(() => nav.go("/admin"));
    await waitFor(() => expect(nav.state.path).toBe("/admin/merchants"));
    const menu = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(menu).getByText("My tickets")).toBeInTheDocument();
    for (const hidden of ["Dashboard", "Invoices", "Revenue overview", "Platform users", "Platform settings", "Announcements"]) expect(within(menu).queryByText(hidden)).toBeNull();
    expect(await within(menu).findByText("2")).toBeInTheDocument();
  });

  it("keeps a page of another role closed", async () => {
    staff("support");
    nav.state.path = "/admin/platform-users";
    render(<PlatformShell>Staff list</PlatformShell>);
    expect(await screen.findByText("This page is not part of your role")).toBeInTheDocument();
    expect(screen.queryByText("Staff list")).toBeNull();
  });

  it("hides everything when the membership is suspended", async () => {
    on("GET", "admin/me", () => {
      throw apiError("Suspended", 403);
    });
    render(<PlatformShell>Work area</PlatformShell>);
    expect(await screen.findByText("You do not have platform access")).toBeInTheDocument();
    expect(screen.queryByText("Work area")).toBeNull();
  });

  it("opens the menu on a small screen", async () => {
    staff("super_admin");
    render(<PlatformShell>Work area</PlatformShell>);
    const button = await screen.findByRole("button", { name: /Menu/ });
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: "Close menu" }));
    expect(button).toHaveAttribute("aria-expanded", "false");
  });
});

describe("Dashboard", () => {
  const data = {
    period: { from: "2026-11-17", to: "2026-12-16" }, generatedAt: "2026-12-16T10:00:00Z",
    merchants: { total: 41, active: 30, trial: 6, pending_cvr: 3, suspended: 1, international: 2, ready_for_review: 1, new: 5 },
    growth: [{ bucket: "2026-12-15", value: 2 }, { bucket: "2026-12-16", value: 3 }],
    registrations: [], devices: { total: 12, online: 7, offline: 4, never: 1, sync_failed: 2, sync_pending: 0 }, alerts: [{ type: "sync_failed", severity: "warning", count: 2 }],
  };
  it("shows the figures the role may see and links each alert to its page", async () => {
    on("GET", "admin/dashboard*", data);
    as("support", <Dashboard />);
    expect(await screen.findByText("41")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Registers with a failed sync/ })).toHaveAttribute("href", "/admin/devices?sync=failed");
    expect(screen.queryByText(/recurring revenue/i)).toBeNull();
  });
  it("asks for the chosen period", async () => {
    on("GET", "admin/dashboard*", data);
    as("support", <Dashboard />);
    await screen.findByText("41");
    fireEvent.click(screen.getByRole("button", { name: "7 days" }));
    await waitFor(() => expect(nav.state.query).toMatch(/from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/));
    await waitFor(() => expect(mocks.request.mock.calls.some(([url]) => url === `/api/v1/admin/dashboard?${nav.state.query}`)).toBe(true));
  });
  it("shows the error and tries again", async () => {
    let calls = 0;
    on("GET", "admin/dashboard*", () => {
      calls += 1;
      if (calls === 1) throw apiError("The server is busy.", 503);
      return data;
    });
    as("support", <Dashboard />);
    expect(await screen.findByRole("alert")).toHaveTextContent("The server is busy.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("41")).toBeInTheDocument();
  });
});

describe("Merchants", () => {
  it("searches, filters and sorts on the server", async () => {
    on("GET", "admin/merchants*", list([merchant()]));
    as("super_admin", <Merchants />);
    expect(screen.getByText("Loading...")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Café Nord ApS" })).toHaveAttribute("href", "/admin/merchants/m1");
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "nord" } });
    fireEvent.submit(screen.getByRole("search"));
    await waitFor(() => expect(nav.state.query).toBe("q=nord"));
    fireEvent.change(screen.getByLabelText("Any status"), { target: { value: "suspended" } });
    await waitFor(() => expect(mocks.request.mock.calls.at(-1)?.[0]).toBe("/api/v1/admin/merchants?q=nord&lifecycle=suspended"));
    fireEvent.click(screen.getByRole("button", { name: /Registers/ }));
    await waitFor(() => expect(nav.state.query).toContain("sort=devices&dir=desc"));
    fireEvent.click(screen.getByRole("button", { name: "Export CSV" }));
    await waitFor(() => expect(downloadFileFromApi).toHaveBeenCalledWith(`/api/v1/admin/merchants/export?${nav.state.query}`, "starpay-merchants.csv"));
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(nav.state.query).toBe(""));
  });

  it("gives support a limited list without contacts, export or invitations", async () => {
    on("GET", "admin/merchants*", list([]));
    as("support", <Merchants />);
    expect(await screen.findByText("No merchants match these filters.")).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Owner" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Export|Invite/ })).toBeNull();
  });

  it("opens the details with the tabs of the role and keeps the tab in the address", async () => {
    nav.state.path = "/admin/merchants/m1";
    on("GET", "admin/merchants/m1", merchant());
    on("GET", "admin/invoices?merchant=m1", list([]));
    as("finance", <MerchantDetail id="m1" />);
    expect(await screen.findByRole("heading", { name: "Café Nord ApS" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "ECR devices" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Suspend" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Invoices" }));
    await waitFor(() => expect(nav.state.query).toBe("tab=invoices"));
    expect(screen.getByRole("tab", { name: "Invoices" })).toHaveAttribute("aria-selected", "true");
    expect(await screen.findByText("No invoices match these filters.")).toBeInTheDocument();
  });

  it("suspends only after a reason and a confirmation, and keeps the dialog when the server refuses", async () => {
    nav.state.path = "/admin/merchants/m1";
    let current = merchant();
    on("GET", "admin/merchants/m1", () => current);
    on("GET", "admin/merchants/m1/readiness", { checks: [] });
    on("POST", "admin/merchants/m1/suspend", () => {
      throw apiError("Somebody else is changing this merchant.", 409);
    });
    as("super_admin", <MerchantDetail id="m1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Suspend" }));
    expect(sent("POST", "admin/merchants/m1/suspend")).toEqual([]);
    await reasonAndConfirm("Suspend merchant", "Unpaid for 90 days");
    expect(await screen.findByText("Somebody else is changing this merchant.")).toBeInTheDocument();
    on("POST", "admin/merchants/m1/suspend", () => {
      current = merchant({ account_status: "suspended", lifecycle: "suspended", status_reason: "Unpaid for 90 days", status_since: "2026-12-16T10:00:00Z" });
      return {};
    });
    expect(screen.getByLabelText(/^Reason/)).toHaveValue("Unpaid for 90 days");
    fireEvent.click(screen.getByRole("button", { name: "Suspend merchant" }));
    expect(await screen.findByText(/This account is suspended/)).toBeInTheDocument();
    expect(sent("POST", "admin/merchants/m1/suspend").at(-1)).toEqual({ reason: "Unpaid for 90 days" });
    expect(screen.getByRole("button", { name: "Reactivate" })).toBeInTheDocument();
  });
});

describe("Devices", () => {
  it("shows why a sync fails and requests a full sync", async () => {
    const device = { id: "r1", merchant_id: "m1", company: "Café Nord ApS", branch: "Nørrebro", name: "Kasse 1", terminal_id: "T-1", serial_number: "S1", model: null, app_version: "2.4.0", last_heartbeat_at: null, last_synced_version: null, pending_queue_count: null, device_token: "d1", paired_at: null, pending: 1, failed: 1, last_sync: null, last_z_report: null, connection: "offline", sync: "failed" };
    on("GET", "admin/devices*", { ...list([device]), offlineAfterMinutes: 15, versions: ["2.4.0"] });
    on("GET", "admin/devices/r1", { ...device, payment_provider: "not_connected" });
    on("GET", "admin/devices/r1/sync-status", { deliveries: [{ id: "q1", topic: "CATALOG", created_at: "2026-12-16T10:00:00Z", attempts: 4, last_error: "delivery_failed", provider_accepted_at: null, acknowledged_at: null }] });
    on("GET", "admin/devices/r1/history", { pairings: [] });
    on("POST", "admin/devices/r1/sync", { queued: true });
    as("support", <DeviceTable />);
    fireEvent.click(await screen.findByRole("button", { name: "Kasse 1" }));
    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByText("The push service refused it")).toBeInTheDocument();
    expect(within(drawer).getByText("Not connected")).toBeInTheDocument();
    expect(within(drawer).queryByRole("button", { name: "Disconnect" })).toBeNull();
    fireEvent.click(within(drawer).getByRole("button", { name: "Full sync" }));
    fireEvent.click(await screen.findByRole("button", { name: "Request sync" }));
    await waitFor(() => expect(sent("POST", "admin/devices/r1/sync")).toHaveLength(1));
  });
});

describe("Finance", () => {
  it("extends a trial with a reason", async () => {
    on("GET", "admin/plans", []);
    on("GET", "admin/subscriptions*", list([{ id: "m1", company: "Café Nord ApS", plan: "pro", status: "trialing", billing_interval: "month", trial_ends_at: "2026-12-20T10:00:00Z", current_period_start: null, current_period_end: null, cancel_at_period_end: false, canceled_at: null, unpaid_ore: 0 }]));
    on("PATCH", "admin/subscriptions/m1", {});
    as("finance", <Subscriptions />);
    fireEvent.click(await screen.findByRole("button", { name: "Extend trial" }));
    fireEvent.change(await screen.findByLabelText(/Extra days/), { target: { value: "10" } });
    await reasonAndConfirm("Extend trial", "Waiting for hardware");
    await waitFor(() => expect(sent("PATCH", "admin/subscriptions/m1")).toEqual([{ action: "extend", days: 10, reason: "Waiting for hardware" }]));
  });

  it("sends plan prices as whole øre and refuses a price it cannot read", async () => {
    on("GET", "admin/plans", [{ code: "starter", name: "Starter", priceOre: 14900, yearlyPriceOre: null, extraRegisterOre: null, trialDays: null, features: ["Loyalty"], limits: { registers: 1, branches: 1, staff: 5, teamMembers: 1 }, archived: false, merchants: 4 }]);
    on("PATCH", "admin/plans/starter", {});
    as("finance", <Plans />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const price = await screen.findByLabelText(/Price per month/);
    expect(price).toHaveValue("149,00");
    fireEvent.change(price, { target: { value: "abc" } });
    await reasonAndConfirm("Save plan", "New prices for 2027");
    expect(await screen.findByText("Enter a valid price in kroner.")).toBeInTheDocument();
    fireEvent.change(price, { target: { value: "179,50" } });
    fireEvent.change(screen.getByLabelText(/Price per year/), { target: { value: "1.790,00" } });
    fireEvent.click(screen.getByRole("button", { name: "Save plan" }));
    await waitFor(() =>
      expect(sent("PATCH", "admin/plans/starter")).toEqual([
        { name: "Starter", priceOre: 17950, yearlyPriceOre: 179000, extraRegisterOre: null, trialDays: null, limits: { registers: 1, branches: 1, staff: 5, teamMembers: 1 }, features: ["Loyalty"], reason: "New prices for 2027" },
      ])
    );
  });

  const invoice = { id: "i1", number: "SP-000007", merchant_id: "m1", company: "Café Nord ApS", description: "StarPay Starter", period_start: "2026-11-01", period_end: "2026-12-01", net_ore: 14900, vat_ore: 3725, gross_ore: 18625, status: "open", reference: null, issued_at: "2026-11-01", due_at: "2026-11-15", paid_at: null, overdue: true };
  it("records a bank transfer with its date and reference, and opens the invoice", async () => {
    on("GET", "admin/invoices*", list([invoice]));
    on("POST", "billing/admin/invoices/i1/mark-paid", {});
    as("finance", <Invoices />);
    const table = await screen.findByRole("table");
    expect(await within(table).findByText("186,25 DKK")).toBeInTheDocument();
    expect(within(table).getByText("Overdue")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open invoice SP-000007" }));
    await waitFor(() => expect(printHtml).toHaveBeenCalledWith("<html>Faktura</html>", "Faktura SP-000007"));
    fireEvent.click(screen.getByRole("button", { name: "Record payment" }));
    fireEvent.change(await screen.findByLabelText(/Date received/), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText(/Bank reference/), { target: { value: "BANK-42" } });
    await reasonAndConfirm("Record payment");
    await waitFor(() => expect(sent("POST", "billing/admin/invoices/i1/mark-paid")).toEqual([{ paidAt: "2026-12-01", reference: "BANK-42" }]));
  });
});

describe("Support", () => {
  const ticket = (over = {}) => ({
    id: "t1", ticket_number: 12, merchant_id: "m1", company: "Café Nord ApS", subject: "Printer stops", category: "device", priority: "normal", status: "assigned", assigned_to: "me", agent: "Agent", escalated_to: null, last_reply_by: "merchant",
    branch: "Nørrebro", register: "Kasse 1", receipt: null, created_at: "2026-12-16T09:00:00Z", updated_at: "2026-12-16T09:00:00Z", attachments: [], grants: [], messages: [{ id: "a", created_at: "2026-12-16T09:00:00Z", body: "It stopped today", internal: false, name: "Mette", staff: false }], ...over,
  });
  const grant = (over = {}) => ({
    id: "g1", ticket_id: "t1", ticket_number: 12, subject: "Printer stops", merchant_id: "m1", company: "Café Nord ApS", agent_id: "me", agent: "Agent", agent_role: "support", reason: "Check the printer setup", requested_at: new Date().toISOString(),
    approved_at: null, first_viewed_at: null, expires_at: new Date(Date.now() + 3_600_000).toISOString(), ended_at: null, status: "pending", ...over,
  });
  const asMerchant = () => {
    nav.state.path = "/dashboard/support";
    mocks.auth = { ...mocks.auth, user: { id: "m1", role: "merchant", email: "mette@cafe.dk" } };
  };

  it("sends a team member to the owner without asking the API for tickets", async () => {
    nav.state.path = "/dashboard/support";
    mocks.auth = { user: { id: "t1", role: "team", teamRole: "manager" }, isLoading: false };
    render(<MerchantSupport />);
    expect(await screen.findByText("Support is handled by the owner")).toBeInTheDocument();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("lets the merchant create a ticket about one of their registers", async () => {
    asMerchant();
    on("GET", "support/tickets*", list([]));
    on("GET", "support/access-requests", []);
    on("GET", "support/options", { branches: [{ id: "b1", name: "Nørrebro" }, { id: "b2", name: "Valby" }], registers: [{ id: "r1", name: "Kasse 1", terminal_id: "T-1", branch_id: "b1" }, { id: "r2", name: "Kasse 2", terminal_id: "T-2", branch_id: "b2" }], transactions: [] });
    on("POST", "support/tickets", { id: "t1" });
    on("GET", "support/tickets/t1", ticket());
    render(<MerchantSupport />);
    expect(await screen.findByText("No tickets yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "New ticket" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Subject/), { target: { value: "Printer stops" } });
    fireEvent.change(within(dialog).getByLabelText(/What happened/), { target: { value: "It stopped today" } });
    fireEvent.change(within(dialog).getByLabelText(/Category/), { target: { value: "device" } });
    await within(dialog).findByRole("option", { name: "Nørrebro" });
    fireEvent.change(within(dialog).getByLabelText(/Branch/), { target: { value: "b1" } });
    expect(within(dialog).queryByRole("option", { name: "Kasse 2 (T-2)" })).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Register/), { target: { value: "r1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create ticket" }));
    await waitFor(() => expect(sent("POST", "support/tickets")).toEqual([{ subject: "Printer stops", category: "device", message: "It stopped today", branchId: "b1", registerId: "r1", transactionId: "" }]));
    expect(await screen.findByRole("heading", { name: /Printer stops/ })).toBeInTheDocument();
    expect(nav.state.query).toBe("ticket=t1");
    expect(screen.queryByText(/Internal note/)).toBeNull();
  });

  it("lets only the merchant approve, after saying what becomes visible", async () => {
    asMerchant();
    on("GET", "support/tickets*", list([]));
    on("GET", "support/access-requests", [grant()]);
    on("POST", "support/access-requests/g1/approve", {});
    render(<MerchantSupport />);
    expect(await screen.findByText("StarPay asks to see your data")).toBeInTheDocument();
    expect(screen.getByText(/They cannot change anything/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(sent("POST", "support/access-requests/g1/approve")).toEqual([]);
    fireEvent.click(await screen.findByRole("button", { name: "Approve access" }));
    await waitFor(() => expect(sent("POST", "support/access-requests/g1/approve")).toHaveLength(1));
  });

  it("gives staff an internal note and an access request, but no approval", async () => {
    nav.state.path = "/admin/support/tickets/t1";
    on("GET", "admin/support/tickets/t1", ticket());
    on("GET", "admin/support/agents", [{ id: "me", name: "Agent", role: "support" }, { id: "other", name: "Bo", role: "admin" }]);
    on("POST", "admin/support/tickets/t1/messages", {});
    on("POST", "admin/support/tickets/t1/assign", {});
    on("POST", "admin/support/tickets/t1/access-request", {});
    as("support", <StaffTicket id="t1" />);
    expect(await screen.findByText("It stopped today")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Reply/), { target: { value: "Ask for the model" } });
    fireEvent.click(screen.getByLabelText(/Internal note/));
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(sent("POST", "admin/support/tickets/t1/messages")).toEqual([{ message: "Ask for the model", internal: true }]));
    await screen.findByRole("option", { name: "Bo · Admin" });
    fireEvent.change(screen.getByLabelText("Agent"), { target: { value: "other" } });
    await waitFor(() => expect(sent("POST", "admin/support/tickets/t1/assign")).toEqual([{ agent: "other" }]));
    fireEvent.click(screen.getByRole("button", { name: "Ask for support access" }));
    await reasonAndConfirm("Send request", "Check the printer setup");
    await waitFor(() => expect(sent("POST", "admin/support/tickets/t1/access-request")).toEqual([{ reason: "Check the printer setup" }]));
  });

  it("refuses a screenshot that is too large before uploading it", async () => {
    on("GET", "admin/support/tickets/t1", ticket());
    on("GET", "admin/support/agents", []);
    as("support", <StaffTicket id="t1" />);
    const input = await screen.findByLabelText("Screenshot file");
    const large = new File(["x"], "big.png", { type: "image/png" });
    Object.defineProperty(large, "size", { value: 11 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [large] } });
    expect(await screen.findByText("The image may be up to 10 MB.")).toBeInTheDocument();
    fireEvent.change(input, { target: { files: [new File(["x"], "page.pdf", { type: "application/pdf" })] } });
    expect(await screen.findByText("Choose a PNG, JPEG or WebP image.")).toBeInTheDocument();
  });

  it("counts the session down and closes the view when the time is up", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    nav.state.path = "/admin/support/sessions/g1";
    on("GET", "admin/support/access-sessions?status=approved", [grant({ status: "approved", expires_at: new Date(Date.now() + 65_500).toISOString() })]);
    on("GET", "admin/support/access-sessions/g1/overview", { data: merchant() });
    as("support", <SupportSession id="g1" />);
    expect(await screen.findByText(/Support view of/)).toHaveTextContent("Café Nord ApS");
    expect(screen.getByText(/Read only/)).toBeInTheDocument();
    const timer = screen.getByRole("timer");
    const before = timer.textContent;
    expect(before).toMatch(/^1:0\d$/);
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(timer.textContent).not.toBe(before);
    await act(() => vi.advanceTimersByTimeAsync(64_000));
    expect(screen.getByText("Support access has ended")).toBeInTheDocument();
    expect(screen.queryByText(/Support view of/)).toBeNull();
  });

  it("closes the view when the owner withdraws the access", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let sessions = [grant({ status: "approved" })];
    on("GET", "admin/support/access-sessions?status=approved", () => sessions);
    on("GET", "admin/support/access-sessions/g1/overview", { data: merchant() });
    as("support", <SupportSession id="g1" />);
    await screen.findByText(/Support view of/);
    sessions = [];
    await act(() => vi.advanceTimersByTimeAsync(11_000));
    expect(await screen.findByText("Support access has ended")).toBeInTheDocument();
  });
});

describe("Announcements", () => {
  it("shows who gets the message before it can be sent, and never sends from the first form", async () => {
    on("GET", "admin/notifications/options", { audiences: ["merchants", "active"], channels: { email: false, webPush: true, androidPush: false }, versions: [] });
    on("GET", "admin/notifications/campaigns*", list([]));
    on("GET", "admin/merchants*", list([merchant()]));
    on("POST", "admin/notifications/preview", { merchants: 1, devices: 2, sample: ["Café Nord ApS"] });
    on("POST", "admin/notifications/campaigns", { id: "c1" });
    on("POST", "admin/notifications/campaigns/c1/send", {});
    as("super_admin", <Announcements />);
    await screen.findByText("No announcements yet.");
    fireEvent.click(screen.getByRole("button", { name: "New announcement" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText(/Email to the owner/)).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(/Title/), { target: { value: "Planned maintenance" } });
    fireEvent.change(within(dialog).getByLabelText(/^Message/), { target: { value: "Sunday 02:00" } });
    expect(within(dialog).getByRole("button", { name: "Preview" })).toBeDisabled();
    fireEvent.click(await within(dialog).findByLabelText("Café Nord ApS"));
    expect(within(dialog).queryByRole("button", { name: /Send to/ })).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Preview" }));
    const send = await within(dialog).findByRole("button", { name: "Send to 1 now" });
    expect(sent("POST", "admin/notifications/campaigns")).toEqual([]);
    fireEvent.click(send);
    await waitFor(() => expect(sent("POST", "admin/notifications/campaigns/c1/send")).toHaveLength(1));
    expect(sent("POST", "admin/notifications/campaigns")).toEqual([{ title: "Planned maintenance", body: "Sunday 02:00", audience: { type: "merchants", ids: ["m1"] }, email: false, device: false }]);
    expect(await screen.findByText("The announcement was sent.")).toBeInTheDocument();
  });
});

describe("Administration and system", () => {
  it("shows the role matrix the server enforces", async () => {
    on("GET", "admin/permissions", { roles: { ...ROLES, admin: ["directory"], compliance: ["directory", "new_permission"] } });
    as("super_admin", <Roles />);
    const row = (await screen.findByRole("rowheader", { name: "Suspend, reactivate and close" })).closest("tr")!;
    expect(within(row).getAllByText("Yes")).toHaveLength(1);
    expect(screen.getByRole("rowheader", { name: "New permission" })).toBeInTheDocument();
  });

  it("never calls an unknown component healthy", async () => {
    on("GET", "admin/system/health", { checkedAt: "2026-12-16T10:00:00Z", components: [{ key: "database", status: "ok", detail: "response_time", at: null, value: "3 ms" }, { key: "backup", status: "unknown", detail: "never_reported", at: null, value: null }] });
    as("super_admin", <SystemHealth />);
    const backup = (await screen.findByRole("heading", { name: "Backup" })).parentElement!;
    expect(backup).toHaveTextContent("Unknown");
    expect(screen.getAllByText("Healthy")).toHaveLength(1);
  });
});

describe("Staff invitation", () => {
  it("creates the login from the secret link and signs in", async () => {
    nav.state.path = "/platform-invite";
    nav.state.query = "token=secret-secret-secret-secret";
    mocks.auth = { ...mocks.auth, user: null };
    mocks.signIn.mockResolvedValue({ twoFactorRequired: false, user: { role: "admin", platformRole: "finance" } });
    on("GET", "admin/invitations/lookup?token=secret-secret-secret-secret", { email: "new@starpay.test", role: "finance", expiresAt: "2026-12-18T10:00:00Z", hasAccount: false });
    on("POST", "admin/invitations/accept", {});
    render(<StaffInvitePage />);
    fireEvent.change(await screen.findByLabelText(/Your name/), { target: { value: "Ida" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "short" } });
    fireEvent.change(screen.getByLabelText("Repeat password"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Create login" }));
    expect(await screen.findByText(/at least 10 characters/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "longenough123" } });
    fireEvent.change(screen.getByLabelText("Repeat password"), { target: { value: "longenough123" } });
    fireEvent.click(screen.getByRole("button", { name: "Create login" }));
    await waitFor(() => expect(sent("POST", "admin/invitations/accept")).toEqual([{ token: "secret-secret-secret-secret", name: "Ida", password: "longenough123" }]));
    await waitFor(() => expect(mocks.signIn).toHaveBeenCalledWith("new@starpay.test", "longenough123"));
    expect(nav.state.path).toBe("/admin/merchants");
  });
});

describe("Language and restrictions", () => {
  it("shows the directory in Danish", async () => {
    mocks.lang = "da";
    on("GET", "admin/merchants*", list([merchant({ lifecycle: "suspended" })]));
    as("super_admin", <Merchants />);
    expect(await screen.findByRole("heading", { name: "Virksomheder" })).toBeInTheDocument();
    expect(await screen.findByRole("cell", { name: "Suspenderet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Invitér virksomhed" })).toBeInTheDocument();
  });

  it("tells a suspended merchant why, on every page", () => {
    mocks.auth = { ...mocks.auth, user: { id: "m1", role: "merchant" }, restriction: { status: "suspended", reason: "Unpaid for 90 days", since: "2026-12-16T10:00:00Z" } };
    render(<RestrictionNotice />);
    expect(screen.getByRole("alert")).toHaveTextContent(/suspended this account.*Unpaid for 90 days.*Refunds, daily closing/);
    expect(screen.getByRole("link", { name: "Contact support" })).toHaveAttribute("href", "/dashboard/support");
  });
});
