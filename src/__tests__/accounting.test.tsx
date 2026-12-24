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
      accounting: {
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
      },
    },
  };
});
const permissions = vi.hoisted(() => ({ value: { accounting: true, accountingConnect: true } }));
vi.mock("@/context/AuthContext", () => ({ usePermissions: () => permissions.value }));

import { api, ApiError } from "@/lib/api";
import EconomicPanel from "@/components/accounting/EconomicPanel";
import { permissionsFor } from "@/utils/permissions";
import { da } from "@/i18n/da";
import { danishDay } from "@/utils/danishDate";
import type { AccountingDelivery, AccountingZReport, AppNotification, BookkeepingSettings, EconomicOverview } from "@/types/api";
import { notificationText } from "@/components/dashboard/NotificationBell";
import type { Translate } from "@/i18n";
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

const settings = (over: Partial<BookkeepingSettings> = {}): BookkeepingSettings => ({ autoSend: false, autoSendFrom: null, bookingMode: "draft", inventory: false, inventoryFrom: null, ...over });
const delivery = (over: Partial<AccountingDelivery> = {}): AccountingDelivery => ({
  id: "d1",
  status: "sent",
  stage: "done",
  bookingMode: "draft",
  kind: "original",
  revision: 0,
  voucherNumber: 501,
  journalNumber: 1,
  reference: "SP-0123456789abcdef",
  error: null,
  sentAt: "2026-12-16T21:00:00Z",
  nextAttemptAt: null,
  attachedAt: "2026-12-16T21:00:01Z",
  ...over,
});

