"use client";

import React, { useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/i18n";
import { formatDate, formatDkk, getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import type { ToastMessage } from "@/components/ui/ToastBanner";
import { Button, Field, Input } from "@/components/ui/primitives";
import type { AccountingProvider, AccountingZReport } from "@/types/api";
import { errorDetail } from "./DeliveryActions";
import { problemText } from "./shared";

/** Shows exactly what will be booked, and sends it when the person agrees. */
export default function SendZReportDialog({
  report,
  companyName,
  provider = "economic",
  bookingMode = "draft",
  onClose,
  onDone,
}: {
  report: AccountingZReport;
  companyName: string;
  provider?: AccountingProvider;
  /** "book" = StarPay books the voucher and checks the booking. */
  bookingMode?: "draft" | "book";
  onClose: () => void;
  onDone: (toast: ToastMessage) => void;
}) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  // The bookkeeping system refused the day of the sales (closed period): choose an open day instead.
  const [closed, setClosed] = useState<{ reason?: string; suggestedDate?: string | null; message: string } | null>(null);
  const [entryDate, setEntryDate] = useState("");
  const dinero = provider === "dinero";
  const client = dinero ? api.dinero : api.accounting;
  const booking = bookingMode === "book";
  const vatAdjusted = (report.checks?.vat ?? []).filter((c) => c.adjusted && c.diffOre);
  const name = t("Z-report {number}", { number: report.zNumber });
  // Dinero drafts cannot be searched: when an earlier attempt may have arrived and its Bilag file does not tell, a person looks first.
  const unsure = dinero && (report.delivery?.status === "unknown" || report.delivery?.status === "sending");
  const ready = report.problems.length === 0 && (!unsure || checked);
  // VAT is reported per period, and the voucher has one date.
  const crossesMonth = report.periodFrom.slice(0, 7) !== report.date.slice(0, 7);

  const sentMessage = (voucherNumber: number | null) =>
    dinero
      ? booking
        ? t("{name} was booked in Dinero as voucher {number}, and the booking checked.", { name, number: voucherNumber ?? "" })
        : voucherNumber
          ? t("{name} was sent to Dinero as draft voucher {number}.", { name, number: voucherNumber })
          : t("{name} was sent to Dinero as a draft.", { name })
      : booking
        ? t("{name} was booked in e-conomic as voucher {number}, and the booking checked.", { name, number: voucherNumber ?? "" })
        : voucherNumber
          ? t("{name} was sent to e-conomic as draft voucher {number}.", { name, number: voucherNumber })
          : t("{name} was sent to e-conomic as a draft.", { name });

  const send = async () => {
    setBusy(true);
    try {
      const { data } = dinero ? await api.dinero.send(report.id, unsure) : await api.accounting.send(report.id);
      onDone({ type: "success", message: sentMessage(data.voucherNumber) });
    } catch (err: unknown) {
      const detail = errorDetail(err);
      if (detail?.code === "PERIOD_CLOSED") {
        setClosed({ reason: detail.reason, suggestedDate: detail.suggestedDate, message: getErrorMessage(err, "") });
        setEntryDate(detail.suggestedDate ?? "");
        setBusy(false);
        return;
      }
      const fallback = dinero ? t("It could not be sent to Dinero.") : t("It could not be sent to e-conomic.");
      onDone({ type: "error", message: `${name}: ${getErrorMessage(err, fallback)}` });
    }
  };

  const bookOnDay = async () => {
    setBusy(true);
    try {
      const { data } = await client.resolvePeriod(report.id, entryDate);
      onDone({ type: "success", message: sentMessage(data.voucherNumber) });
    } catch (err: unknown) {
      onDone({ type: "error", message: `${name}: ${getErrorMessage(err, dinero ? t("It could not be sent to Dinero.") : t("It could not be sent to e-conomic."))}` });
    }
  };

  const preview = async () => {
    try {
      await client.downloadZReportBilag(report.id, report.zNumber);
    } catch (err: unknown) {
      onDone({ type: "error", message: getErrorMessage(err, t("The Bilag could not be downloaded.")) });
    }
  };

  return (
    <ModalDrawer
      open
      onClose={busy ? () => undefined : onClose}
      variant="modal"
      size="lg"
      title={dinero ? t("Send {name} to Dinero", { name }) : t("Send {name} to e-conomic", { name })}
      subtitle={companyName || undefined}
      footer={
        <div className="flex flex-wrap justify-end gap-2.5">
          <Button variant="ghost" onClick={() => void preview()} disabled={busy} className="mr-auto">
            {t("Preview Bilag")}
          </Button>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t("Cancel")}
          </Button>
          {closed ? (
            <Button onClick={() => void bookOnDay()} busy={busy} busyLabel={t("Sending...")} disabled={!entryDate}>
              {t("Book on this day")}
            </Button>
          ) : (
            <Button onClick={() => void send()} busy={busy} busyLabel={t("Sending...")} disabled={!ready}>
              {booking ? t("Send and book") : t("Send as draft")}
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        <p className="text-foreground-muted">
          {dinero
            ? booking
              ? t("Booked on {date}. StarPay puts the Bilag in Dinero, books the voucher and checks what was booked.", { date: formatDate(report.date) })
              : t("Booked on {date}. Nothing is final until your accountant books the draft in Dinero.", { date: formatDate(report.date) })
            : booking
              ? t("Booked on {date}. StarPay attaches the Bilag, books the voucher in e-conomic and checks what was booked.", { date: formatDate(report.date) })
              : t("Booked on {date}. Nothing is final until your accountant books the draft in e-conomic.", { date: formatDate(report.date) })}
        </p>
        {closed ? (
          <div role="alert" className="space-y-2 rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2 text-warning-foreground">
            <p>{closed.message}</p>
            <p>{t("Ask your accountant first: VAT is then reported in the period of the day you choose.")}</p>
            <Field label={t("Book on")} required>
              <Input type="date" required min={report.date} value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
            </Field>
          </div>
        ) : null}
        {vatAdjusted.length ? (
          <p className="rounded-xl border border-border bg-background-subtle px-3 py-2 text-foreground-muted">
            {dinero
              ? t("The till rounds VAT per item and Dinero per line. The difference of {ore} øre is booked on the VAT rounding account, so the VAT matches the receipts.", {
                  ore: vatAdjusted.reduce((s, c) => s + Math.abs(c.diffOre), 0),
                })
              : t("The till rounds VAT per item and e-conomic per line. The difference of {ore} øre is booked on the VAT rounding account, so the VAT matches the receipts.", {
                  ore: vatAdjusted.reduce((s, c) => s + Math.abs(c.diffOre), 0),
                })}
          </p>
        ) : null}
        {report.delivery && !unsure ? (
          <p className="rounded-xl border border-border bg-background-subtle px-3 py-2 text-foreground-muted">
            {dinero
              ? t("StarPay first looks for an earlier attempt in Dinero by its Bilag, so it is not booked twice.")
              : t("StarPay first checks whether an earlier attempt reached e-conomic, so it is not booked twice.")}
          </p>
        ) : null}
        {unsure ? (
          <div role="alert" className="space-y-2 rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2 text-warning-foreground">
            <p>
              {t("StarPay cannot tell whether an earlier attempt reached Dinero. Look in Dinero under Bilagsoversigt for a voucher with the reference {reference} before you send it again.", {
                reference: report.delivery?.reference ?? "",
              })}
            </p>
            <label className="flex cursor-pointer items-center gap-2 font-semibold">
              <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="accent-accent" />
              {t("I have looked in Dinero, and the Z-report is not there.")}
            </label>
          </div>
        ) : null}
        {crossesMonth ? (
          <p role="alert" className="rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2 text-warning-foreground">
            {t("This Z-report has sales from {from} to {to}, in different months. Tell your accountant, because VAT may belong to two periods.", {
              from: formatDate(report.periodFrom),
              to: formatDate(report.date),
            })}
          </p>
        ) : null}
        {report.problems.length > 0 ? (
          <ul role="alert" className="list-disc space-y-1 rounded-xl border border-error/30 bg-error-subtle py-2 pl-7 pr-3 text-error-foreground">
            {report.problems.map((p, i) => (
              <li key={i}>{problemText(p, t, provider)}</li>
            ))}
          </ul>
        ) : null}
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left">
            <thead className="bg-background-subtle text-foreground-muted">
              <tr>
                <th className="px-3 py-2 font-semibold">{t("Account")}</th>
                <th className="px-3 py-2 font-semibold">{t("Text")}</th>
                <th className="px-3 py-2 font-semibold">{t("VAT code")}</th>
                <th className="px-3 py-2 text-right font-semibold">{t("Debit")}</th>
                <th className="px-3 py-2 text-right font-semibold">{t("Credit")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {report.lines.map((l, i) => (
                <tr key={i}>
                  <td className="px-3 py-2 font-mono text-foreground">{l.accountNumber ?? "—"}</td>
                  <td className="px-3 py-2 text-foreground">{l.text}</td>
                  <td className="px-3 py-2 font-mono text-foreground-muted">{l.vatCode ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-mono">{l.amount > 0 ? formatDkk(l.amount, false) : ""}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right font-mono">{l.amount < 0 ? formatDkk(-l.amount, false) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-foreground-muted">
          {dinero ? t("Sales are shown including VAT. Dinero works out the VAT from the VAT code.") : t("Sales are shown including VAT. e-conomic works out the VAT from the VAT code.")}
        </p>
      </div>
    </ModalDrawer>
  );
}
