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
      compliance: { auditLogs: vi.fn(), auditLogFacets: vi.fn(), downloadAuditLogsCsv: vi.fn() },
      staff: {
        list: vi.fn(), listRoles: vi.fn(), listSessions: vi.fn(), create: vi.fn(), update: vi.fn(),
        createRole: vi.fn(), updateRole: vi.fn(), loginSession: vi.fn(), logoutSession: vi.fn(),
      },
      branches: { list: vi.fn() },
      registers: { syncStatus: vi.fn() },
      taxes: { list: vi.fn(), create: vi.fn(), update: vi.fn() },
      revenueAccounts: { list: vi.fn(), create: vi.fn(), update: vi.fn() },
      accounting: { overview: vi.fn() },
      dinero: { overview: vi.fn() },
    },
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/dashboard" }));

import { api, ApiError } from "@/lib/api";
import ActivityLogPage from "@/app/dashboard/compliance/activity/page";
import StaffPage from "@/app/dashboard/staff/page";
import AccountingPage from "@/app/dashboard/accounting/page";
import { auditDiff } from "@/utils/auditDiff";
import { danishDayEndIso, timeAgo } from "@/utils/staffAccess";
import type { ConfigAuditLog } from "@/types/api";

const m = api as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>;
const en = (s: string, v?: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v?.[k] ?? ""));

const logRow = (over: Partial<ConfigAuditLog> = {}): ConfigAuditLog => ({
  id: 1,
  merchantId: "u",
  actorUserId: "abcDEF123notAUuid",
  actorName: "Mette Leder",
  entityType: "tax",
  entityId: "t1",
  action: "update",
  oldValues: '{"isDefault":false,"isActive":true}',
  newValues: '{"isDefault":true,"isActive":true}',
  changeDatetime: "2026-12-08T09:30:00Z",
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.compliance.auditLogs.mockReturnValue(ok([logRow()]));
  m.compliance.auditLogFacets.mockReturnValue(ok({ entityTypes: ["product", "tax"], actors: [{ id: "abcDEF123notAUuid", name: "Mette Leder" }] }));
  m.compliance.downloadAuditLogsCsv.mockResolvedValue(undefined);
  m.staff.list.mockReturnValue(ok([]));
  m.staff.listRoles.mockReturnValue(ok([{ id: "r1", merchantId: "u", name: "kasserer", permissionsBlob: '{"sale":true}', createdAt: "", updatedAt: "" }]));
  m.staff.listSessions.mockReturnValue(ok([]));
  m.branches.list.mockReturnValue(ok([]));
  m.registers.syncStatus.mockReturnValue(ok([]));
});

// ---------------------------------------------------------------------------
describe("Activity log helpers", () => {
  it("lists only changed fields for an update, every field for a create", () => {
    expect(auditDiff('{"a":1,"b":"x"}', '{"a":2,"b":"x"}')).toEqual([{ field: "a", before: "1", after: "2", changed: true }]);
    expect(auditDiff(null, '{"name":"Moms","rate":25}').map((r) => [r.field, r.before, r.after])).toEqual([
      ["name", "", "Moms"],
      ["rate", "", "25"],
    ]);
    expect(auditDiff('{"x":null}', '{"x":{"y":1}}')[0]).toMatchObject({ before: "—", after: '{"y":1}' });
    expect(auditDiff("not json", null)).toEqual([{ field: "value", before: "not json", after: "", changed: true }]);
    expect(auditDiff(null, null)).toEqual([]);
  });

  it("puts the name first, links to other records last, and hides internal fields", () => {
    const created = JSON.stringify({
      id: "8f0c1a2b-1111-4222-8333-944455556666",
      merchantId: "abc",
      categoryId: "7d9e2b22-3a8a-48b1-9fb1-6f93667cf909",
      salePrice: 25,
      name: "Cola",
      createdAt: "2026-12-08T10:00:00Z",
    });
    expect(auditDiff(null, created).map((r) => r.field)).toEqual(["name", "salePrice", "categoryId"]);
  });

  it("ends an access day at Danish midnight, in winter and summer", () => {
    expect(danishDayEndIso("2030-01-15")).toBe("2030-01-15T23:00:00.000Z");
    expect(danishDayEndIso("2030-06-30")).toBe("2030-06-30T22:00:00.000Z");
    // Clocks go forward on 31 March 2030: the day before ends in winter time, that day in summer time.
    expect(danishDayEndIso("2030-03-30")).toBe("2030-03-30T23:00:00.000Z");
    expect(danishDayEndIso("2030-03-31")).toBe("2030-03-31T22:00:00.000Z");
    // Clocks go back on 27 October 2030: that day ends in winter time.
    expect(danishDayEndIso("2030-10-27")).toBe("2030-10-27T23:00:00.000Z");
    expect(danishDayEndIso("")).toBeNull();
  });

  it("describes the last login in plain words", () => {
    const now = Date.parse("2026-12-08T12:00:00Z");
    expect(timeAgo(null, en, now)).toBe("Never");
    expect(timeAgo("2026-12-08T11:59:40Z", en, now)).toBe("Just now");
    expect(timeAgo("2026-12-08T11:15:00Z", en, now)).toBe("45 min ago");
    expect(timeAgo("2026-12-08T07:00:00Z", en, now)).toBe("5 h ago");
    expect(timeAgo("2026-12-07T10:00:00Z", en, now)).toBe("Yesterday");
    expect(timeAgo("2026-12-01T12:00:00Z", en, now)).toBe("7 days ago");
  });
});