describe("bookkeeping settings", () => {
  it("lets the merchant send automatically and let StarPay book", async () => {
    m.overview.mockReturnValue(ok(overview({ settings: settings() })));
    m.saveSettings.mockReturnValue(ok(overview({ settings: settings({ autoSend: true, autoSendFrom: "2026-12-17T08:00:00Z", bookingMode: "book" }) })));
    show();
    fireEvent.click(await screen.findByLabelText(/Send new Z-reports automatically/));
    fireEvent.click(screen.getByLabelText(/Book and check/));
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(m.saveSettings).toHaveBeenCalledWith({ autoSend: true, autoSendFrom: danishDay(), bookingMode: "book", inventory: false }));
    expect(toast).toHaveBeenCalledWith({ type: "success", message: "The settings are saved." });
    expect(await screen.findByText(/On since/)).toBeInTheDocument();
  });

  it("sends from a chosen day, and says that waiting Z-reports go along", async () => {
    m.overview.mockReturnValue(ok(overview({ settings: settings() })));
    m.saveSettings.mockReturnValue(ok(overview({ settings: settings() })));
    show();
    const box = await screen.findByLabelText(/Send new Z-reports automatically/);
    expect(screen.queryByLabelText(/Send Z-reports made from/)).not.toBeInTheDocument();
    fireEvent.click(box);
    const day = screen.getByLabelText(/Send Z-reports made from/);
    expect(day).toHaveValue(danishDay());
    fireEvent.change(day, { target: { value: "" } });
    expect(screen.getByRole("button", { name: "Save settings" })).toBeDisabled();
    fireEvent.change(day, { target: { value: "0026-12-01" } }); // while the year is being typed
    expect(screen.getByRole("button", { name: "Save settings" })).toBeDisabled();
    fireEvent.change(day, { target: { value: "2026-12-01" } });
    expect(screen.getByText(/that are not sent yet are sent to e-conomic/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save settings" }));
    await waitFor(() => expect(m.saveSettings).toHaveBeenCalledWith({ autoSend: true, autoSendFrom: "2026-12-01", bookingMode: "draft", inventory: false }));
  });

  it("shows the saved start day and can move it", async () => {
    m.overview.mockReturnValue(ok(overview({ settings: settings({ autoSend: true, autoSendFrom: "2026-12-16T23:00:00Z" }) })));
    show();
    const day = await screen.findByLabelText(/Send Z-reports made from/);
    expect(day).toHaveValue("2026-12-17"); // midnight in Denmark
    expect(screen.queryByRole("button", { name: "Save settings" })).not.toBeInTheDocument();
    fireEvent.change(day, { target: { value: "2026-12-10" } });
    expect(screen.getByRole("button", { name: "Save settings" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(day).toHaveValue("2026-12-17");
  });

  it("offers stock bookkeeping only when products track stock", async () => {
    m.overview.mockReturnValue(ok(overview({ settings: settings() })));
    show();
    await screen.findByText("How vouchers are sent");
    expect(screen.queryByLabelText(/Book stock/)).not.toBeInTheDocument();
  });

  it("sends and books in booking mode", async () => {
    m.overview.mockReturnValue(ok(overview({ settings: settings({ bookingMode: "book" }) })));
    m.send.mockReturnValue(ok({ status: "sent", voucherNumber: 502, journalNumber: 1, bookedAt: "2026-12-17T08:00:00Z" }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Send Z-report 12 to e-conomic" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send and book" }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ type: "success", message: "Z-report 12 was booked in e-conomic as voucher 502, and the booking checked." }));
  });
});

describe("Z-reports by status", () => {
  const counts = { all: 3, unsent: 1, draft: 1, booked: 0, attention: 0, empty: 1 };
  const page = (items: AccountingZReport[], total = items.length) => ok({ items, counts, pagination: { page: 1, limit: 10, total, totalPages: 1 } });

  it("shows the count of each tab and asks the server for the chosen one", async () => {
    m.zReports.mockImplementation(({ status }: { status?: string }) =>
      status === "draft" ? page([report({ id: "z2", zNumber: 13, delivery: delivery() })]) : status === "booked" ? page([]) : page([report(), report({ id: "z2", zNumber: 13, delivery: delivery() })], 3)
    );
    show();
    expect(await screen.findByText("Z-report 12")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "All 3" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "Drafts 1" }));
    expect(await screen.findByText("Z-report 13")).toBeInTheDocument();
    expect(screen.queryByText("Z-report 12")).not.toBeInTheDocument();
    expect(m.zReports).toHaveBeenLastCalledWith({ page: 1, status: "draft" });
    fireEvent.keyDown(screen.getByRole("tab", { name: "Drafts 1" }), { key: "ArrowRight" });
    expect(await screen.findByText("StarPay has not booked any Z-reports yet.")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Booked 0" })).toHaveFocus();
  });

  it("clears the error when another tab loads", async () => {
    m.zReports.mockImplementation(({ status }: { status?: string }) => (status === "draft" ? Promise.reject(new ApiError(500, "Broken.")) : page([report()])));
    show();
    await screen.findByText("Z-report 12");
    fireEvent.click(screen.getByRole("tab", { name: /Drafts/ }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Not sent/ }));
    await screen.findByText("Z-report 12");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("ignores a slow answer for a tab that is no longer open", async () => {
    let slow: (value: unknown) => void = () => undefined;
    m.zReports.mockImplementation(({ status }: { status?: string }) =>
      status === "draft" ? new Promise((resolve) => (slow = resolve)) : page([report()])
    );
    show();
    await screen.findByText("Z-report 12");
    fireEvent.click(screen.getByRole("tab", { name: /Drafts/ }));
    fireEvent.click(screen.getByRole("tab", { name: /Not sent/ }));
    await screen.findByText("Z-report 12");
    slow(await page([report({ id: "z9", zNumber: 99 })]));
    await waitFor(() => expect(screen.queryByText("Z-report 99")).not.toBeInTheDocument());
    expect(screen.getByText("Z-report 12")).toBeInTheDocument();
  });
});

describe("closed periods and corrections", () => {
  it("offers the first open day when the period is closed, and books on it", async () => {
    m.send.mockRejectedValue(
      new ApiError(409, "e-conomic has locked the accounting period of 2026-12-16. Choose an open date to book it on.", [
        { code: "PERIOD_CLOSED", reason: "period_barred", date: "2026-12-16", suggestedDate: "2027-01-01" },
      ])
    );
    m.resolvePeriod.mockReturnValue(ok({ status: "sent", voucherNumber: 503, journalNumber: 1 }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Send Z-report 12 to e-conomic" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Send as draft" }));
    expect(await within(dialog).findByLabelText(/Book on/)).toHaveValue("2027-01-01");
    expect(toast).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Book on this day" }));
    await waitFor(() => expect(m.resolvePeriod).toHaveBeenCalledWith("z1", "2027-01-01"));
    expect(toast).toHaveBeenCalledWith({ type: "success", message: "Z-report 12 was sent to e-conomic as draft voucher 503." });
  });

  it("asks for a day for a report held back by a closed period", async () => {
    m.zReports.mockReturnValue(
      list([report({ delivery: delivery({ status: "blocked", stage: "create", voucherNumber: null, attachedAt: null, blocked: { reason: "year_closed", date: "2026-12-16", suggestedDate: "2027-01-01" } }) })])
    );
    m.resolvePeriod.mockReturnValue(ok({ status: "sent", voucherNumber: 504, journalNumber: 1 }));
    show();
    expect(await screen.findByText("Period closed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send Z-report 12 to e-conomic" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Choose a day" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/accounting year of this date is closed/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Book on this day" }));
    await waitFor(() => expect(m.resolvePeriod).toHaveBeenCalledWith("z1", "2027-01-01"));
  });

  it("reverses a booked voucher with a reason", async () => {
    m.zReports.mockReturnValue(list([report({ delivery: delivery({ bookingMode: "book", bookedAt: "2026-12-16T21:00:02Z", verifiedAt: "2026-12-16T21:00:03Z" }) })]));
    m.reverse.mockReturnValue(ok({ status: "sent", voucherNumber: 505, journalNumber: 1 }));
    show();
    expect(await screen.findByText("Checked")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Correct" }));
    const dialog = screen.getByRole("dialog");
    const button = within(dialog).getByRole("button", { name: "Reverse voucher" });
    expect(button).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: "Forkert konto" } });
    fireEvent.click(button);
    await waitFor(() => expect(m.reverse).toHaveBeenCalledWith("d1", "Forkert konto"));
    expect(toast).toHaveBeenCalledWith({ type: "success", message: "Z-report 12: the voucher was reversed. Send it again with the right accounts." });
  });

  it("deletes a draft, or offers to reverse it when the accountant booked it meanwhile", async () => {
    m.zReports.mockReturnValue(list([report({ delivery: delivery() })]));
    m.deleteDraft.mockRejectedValue(new ApiError(409, "The voucher has been booked in e-conomic meanwhile. Reverse it instead.", [{ code: "ALREADY_BOOKED" }]));
    show();
    expect(await screen.findByText("Draft in e-conomic")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Correct" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: "Forkert konto" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete draft and send again" }));
    await waitFor(() => expect(m.deleteDraft).toHaveBeenCalledWith("d1", "Forkert konto"));
    expect(await within(dialog).findByText("The voucher has been booked in e-conomic meanwhile. Reverse it instead.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Reverse voucher" })).toBeEnabled();
  });

  it("offers a way on for a voucher that failed after it was created", async () => {
    m.zReports.mockReturnValue(
      list([report({ delivery: delivery({ status: "failed", stage: "book", bookingMode: "book", correctable: true, error: "The voucher is no longer among the drafts in the e-conomic journal." }) })])
    );
    m.deleteDraft.mockReturnValue(ok({ deleted: true, resent: { status: "sent", voucherNumber: 508, journalNumber: 1 }, error: null }));
    show();
    expect(await screen.findByText("Failed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send Z-report 12 to e-conomic" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Correct" }));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: "Slettet i e-conomic" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete draft and send again" }));
    await waitFor(() => expect(m.deleteDraft).toHaveBeenCalledWith("d1", "Slettet i e-conomic"));
    expect(toast).toHaveBeenCalledWith({ type: "success", message: "Z-report 12: the draft was deleted and sent again as voucher 508." });
  });

  it("downloads the Bilag that was attached, and asks for it by hand when e-conomic was faster", async () => {
    m.zReports.mockReturnValue(list([report({ delivery: delivery({ attachedAt: null, bilagMissing: true, bookedAt: "2026-12-16T22:00:00Z" }) })]));
    m.downloadDeliveryBilag.mockResolvedValue(undefined);
    show();
    expect(await screen.findByText(/attach it to voucher 501 in e-conomic/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Download the Bilag of Z-report 12" }));
    await waitFor(() => expect(m.downloadDeliveryBilag).toHaveBeenCalledWith("d1", "SP-0123456789abcdef"));
  });

  it("shows what was replaced", async () => {
    m.zReports.mockReturnValue(
      list([
        report({
          delivery: delivery({ id: "d3", kind: "correction", revision: 1, voucherNumber: 507 }),
          history: [
            { id: "d1", kind: "original", revision: 0, status: "sent", voucherNumber: 501, reference: "SP-1", sentAt: null, supersededAt: "2026-12-17T08:00:00Z", reason: null },
            { id: "d2", kind: "reversal", revision: 0, status: "sent", voucherNumber: 506, reference: "SPX0-1", sentAt: null, supersededAt: null, reason: "Forkert konto" },
          ],
        }),
      ])
    );
    show();
    expect(await screen.findByText("Replaced: voucher 501")).toBeInTheDocument();
    expect(screen.getByText("Reversal: voucher 506 · Forkert konto")).toBeInTheDocument();
    expect(screen.getByText("Correction")).toBeInTheDocument();
  });
});

