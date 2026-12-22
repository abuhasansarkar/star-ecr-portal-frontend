import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const ok = <T,>(data: T) => Promise.resolve({ statusCode: 200, data, message: "ok", success: true });

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  const fns = () => ({ overview: vi.fn(), connect: vi.fn(), disconnect: vi.fn(), options: vi.fn(), saveMapping: vi.fn(), zReports: vi.fn(), send: vi.fn() });
  return { ...actual, api: { accounting: fns(), dinero: { ...fns(), chooseOrganization: vi.fn(), confirmSent: vi.fn() } } };
});
const permissions = vi.hoisted(() => ({ value: { accounting: true, accountingConnect: true } }));
vi.mock("@/context/AuthContext", () => ({ usePermissions: () => permissions.value }));

import { api } from "@/lib/api";
import DineroPanel from "@/components/accounting/DineroPanel";
import EconomicPanel from "@/components/accounting/EconomicPanel";
import { notificationText } from "@/components/dashboard/NotificationBell";
import { da } from "@/i18n/da";
import type { AccountingZReport, AppNotification, DineroOverview, EconomicOverview } from "@/types/api";
import type { ToastMessage } from "@/components/ui/ToastBanner";

const mocks = api as unknown as { accounting: Record<string, ReturnType<typeof vi.fn>>; dinero: Record<string, ReturnType<typeof vi.fn>> };
const m = mocks.dinero;

const mapping = { vat: { "2500": { accountNumber: 1000, vatCode: "U25" } }, payments: { CASH: 55000 }, roundingAccount: 3990 };
const overview = (over: Partial<DineroOverview> = {}): DineroOverview => ({
  configured: true,
  connection: { status: "active", companyName: "Kaffe ApS", organizationId: 1001, cvrMatches: true, connectedAt: "2026-12-17T08:00:00Z" },
  otherProvider: null,
  mapping,
  needed: { vatRates: [2500, 0], paymentMethods: [{ code: "CASH", description: "Cash (DKK)" }] },
  organizations: null,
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
    { kind: "payment", text: "Cash (DKK)", rateBps: null, accountNumber: 55000, vatCode: null, amount: 125 },
    { kind: "sales", text: "Salg 25% moms", rateBps: 2500, accountNumber: 1000, vatCode: "U25", amount: -125 },
  ],
  problems: [],
  delivery: null,
  ...over,
});
const unknownDelivery = { status: "unknown" as const, voucherNumber: null, journalNumber: null, reference: "SP-0123456789abcdef", error: "Dinero did not answer.", sentAt: null, nextAttemptAt: null };
const list = (items: AccountingZReport[]) => ok({ items, pagination: { page: 1, limit: 10, total: items.length, totalPages: 1 } });
const options = {
  accounts: [
    { accountNumber: 1000, name: "Salg af varer", type: "entry" },
    { accountNumber: 1010, name: "Salg uden moms", type: "entry" },
    { accountNumber: 55000, name: "Kasse", type: "deposit" },
  ],
  vatCodes: [{ vatCode: "U25", name: "Salgsmoms", rateBps: 2500 }, { vatCode: "UEUV", name: "EU-salg", rateBps: 0 }],
};

const toast = vi.fn<(toast: ToastMessage) => void>();
const show = () => render(<DineroPanel onToast={toast} />);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("localStorage", { getItem: (key: string) => (key === "starpay-lang" ? "en" : null), setItem: () => undefined });
  window.history.replaceState(null, "", "/dashboard/accounting");
  permissions.value = { accounting: true, accountingConnect: true };
  m.overview.mockReturnValue(ok(overview()));
  m.zReports.mockReturnValue(list([report()]));
  m.options.mockReturnValue(ok(options));
});