describe("Activity log page (item 28)", () => {
  it("shows who, the area in words, and before → after", async () => {
    render(<ActivityLogPage />);
    const row = (await screen.findByText("Mette Leder", { selector: "span" })).closest("tr")!;
    expect(within(row).getByText("VAT rates")).toBeInTheDocument();
    expect(within(row).getByText("Changed")).toBeInTheDocument();
    expect(within(row).getByText("isDefault")).toBeInTheDocument();
    expect(within(row).getByText("false")).toHaveClass("line-through");
    expect(within(row).getByText("true")).toBeInTheDocument();
    expect(within(row).queryByText("isActive")).not.toBeInTheDocument(); // unchanged fields are hidden
    expect(m.compliance.auditLogs).toHaveBeenCalledWith({ page: 1, limit: 50 });
  });

  it("filters by area, person and Danish dates, waits for typing to stop, and exports CSV with the filters", async () => {
    render(<ActivityLogPage />);
    await screen.findByRole("option", { name: "Products" });
    fireEvent.change(screen.getByLabelText("Area"), { target: { value: "product" } });
    await waitFor(() => expect(m.compliance.auditLogs).toHaveBeenLastCalledWith({ entityType: "product", page: 1, limit: 50 }));
    fireEvent.change(screen.getByLabelText("Changed by"), { target: { value: "abcDEF123notAUuid" } });
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-08" } });
    const calls = m.compliance.auditLogs.mock.calls.length;
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "m" } });
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "mo" } });
    fireEvent.change(screen.getByLabelText("Search"), { target: { value: "moms" } });
    const expected = { entityType: "product", actorUserId: "abcDEF123notAUuid", from: "2026-12-01", to: "2026-12-08", search: "moms" };
    await waitFor(() => expect(m.compliance.auditLogs).toHaveBeenLastCalledWith({ ...expected, page: 1, limit: 50 }));
    // One request for the finished word, not one per key press.
    expect(m.compliance.auditLogs.mock.calls.slice(calls).filter((c) => c[0].search).length).toBe(1);

    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    await waitFor(() => expect(m.compliance.downloadAuditLogsCsv).toHaveBeenCalledWith(expected));
  });

  it("refuses an end date before the start date without calling the server", async () => {
    render(<ActivityLogPage />);
    await screen.findByRole("cell", { name: /VAT rates/ });
    const before = m.compliance.auditLogs.mock.calls.length;
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-08" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-01" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("The start date must be on or before the end date.");
    expect(m.compliance.auditLogs.mock.calls.length).toBe(before + 1); // only the "From" change
    expect(screen.getByRole("button", { name: "Download CSV" })).toBeDisabled();
  });

  it("labels changes without a person and pages through results", async () => {
    m.compliance.auditLogs.mockReturnValue(ok(Array.from({ length: 50 }, (_, i) => logRow({ id: i + 1, actorUserId: null, actorName: null }))));
    render(<ActivityLogPage />);
    expect((await screen.findAllByText("System or till")).length).toBe(50);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(m.compliance.auditLogs).toHaveBeenLastCalledWith({ page: 2, limit: 50 }));
  });
});