describe("more accounts", () => {
  it("asks for cash accounts when cash is moved, and saves only what is chosen", async () => {
    m.overview.mockReturnValue(ok(overview({ needed: { ...overview().needed, cash: true } })));
    m.options.mockReturnValue(ok({ ...options, accounts: [...options.accounts, { accountNumber: 5830, name: "Bank", type: "status" }, { accountNumber: 7250, name: "Salgsmoms", type: "status" }] }));
    m.saveMapping.mockReturnValue(ok(overview()));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Choose accounts" }));
    const choose = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    await screen.findByLabelText(/^Cash drawer/);
    choose("Sales with 0% VAT", "1020");
    choose(/^Cash drawer/, "5810");
    choose("Cash taken out goes to", "5830");
    choose("VAT rounding differences", "7250");
    fireEvent.click(screen.getByRole("button", { name: "Save accounts" }));
    await waitFor(() =>
      expect(m.saveMapping).toHaveBeenCalledWith({
        journalNumber: 1,
        vat: { "2500": { accountNumber: 1010, vatCode: "U25" }, "0": { accountNumber: 1020, vatCode: null } },
        payments: { CASH: 5810 },
        roundingAccount: 3990,
        cash: { drawerAccount: 5810, cashInAccount: null, cashOutAccount: 5830, differenceAccount: null },
        vatAdjustment: { outputVatAccount: 7250 },
      })
    );
  });
});

describe("alerts", () => {
  const note = (data: Record<string, unknown>) => ({ type: "accounting_failed", title: "x", data }) as unknown as AppNotification;
  const t: Translate = (key, vars) => key.replace(/\{(\w+)\}/g, (_, k: string) => String((vars as Record<string, unknown> | undefined)?.[k] ?? ""));
  it("says why a voucher was not sent", () => {
    expect(notificationText(note({ provider: "economic", zNumber: 4, blocked: true }), t)).toBe("Z-report 4 was not booked: the period is closed in e-conomic");
    expect(notificationText(note({ provider: "economic", zNumber: 4, needsAccounts: true }), t)).toBe("Choose e-conomic accounts for Z-report 4");
    expect(notificationText(note({ provider: "economic", day: "2026-12-16" }), t)).toBe("Stock adjustments of 2026-12-16 were not sent to e-conomic");
    expect(notificationText(note({ provider: "economic", zNumber: 4 }), t)).toBe("Z-report 4 was not sent to e-conomic");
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
