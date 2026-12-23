import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const ok = <T,>(data: T) => Promise.resolve({ statusCode: 200, data, message: "ok", success: true });

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  const fns = () => ({
    overview: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    options: vi.fn(),
    saveMapping: vi.fn(),
    zReports: vi.fn(),
    send: vi.fn(),
    saveSettings: vi.fn(),
    resolvePeriod: vi.fn(),
    inventoryDays: vi.fn(),
    sendInventoryDay: vi.fn(),
    resolveDayPeriod: vi.fn(),
    reverse: vi.fn(),
    deleteDraft: vi.fn(),
    downloadZReportBilag: vi.fn(),
    downloadDayBilag: vi.fn(),
    downloadDeliveryBilag: vi.fn(),
  });
  return { ...actual, api: { accounting: fns(), dinero: { ...fns(), chooseOrganization: vi.fn(), confirmSent: vi.fn(), confirmDelivery: vi.fn() } } };
});
const permissions = vi.hoisted(() => ({ value: { accounting: true, accountingConnect: true } }));
vi.mock("@/context/AuthContext", () => ({ usePermissions: () => permissions.value }));

import { api, ApiError } from "@/lib/api";
import DineroPanel from "@/components/accounting/DineroPanel";
import EconomicPanel from "@/components/accounting/EconomicPanel";
import { notificationText } from "@/components/dashboard/NotificationBell";
import { da } from "@/i18n/da";
import type { AccountingDelivery, AccountingInventoryDay, AccountingZReport, AppNotification, BookkeepingSettings, DineroOverview, EconomicOverview } from "@/types/api";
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
    expect(notificationText(note("accounting_failed", { zNumber: 4, provider: "dinero", blocked: true }), t)).toBe("Z-report 4 was not booked: the period is closed in Dinero");
    expect(notificationText(note("accounting_failed", { zNumber: 4, provider: "dinero", needsAccounts: true }), t)).toBe("Choose Dinero accounts for Z-report 4");
    expect(notificationText(note("accounting_failed", { day: "2026-12-16", provider: "dinero" }), t)).toBe("Stock adjustments of 2026-12-16 were not sent to Dinero");
    expect(notificationText(note("accounting_failed", { day: "2026-12-16", provider: "dinero", unknown: true }), t)).toBe("Check in Dinero whether the stock adjustments of 2026-12-16 arrived");
  });

  it("has Danish for the alerts and the activity log", async () => {
    const { AREA_LABELS, ACTION_LABELS } = await import("@/utils/auditDiff");
    const keys = [
      "Check in Dinero whether Z-report {number} arrived",
      "Z-report {number} was not sent to Dinero",
      "The connection to Dinero has stopped working",
      "Mark as sent",
      "Draft in Dinero",
      "I have looked in Dinero, and the reversal is not there.",
      "Dinero refused {date}: its accounting year is closed. Choose a day to book it on.",
      "Z-report {number} was not booked: the period is closed in Dinero",
      "Check in Dinero whether the stock adjustments of {day} arrived",
      AREA_LABELS.accounting_connection,
      AREA_LABELS.accounting_mapping,
      AREA_LABELS.accounting_delivery,
      ACTION_LABELS.confirm,
    ];
    expect(keys.filter((k) => !(k in da))).toEqual([]);
  });
});

const settings = (over: Partial<BookkeepingSettings> = {}): BookkeepingSettings => ({ autoSend: false, autoSendFrom: null, bookingMode: "draft", inventory: false, inventoryFrom: null, ...over });
const delivery = (over: Partial<AccountingDelivery> = {}): AccountingDelivery => ({
  id: "d1",
  status: "sent",
  stage: "done",
  bookingMode: "draft",
  kind: "original",
  revision: 0,
  voucherNumber: 701,
  journalNumber: null,
  reference: "SP-0123456789abcdef",
  error: null,
  sentAt: "2026-12-16T21:00:00Z",
  nextAttemptAt: null,
  attachedAt: "2026-12-16T21:00:01Z",
  created: true,
  ...over,
});