// ---------------------------------------------------------------------------
describe("Staff access limits and new rights (items 18-19)", () => {
  it("saves expiry, allowed days and hours with a new staff account", async () => {
    m.staff.create.mockReturnValue(ok({ id: "s9" }));
    render(<StaffPage />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Add Staff Account" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Username *"), { target: { value: "ida" } });
    fireEvent.change(within(dialog).getByLabelText(/PIN/), { target: { value: "4711" } });
    fireEvent.change(within(dialog).getByLabelText("Account works until"), { target: { value: "2027-03-31" } });
    const days = within(dialog).getByRole("group", { name: "Allowed days" });
    fireEvent.click(within(days).getByRole("button", { name: "Sat" }));
    fireEvent.click(within(days).getByRole("button", { name: "Sun" }));
    expect(within(days).getByRole("button", { name: "Sat" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.change(within(dialog).getByLabelText("Log in from"), { target: { value: "08:00" } });
    fireEvent.change(within(dialog).getByLabelText("Log in until"), { target: { value: "17:00" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Staff" }));
    await waitFor(() =>
      expect(m.staff.create).toHaveBeenCalledWith(
        expect.objectContaining({ username: "ida", password: "4711", expiresAt: "2027-03-31", loginDays: 0b0011111, loginFrom: "08:00", loginTo: "17:00" })
      )
    );
  });

  it("needs both times or neither", async () => {
    render(<StaffPage />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Add Staff Account" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Username *"), { target: { value: "ida" } });
    fireEvent.change(within(dialog).getByLabelText(/PIN/), { target: { value: "4711" } });
    fireEvent.change(within(dialog).getByLabelText("Log in from"), { target: { value: "08:00" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Staff" }));
    expect(await screen.findByText("Give both a from and a to time, or neither.")).toBeInTheDocument();
    expect(m.staff.create).not.toHaveBeenCalled();
  });

  it("shows the limits and an expired badge in the list", async () => {
    m.staff.list.mockReturnValue(ok([
      { id: "s1", merchantId: "u", username: "anna", roleId: "r1", active: true, lockedUntil: null, expiresAt: "2020-01-01T23:00:00Z", loginDays: null, loginFrom: null, loginTo: null, createdAt: "", updatedAt: "" },
      { id: "s2", merchantId: "u", username: "bo", roleId: "r1", active: true, lockedUntil: null, expiresAt: null, loginDays: 31, loginFrom: "08:00", loginTo: "17:00", createdAt: "", updatedAt: "" },
    ]));
    render(<StaffPage />);
    const anna = (await screen.findByText("anna")).closest("tr")!;
    expect(within(anna).getByText("Expired")).toBeInTheDocument();
    const bo = screen.getByText("bo").closest("tr")!;
    expect(within(bo).getByText(/08:00/)).toBeInTheDocument();
  });

  it("full control ticks every right and locks the other boxes", async () => {
    m.staff.createRole.mockReturnValue(ok({ id: "r2" }));
    render(<StaffPage />);
    fireEvent.click(await screen.findByRole("button", { name: "+ New Role" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Role Name *"), { target: { value: "chef" } });
    const cash = within(dialog).getByRole("checkbox", { name: /cash in/i });
    expect(cash).not.toBeDisabled();
    fireEvent.click(within(dialog).getByRole("checkbox", { name: /full control/i }));
    expect(cash).toBeDisabled();
    expect(cash).toBeChecked();
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Role" }));
    await waitFor(() => expect(m.staff.createRole).toHaveBeenCalled());
    const blob = JSON.parse(m.staff.createRole.mock.calls[0][0].permissionsBlob);
    expect(blob.fullControl).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe("Test cashier login (item 19a)", () => {
  const fill = async (user: string, pin: string, registerId = "") => {
    render(<StaffPage />);
    fireEvent.change(await screen.findByLabelText("Username"), { target: { value: user } });
    fireEvent.change(screen.getByLabelText("PIN / Password"), { target: { value: pin } });
    if (registerId) fireEvent.change(screen.getByLabelText("Register (optional)"), { target: { value: registerId } });
    fireEvent.click(screen.getByRole("button", { name: "Test login" }));
  };

  it("shows the role's rights, the register's last contact and what will go wrong at the till", async () => {
    m.registers.syncStatus.mockReturnValue(ok({ registers: [{ id: "reg1", name: "Kasse 1", terminalId: "T1", lastHeartbeatAt: "2026-12-08T08:00:00Z" }] }));
    m.staff.loginSession.mockReturnValue(ok({
      session: { id: "sess1", merchantId: "u", staffUserId: "s1", loginTime: "2026-12-08T10:00:00Z" },
      staff: { id: "s1", username: "ida" },
      role: { id: "r1", name: "kasserer", rights: ["sale", "shiftClose"] },
      register: { id: "reg1", name: "Kasse 1", terminalId: "T1", branchId: null, lastHeartbeatAt: "2026-12-08T08:00:00Z" },
      warnings: ["REGISTER_OFFLINE"],
    }));
    m.staff.logoutSession.mockReturnValue(ok({}));
    await fill("ida", "4711", "reg1");
    await waitFor(() => expect(m.staff.loginSession).toHaveBeenCalledWith({ username: "ida", password: "4711", deviceId: "reg1" }));
    const box = await screen.findByRole("status");
    expect(within(box).getByText("ida is logged in")).toBeInTheDocument();
    expect(within(box).getByText("Record sales, Close shifts")).toBeInTheDocument();
    expect(within(box).getByText("Kasse 1 (T1)")).toBeInTheDocument();
    expect(within(box).getByText(/not been in contact for more than 10 minutes/)).toBeInTheDocument();
    fireEvent.click(within(box).getByRole("button", { name: "End test login" }));
    await waitFor(() => expect(m.staff.logoutSession).toHaveBeenCalledWith("sess1"));
    expect(await screen.findByRole("button", { name: "Test login" })).toBeInTheDocument();
  });

  it.each([
    [new ApiError(401, "x", [{ code: "STAFF_BAD_CREDENTIALS" }]), "Wrong username or PIN", /locked for 15 minutes/],
    [new ApiError(403, "x", [{ code: "STAFF_INACTIVE" }]), "The account is switched off", /ida is set to inactive/],
    [new ApiError(403, "x", [{ code: "STAFF_EXPIRED", expiresAt: "2026-12-01T23:00:00Z" }]), "The account has expired", /until 01\.12\.2026/],
    [new ApiError(403, "x", [{ code: "STAFF_OUTSIDE_HOURS", loginDays: 31, loginFrom: "08:00", loginTo: "17:00" }]), "Outside the allowed login times", /Mon–Fri 08:00–17:00/],
    [new ApiError(429, "x", [{ code: "STAFF_LOCKED", lockedUntil: "2026-12-08T10:15:00Z" }]), "Locked after 5 wrong PINs", /opens again at/],
    [new ApiError(500, "Database down"), "The test login failed", /Database down/],
  ])("explains a refusal in plain words (%#)", async (err, title, detail) => {
    m.staff.loginSession.mockRejectedValue(err);
    await fill("ida", "4711");
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(title)).toBeInTheDocument();
    expect(alert).toHaveTextContent(detail);
  });
});

// ---------------------------------------------------------------------------
describe("Taxes & Accounts are create-only (item 20)", () => {
  beforeEach(() => {
    m.taxes.list.mockReturnValue(ok([
      { id: "t1", name: "Moms 25", code: "S", rate: 25, isDefault: true, isActive: true },
      { id: "t2", name: "Momsfri", code: "Z", rate: 0, isDefault: false, isActive: true },
    ]));
    m.revenueAccounts.list.mockReturnValue(ok([{ id: "a1", code: "1010", name: "Salg", isDefault: true, isActive: true }]));
    m.taxes.update.mockReturnValue(ok({}));
    m.accounting.overview.mockReturnValue(ok({ configured: false, connection: null, mapping: null, needed: { vatRates: [], paymentMethods: [] } }));
    m.dinero.overview.mockReturnValue(ok({ configured: false, connection: null, otherProvider: null, mapping: null, needed: { vatRates: [], paymentMethods: [] }, organizations: null }));
  });

  it("has no edit or delete, only set default and active", async () => {
    render(<AccountingPage />);
    await screen.findByText("Momsfri");
    expect(screen.queryByRole("button", { name: /^edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Moms 25 is active" })).toBeDisabled(); // the default cannot be switched off
  });

  it("sets a new default and deactivates a rate", async () => {
    render(<AccountingPage />);
    await screen.findByText("Momsfri");
    fireEvent.click(screen.getByRole("button", { name: "Set as default" }));
    await waitFor(() => expect(m.taxes.update).toHaveBeenCalledWith("t2", { isDefault: true }));
    fireEvent.click(await screen.findByRole("switch", { name: "Momsfri is active" }));
    await waitFor(() => expect(m.taxes.update).toHaveBeenCalledWith("t2", { isActive: false }));
  });

  it("reads 12,5 as a VAT rate of 12.5% and refuses a rate above 100", async () => {
    m.taxes.create.mockReturnValue(ok({}));
    render(<AccountingPage />);
    await screen.findByText("Momsfri");
    fireEvent.click(screen.getByRole("button", { name: "+ New Tax" }));
    const rate = await screen.findByLabelText("Rate (%) *");
    const form = rate.closest("form")!;
    fireEvent.change(form.querySelector("input")!, { target: { value: "Særmoms" } });
    fireEvent.change(rate, { target: { value: "125" } });
    fireEvent.submit(form);
    expect(await screen.findByText(/Enter the VAT rate as a number from 0 to 100/)).toBeInTheDocument();
    expect(m.taxes.create).not.toHaveBeenCalled();
    fireEvent.change(rate, { target: { value: "12,5" } });
    fireEvent.submit(form);
    await waitFor(() => expect(m.taxes.create).toHaveBeenCalledWith(expect.objectContaining({ rate: 12.5 })));
  });
});
