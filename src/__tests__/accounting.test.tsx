import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const ok = <T,>(data: T) => Promise.resolve({ statusCode: 200, data, message: "ok", success: true });

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: { accounting: { overview: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), options: vi.fn(), saveMapping: vi.fn(), zReports: vi.fn(), send: vi.fn() } },
  };
});
const permissions = vi.hoisted(() => ({ value: { accounting: true, accountingConnect: true } }));
vi.mock("@/context/AuthContext", () => ({ usePermissions: () => permissions.value }));

import { api, ApiError } from "@/lib/api";
import EconomicPanel from "@/components/accounting/EconomicPanel";
import { permissionsFor } from "@/utils/permissions";
import { da } from "@/i18n/da";
import type { AccountingZReport, EconomicOverview } from "@/types/api";
import type { ToastMessage } from "@/components/ui/ToastBanner";

const m = (api as unknown as { accounting: Record<string, ReturnType<typeof vi.fn>> }).accounting;

const mapping = { journalNumber: 1, vat: { "2500": { accountNumber: 1010, vatCode: "U25" } }, payments: { CASH: 5810 }, roundingAccount: 3990 };
const overview = (over: Partial<EconomicOverview> = {}): EconomicOverview => ({
  configured: true,
  connection: { status: "active", companyName: "Kaffe ApS", agreementNumber: 111, cvrMatches: true, connectedAt: "2026-12-17T08:00:00Z" },
  mapping,
  needed: { vatRates: [2500, 0], paymentMethods: [{ code: "CASH", description: "Cash (DKK)" }] },
  ...over,
});
const report = (over: Partial<AccountingZReport> = {}): AccountingZReport => ({
  id: "z1",
  zNumber: 12,
  registerName: "Kasse 1",
  createdAt: "2026-12-16T20:00:00Z",
  periodFrom: "2026-12-16",
  date: "2026-12-16",
  total: 125,
  lines: [
    { kind: "payment", text: "Cash (DKK)", rateBps: null, accountNumber: 5810, vatCode: null, amount: 125 },
    { kind: "sales", text: "Salg 25% moms", rateBps: 2500, accountNumber: 1010, vatCode: "U25", amount: -125 },
  ],
  problems: [],
  delivery: null,
  ...over,
});
const list = (items: AccountingZReport[]) => ok({ items, pagination: { page: 1, limit: 10, total: items.length, totalPages: 1 } });
const options = {
  journals: [{ journalNumber: 1, name: "Daglig" }, { journalNumber: 3, name: "Kasse" }],
  accounts: [
    { accountNumber: 1010, name: "Salg", type: "profitAndLoss" },
    { accountNumber: 1020, name: "Salg uden moms", type: "profitAndLoss" },
    { accountNumber: 5810, name: "Kassebeholdning", type: "status" },
  ],
  vatCodes: [{ vatCode: "U25", name: "Salg", rateBps: 2500 }, { vatCode: "Abr", name: "Udland", rateBps: 0 }],
};

const toast = vi.fn<(toast: ToastMessage) => void>();
const show = () => render(<EconomicPanel onToast={toast} />);

beforeEach(() => {
  vi.clearAllMocks();
  // This environment ships without Web Storage; the panel reads the language from it.
  vi.stubGlobal("localStorage", { getItem: (key: string) => (key === "starpay-lang" ? "en" : null), setItem: () => undefined });
  window.history.replaceState(null, "", "/dashboard/accounting");
  permissions.value = { accounting: true, accountingConnect: true };
  m.overview.mockReturnValue(ok(overview()));
  m.zReports.mockReturnValue(list([report()]));
  m.options.mockReturnValue(ok(options));
});