describe("Dinero with Bilag, booking and corrections", () => {
  it("sends and books in booking mode, and previews the Bilag first", async () => {
    m.overview.mockReturnValue(ok(overview({ settings: settings({ bookingMode: "book" }) })));
    m.send.mockReturnValue(ok({ status: "sent", voucherNumber: 703, journalNumber: null, bookedAt: "2026-12-17T08:00:00Z" }));
    m.downloadZReportBilag.mockResolvedValue(undefined);
    show();
    expect(await screen.findByText("How vouchers are sent")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Send Z-report 12 to Dinero" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Preview Bilag" }));
    await waitFor(() => expect(m.downloadZReportBilag).toHaveBeenCalledWith("z1", 12));
    fireEvent.click(within(dialog).getByRole("button", { name: "Send and book" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ type: "success", message: "Z-report 12 was booked in Dinero as voucher 703, and the booking checked." }));
    expect(mocks.accounting.send).not.toHaveBeenCalled();
  });

  it("asks for an open day when Dinero refuses a closed year", async () => {
    m.send.mockRejectedValue(
      new ApiError(409, "Dinero has closed the accounting year of 2026-12-16. Choose an open date to book it on.", [
        { code: "PERIOD_CLOSED", reason: "year_closed", date: "2026-12-16", suggestedDate: null },
      ])
    );
    m.resolvePeriod.mockReturnValue(ok({ status: "sent", voucherNumber: 704, journalNumber: null }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Send Z-report 12 to Dinero" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Send as draft" }));
    const day = await within(dialog).findByLabelText(/Book on/);
    fireEvent.change(day, { target: { value: "2027-01-04" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Book on this day" }));
    await waitFor(() => expect(m.resolvePeriod).toHaveBeenCalledWith("z1", "2027-01-04"));
    expect(toast).toHaveBeenCalledWith({ type: "success", message: "Z-report 12 was sent to Dinero as draft voucher 704." });
  });

  it("shows a held-back report with Dinero's reason", async () => {
    m.zReports.mockReturnValue(
      list([report({ delivery: delivery({ status: "blocked", stage: "attach", voucherNumber: null, created: false, blocked: { reason: "year_closed", date: "2026-12-16", suggestedDate: null } }) })])
    );
    show();
    expect(await screen.findByText("Period closed")).toBeInTheDocument();
    expect(screen.getByText("Dinero refused 16.12.2026: its accounting year is closed. Choose a day to book it on.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Choose a day" }));
    expect(within(screen.getByRole("dialog")).getByText(/Dinero refused this date: its accounting year is closed/)).toBeInTheDocument();
  });

  it("deletes a draft in Dinero and sends it again", async () => {
    m.zReports.mockReturnValue(list([report({ delivery: delivery({ correctable: true }) })]));
    m.deleteDraft.mockReturnValue(ok({ deleted: true, resent: { status: "sent", voucherNumber: 705, journalNumber: null }, error: null }));
    show();
    expect(await screen.findByText("Draft in Dinero")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Correct" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("StarPay deletes the draft in Dinero");
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: "Forkert konto" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete draft and send again" }));
    await waitFor(() => expect(m.deleteDraft).toHaveBeenCalledWith("d1", "Forkert konto"));
    expect(toast).toHaveBeenCalledWith({ type: "success", message: "Z-report 12: the draft was deleted in Dinero and sent again." });
  });

  it("offers no correction while Dinero has not confirmed the voucher", async () => {
    m.zReports.mockReturnValue(list([report({ delivery: delivery({ correctable: false }) })]));
    show();
    await screen.findByText("Draft in Dinero");
    expect(screen.queryByRole("button", { name: "Correct" })).not.toBeInTheDocument();
  });

  it("asks for a look in Dinero before reversing again when an earlier reversal may have arrived", async () => {
    m.zReports.mockReturnValue(list([report({ delivery: delivery({ bookedAt: "2026-12-16T21:00:02Z", correctable: true }) })]));
    m.reverse
      .mockRejectedValueOnce(
        new ApiError(409, "StarPay cannot tell whether an earlier attempt reached Dinero. Look for the voucher in Dinero first.", [{ code: "DINERO_CHECK" }])
      )
      .mockReturnValue(ok({ status: "sent", voucherNumber: 706, journalNumber: null }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Correct" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: "Forkert konto" } });
    const button = within(dialog).getByRole("button", { name: "Reverse voucher" });
    fireEvent.click(button);
    await waitFor(() => expect(m.reverse).toHaveBeenCalledWith("d1", "Forkert konto", false));
    const check = await within(dialog).findByLabelText("I have looked in Dinero, and the reversal is not there.");
    expect(button).toBeDisabled();
    fireEvent.click(check);
    fireEvent.click(button);
    await waitFor(() => expect(m.reverse).toHaveBeenLastCalledWith("d1", "Forkert konto", true));
    expect(toast).toHaveBeenCalledWith({ type: "success", message: "Z-report 12: the voucher was reversed. Send it again with the right accounts." });
  });

  it("marks a reversal found in Dinero as sent", async () => {
    m.zReports.mockReturnValue(
      list([
        report({
          delivery: delivery({ bookedAt: "2026-12-16T21:00:02Z" }),
          history: [{ id: "d2", kind: "reversal", revision: 0, status: "unknown", voucherNumber: null, reference: "SPX0-0123456789abcdef", sentAt: null, supersededAt: null, reason: "Forkert konto" }],
        }),
      ])
    );
    m.confirmDelivery.mockReturnValue(ok({ status: "sent" }));
    show();
    expect(await screen.findByText("Look in Dinero for a voucher with the reference SPX0-0123456789abcdef.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "It is in Dinero" }));
    await waitFor(() => expect(m.confirmDelivery).toHaveBeenCalledWith("d2"));
  });

  it("downloads the Bilag that went to Dinero", async () => {
    m.zReports.mockReturnValue(list([report({ delivery: delivery() })]));
    m.downloadDeliveryBilag.mockResolvedValue(undefined);
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Download the Bilag of Z-report 12" }));
    await waitFor(() => expect(m.downloadDeliveryBilag).toHaveBeenCalledWith("d1", "SP-0123456789abcdef"));
  });
});

describe("Dinero stock days", () => {
  const day = (over: Partial<AccountingInventoryDay> = {}): AccountingInventoryDay => ({ date: "2026-12-16", movements: 3, lines: [], problems: [], delivery: null, history: [], ...over });
  beforeEach(() => {
    m.overview.mockReturnValue(ok(overview({ settings: settings({ inventory: true }), needed: { ...overview().needed, stock: true } })));
  });

  it("sends a day of stock adjustments", async () => {
    m.inventoryDays.mockReturnValue(ok({ enabled: true, items: [day()] }));
    m.sendInventoryDay.mockReturnValue(ok({ status: "sent", voucherNumber: 801, journalNumber: null }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Send Stock adjustments of 16.12.2026 to Dinero" }));
    await waitFor(() => expect(m.sendInventoryDay).toHaveBeenCalledWith("2026-12-16", false));
    expect(toast).toHaveBeenCalledWith({ type: "success", message: "Stock adjustments of 16.12.2026 was sent to Dinero as a draft." });
  });

  it("lets the person settle a day whose arrival is uncertain", async () => {
    const unsure = delivery({ id: "d9", status: "unknown", stage: "create", voucherNumber: null, created: false, reference: "SP-day-0123", attachedAt: "2026-12-17T00:10:00Z" });
    m.inventoryDays.mockReturnValue(ok({ enabled: true, items: [day({ delivery: unsure })] }));
    m.confirmDelivery.mockReturnValue(ok({ status: "sent" }));
    m.sendInventoryDay.mockReturnValue(ok({ status: "sent", voucherNumber: 802, journalNumber: null }));
    show();
    expect(await screen.findByText("Look in Dinero for a voucher with the reference SP-day-0123.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Stock adjustments of 16.12.2026 is in Dinero" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Mark as sent" }));
    await waitFor(() => expect(m.confirmDelivery).toHaveBeenCalledWith("d9"));

    fireEvent.click(await screen.findByRole("button", { name: "Send Stock adjustments of 16.12.2026 to Dinero" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Only do this if there is no voucher with the reference SP-day-0123 in Dinero.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Send again" }));
    await waitFor(() => expect(m.sendInventoryDay).toHaveBeenCalledWith("2026-12-16", true));
  });
});

describe("choosing the optional Dinero accounts", () => {
  it("offers entry accounts for discounts, any account for cash, and saves them", async () => {
    m.overview.mockReturnValue(ok(overview({ needed: { ...overview().needed, cash: true } })));
    m.saveMapping.mockReturnValue(ok(overview()));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Choose accounts" }));
    await screen.findByLabelText("Sales with 25% VAT");
    expect(screen.getByText(/Dinero per voucher line/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Book discounts on their own account/));
    const discounts = screen.getByLabelText("Discounts with 25% VAT");
    expect(within(discounts).queryByRole("option", { name: "55000 Kasse" })).not.toBeInTheDocument();
    fireEvent.change(discounts, { target: { value: "1010" } });
    const drawer = screen.getByLabelText("Cash drawer");
    expect(within(drawer).getByRole("option", { name: "55000 Kasse" })).toBeInTheDocument();
    fireEvent.change(drawer, { target: { value: "55000" } });
    fireEvent.click(screen.getByRole("button", { name: "Save accounts" }));
    await waitFor(() =>
      expect(m.saveMapping).toHaveBeenCalledWith(
        expect.objectContaining({
          discounts: { "2500": { accountNumber: 1010, vatCode: "U25" } },
          cash: { drawerAccount: 55000, cashInAccount: null, cashOutAccount: null, differenceAccount: null },
        })
      )
    );
  });
});