describe("Dinero connection", () => {
  it("says when the server is not set up, and offers no button", async () => {
    m.overview.mockReturnValue(ok(overview({ configured: false, connection: null, mapping: null })));
    show();
    expect(await screen.findByText("Dinero is not set up on this StarPay server yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("lets only the owner or an administrator connect", async () => {
    permissions.value = { accounting: true, accountingConnect: false };
    m.overview.mockReturnValue(ok(overview({ connection: null, mapping: null })));
    show();
    expect(await screen.findByText("Only the owner or an administrator can connect Dinero.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Connect Dinero" })).not.toBeInTheDocument();
  });

  it("lets the person pick one of several companies, but not one without Pro", async () => {
    m.overview.mockReturnValue(
      ok(
        overview({
          connection: null,
          mapping: null,
          organizations: [
            { id: 1001, name: "Kaffe ApS", cvr: "12345678", hasPro: true },
            { id: 2001, name: "Hobby ApS", cvr: null, hasPro: false },
          ],
        })
      )
    );
    m.chooseOrganization.mockReturnValue(ok(overview()));
    show();
    expect(await screen.findByRole("button", { name: "Choose Hobby ApS" })).toBeDisabled();
    expect(screen.getByText("No Dinero Pro")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Choose Kaffe ApS" }));
    await waitFor(() => expect(m.chooseOrganization).toHaveBeenCalledWith(1001));
    expect(toast).toHaveBeenCalledWith({ type: "success", message: "Dinero is connected. Now choose which accounts to book on." });
    expect(await screen.findByText("Company ID 1001")).toBeInTheDocument();
  });

  it("reports why connecting failed once, and cleans the address", async () => {
    window.history.replaceState(null, "", "/dashboard/accounting?dinero=nopro");
    show();
    await screen.findByText("Kaffe ApS");
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith({ type: "error", message: "Dinero was not connected: the company needs Dinero Pro or Total." });
    expect(window.location.search).toBe("");
  });

  it("stays out of the way while e-conomic is connected, and e-conomic does the same for Dinero", async () => {
    m.overview.mockReturnValue(ok(overview({ connection: null, mapping: null, otherProvider: "economic" })));
    const { container } = show();
    await waitFor(() => expect(m.overview).toHaveBeenCalled());
    await waitFor(() => expect(container).toBeEmptyDOMElement());

    const economic: EconomicOverview = { configured: true, connection: null, otherProvider: "dinero", mapping: null, needed: { vatRates: [], paymentMethods: [] } };
    mocks.accounting.overview.mockReturnValue(ok(economic));
    const other = render(<EconomicPanel onToast={toast} />);
    await waitFor(() => expect(mocks.accounting.overview).toHaveBeenCalled());
    await waitFor(() => expect(other.container).toBeEmptyDOMElement());
  });

  it("offers to connect again when Dinero refuses the access", async () => {
    m.overview.mockReturnValue(ok(overview({ connection: { ...overview().connection!, status: "revoked" } })));
    show();
    expect(await screen.findByRole("button", { name: "Connect again" })).toBeEnabled();
    expect(await screen.findByRole("button", { name: "Send Z-report 12 to Dinero" })).toBeDisabled();
  });
});

describe("sending a Z-report to Dinero", () => {
  it("shows the booking first and sends only after confirmation", async () => {
    m.send.mockReturnValue(ok({ status: "sent", voucherNumber: 701, journalNumber: null }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Send Z-report 12 to Dinero" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Sales are shown including VAT. Dinero works out the VAT from the VAT code.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Send as draft" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ type: "success", message: "Z-report 12 was sent to Dinero as draft voucher 701." }));
    expect(m.send).toHaveBeenCalledWith("z1", false);
    expect(mocks.accounting.send).not.toHaveBeenCalled();
  });

  it("asks for a look in Dinero before sending an uncertain report again", async () => {
    m.zReports.mockReturnValue(list([report({ delivery: unknownDelivery })]));
    m.send.mockReturnValue(ok({ status: "sent", voucherNumber: 702, journalNumber: null }));
    show();
    expect(await screen.findByText("Check in Dinero")).toBeInTheDocument();
    expect(screen.getByText("Look in Dinero for a voucher with the reference SP-0123456789abcdef.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Send Z-report 12 to Dinero" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("alert")).toHaveTextContent("SP-0123456789abcdef");
    const sendButton = within(dialog).getByRole("button", { name: "Send as draft" });
    expect(sendButton).toBeDisabled();
    fireEvent.click(within(dialog).getByLabelText("I have looked in Dinero, and the Z-report is not there."));
    expect(sendButton).toBeEnabled();
    fireEvent.click(sendButton);
    await waitFor(() => expect(m.send).toHaveBeenCalledWith("z1", true));
  });

  it("marks an uncertain report as sent when the person found it in Dinero", async () => {
    m.zReports.mockReturnValue(list([report({ delivery: unknownDelivery })]));
    m.confirmSent.mockReturnValue(ok({ status: "sent" }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Z-report 12 is in Dinero" }));
    expect(m.confirmSent).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("SP-0123456789abcdef");
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark as sent" }));
    await waitFor(() => expect(m.confirmSent).toHaveBeenCalledWith("z1"));
    expect(toast).toHaveBeenCalledWith({ type: "success", message: "Z-report 12 is marked as sent." });
  });

  it("is read-only for people who may not send", async () => {
    permissions.value = { accounting: false, accountingConnect: false };
    m.zReports.mockReturnValue(list([report({ delivery: unknownDelivery })]));
    show();
    await screen.findByText("Z-report 12");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("choosing Dinero accounts", () => {
  it("has no journal, offers only entry accounts for sales, and saves numbers", async () => {
    m.overview.mockReturnValue(ok(overview({ mapping: null })));
    m.saveMapping.mockReturnValue(ok(overview()));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Choose accounts" }));
    const sales = await screen.findByLabelText("Sales with 25% VAT");
    expect(screen.queryByLabelText(/^Journal/)).not.toBeInTheDocument();
    expect(within(sales).queryByRole("option", { name: "55000 Kasse" })).not.toBeInTheDocument();
    expect(within(screen.getByLabelText("Payment: Cash (DKK)")).getByRole("option", { name: "55000 Kasse" })).toBeInTheDocument();
    expect(screen.getByLabelText(/VAT code for 25%/)).toHaveValue("U25");
    fireEvent.change(sales, { target: { value: "1000" } });
    fireEvent.change(screen.getByLabelText("Sales with 0% VAT"), { target: { value: "1010" } });
    fireEvent.change(screen.getByLabelText("Payment: Cash (DKK)"), { target: { value: "55000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save accounts" }));
    await waitFor(() =>
      expect(m.saveMapping).toHaveBeenCalledWith({
        vat: { "2500": { accountNumber: 1000, vatCode: "U25" }, "0": { accountNumber: 1010, vatCode: null } },
        payments: { CASH: 55000 },
        roundingAccount: null,
      })
    );
  });
});

describe("alerts and translations", () => {
  const note = (type: string, data: Record<string, unknown>) => ({ type, data, title: "x" }) as unknown as AppNotification;
  const t = (key: string, vars?: Record<string, unknown>) => key.replace(/\{(\w+)\}/g, (_, k) => String(vars?.[k] ?? ""));

  it("names the right system in alerts", () => {
    expect(notificationText(note("accounting_failed", { zNumber: 4, provider: "dinero", unknown: true }), t)).toBe("Check in Dinero whether Z-report 4 arrived");
    expect(notificationText(note("accounting_failed", { zNumber: 4, provider: "dinero" }), t)).toBe("Z-report 4 was not sent to Dinero");
    expect(notificationText(note("accounting_failed", { zNumber: 4 }), t)).toBe("Z-report 4 was not sent to e-conomic");
    expect(notificationText(note("accounting_disconnected", { provider: "dinero" }), t)).toBe("The connection to Dinero has stopped working");
    expect(notificationText(note("accounting_disconnected", {}), t)).toBe("The connection to e-conomic has stopped working");
  });

  it("has Danish for the alerts and the activity log", async () => {
    const { AREA_LABELS, ACTION_LABELS } = await import("@/utils/auditDiff");
    const keys = [
      "Check in Dinero whether Z-report {number} arrived",
      "Z-report {number} was not sent to Dinero",
      "The connection to Dinero has stopped working",
      "Mark as sent",
      AREA_LABELS.accounting_connection,
      AREA_LABELS.accounting_mapping,
      AREA_LABELS.accounting_delivery,
      ACTION_LABELS.confirm,
    ];
    expect(keys.filter((k) => !(k in da))).toEqual([]);
  });
});