describe("e-conomic connection", () => {
  it("says when the server is not set up, and offers no button", async () => {
    m.overview.mockReturnValue(ok(overview({ configured: false, connection: null, mapping: null })));
    show();
    expect(await screen.findByText("e-conomic is not set up on this StarPay server yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(m.zReports).not.toHaveBeenCalled();
  });

  it("lets only the owner or an administrator connect", async () => {
    permissions.value = { accounting: true, accountingConnect: false };
    m.overview.mockReturnValue(ok(overview({ connection: null, mapping: null })));
    show();
    expect(await screen.findByText("Only the owner or an administrator can connect e-conomic.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Connect e-conomic" })).not.toBeInTheDocument();
  });

  it("reports the result of connecting once and cleans the address", async () => {
    window.history.replaceState(null, "", "/dashboard/accounting?economic=connected");
    show();
    await screen.findByText("Kaffe ApS");
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({ type: "success", message: expect.stringContaining("e-conomic is connected") });
    expect(window.location.search).toBe("");
  });

  it("warns about another company's books and blocks sending until accounts are chosen", async () => {
    const c = overview().connection!;
    m.overview.mockReturnValue(ok(overview({ mapping: null, connection: { ...c, cvrMatches: false } })));
    show();
    expect(await screen.findByRole("alert")).toHaveTextContent("different CVR number");
    expect(await screen.findByRole("button", { name: "Send Z-report 12 to e-conomic" })).toBeDisabled();
  });

  it("offers to connect again when e-conomic refuses the connection", async () => {
    m.overview.mockReturnValue(ok(overview({ connection: { ...overview().connection!, status: "revoked" } })));
    show();
    expect(await screen.findByRole("button", { name: "Connect again" })).toBeEnabled();
    expect(await screen.findByRole("button", { name: "Send Z-report 12 to e-conomic" })).toBeDisabled();
  });

  it("asks before disconnecting", async () => {
    m.disconnect.mockReturnValue(ok(overview({ connection: { ...overview().connection!, status: "disconnected" } })));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Disconnect" }));
    expect(m.disconnect).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Disconnect" }));
    expect(await screen.findByRole("button", { name: "Connect e-conomic" })).toBeInTheDocument();
  });
});

describe("sending a Z-report", () => {
  it("shows the booking first and sends only after confirmation", async () => {
    m.send.mockReturnValue(ok({ status: "sent", voucherNumber: 501, journalNumber: 1 }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Send Z-report 12 to e-conomic" }));
    const dialog = screen.getByRole("dialog");
    const rows = within(dialog).getAllByRole("row").map((r) => r.textContent);
    expect(rows[1]).toBe("5810Cash (DKK)—125,00");
    expect(rows[2]).toBe("1010Salg 25% momsU25125,00");
    expect(m.send).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Send as draft" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ type: "success", message: "Z-report 12 was sent to e-conomic as draft voucher 501." }));
    expect(m.send).toHaveBeenCalledWith("z1");
    expect(m.zReports).toHaveBeenCalledTimes(2);
  });

  it("lists what is missing instead of sending", async () => {
    m.zReports.mockReturnValue(list([report({ problems: [{ code: "payment", paymentCode: "MOBILEPAY", name: "MobilePay" }, { code: "vat", rateBps: 0 }] })]));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Send Z-report 12 to e-conomic" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Choose an account for the payment method MobilePay.")).toBeInTheDocument();
    expect(within(dialog).getByText("Choose an account for sales with 0% VAT.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Send as draft" })).toBeDisabled();
  });

  it("warns when the sales cross a month", async () => {
    m.zReports.mockReturnValue(list([report({ periodFrom: "2026-11-30", date: "2026-12-01" })]));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Send Z-report 12 to e-conomic" }));
    expect(screen.getByRole("alert")).toHaveTextContent("different months");
  });

  it("shows e-conomic's reason when it refuses, and refreshes the list", async () => {
    m.send.mockRejectedValue(new ApiError(422, "e-conomic refused: Account '1010' is barred."));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Send Z-report 12 to e-conomic" }));
    fireEvent.click(screen.getByRole("button", { name: "Send as draft" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ type: "error", message: "Z-report 12: e-conomic refused: Account '1010' is barred." }));
    expect(m.zReports).toHaveBeenCalledTimes(2);
  });

  it("offers no Send for sent or empty reports, and 'Send again' after a failure", async () => {
    const delivery = { voucherNumber: null, journalNumber: 1, error: null, sentAt: null, nextAttemptAt: null };
    m.zReports.mockReturnValue(
      list([
        report({ id: "a", zNumber: 1, delivery: { ...delivery, status: "sent", voucherNumber: 77 } }),
        report({ id: "b", zNumber: 2, problems: [{ code: "empty" }], lines: [] }),
        report({ id: "c", zNumber: 3, delivery: { ...delivery, status: "failed", error: "Account '1010' is barred." } }),
      ])
    );
    show();
    expect(await screen.findByText("Voucher 77")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send Z-report 1 to e-conomic" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send Z-report 2 to e-conomic" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send Z-report 3 to e-conomic" })).toHaveTextContent("Send again");
    expect(screen.getByText("Account '1010' is barred.")).toBeInTheDocument();
  });

  it("is read-only for people who may not send", async () => {
    permissions.value = { accounting: false, accountingConnect: false };
    show();
    await screen.findByText("Z-report 12");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("choosing accounts", () => {
  it("fills in the only VAT code, leaves 0% open, and saves numbers", async () => {
    m.overview.mockReturnValue(ok(overview({ mapping: null })));
    m.saveMapping.mockReturnValue(ok(overview()));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Choose accounts" }));
    const choose = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    await screen.findByLabelText("Sales with 25% VAT");
    expect(screen.getByLabelText(/VAT code for 25%/)).toHaveValue("U25");
    expect(screen.getByLabelText(/VAT code for 0%/)).toHaveValue("");
    choose(/^Journal/, "3");
    choose("Sales with 25% VAT", "1010");
    choose("Sales with 0% VAT", "1020");
    choose("Payment: Cash (DKK)", "5810");
    fireEvent.click(screen.getByRole("button", { name: "Save accounts" }));
    await waitFor(() =>
      expect(m.saveMapping).toHaveBeenCalledWith({
        journalNumber: 3,
        vat: { "2500": { accountNumber: 1010, vatCode: "U25" }, "0": { accountNumber: 1020, vatCode: null } },
        payments: { CASH: 5810 },
        roundingAccount: null,
      })
    );
  });
});

describe("permissions and translations", () => {
  it("matches the API's roles", () => {
    const role = (teamRole: string) => permissionsFor({ role: "team", teamRole } as Parameters<typeof permissionsFor>[0]);
    expect(role("administrator")).toMatchObject({ accounting: true, accountingConnect: true });
    expect(role("accountant")).toMatchObject({ accounting: true, accountingConnect: false, catalog: false, sales: false });
    expect(role("manager")).toMatchObject({ accounting: false, accountingConnect: false, catalog: true });
    expect(role("supervisor")).toMatchObject({ accounting: false, accountingConnect: false, sales: true });
  });

  it("has Danish for every text in the e-conomic components", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const dir = "src/components/accounting";
    const missing = readdirSync(dir).flatMap((f) => [...readFileSync(`${dir}/${f}`, "utf8").matchAll(/\bt\(\s*"((?:[^"\\]|\\.)+)"/g)].map((x) => x[1])).filter((k) => !(k in da));
    expect(missing).toEqual([]);
  });
});
