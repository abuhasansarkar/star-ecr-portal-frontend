"use client";

import React, { useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/i18n";
import { formatDate, formatDkk, getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import type { ToastMessage } from "@/components/ui/ToastBanner";
import { Button } from "@/components/ui/primitives";
import type { AccountingProvider, AccountingZReport } from "@/types/api";
import { problemText } from "./shared";

/** Shows exactly what will be booked, and sends it when the person agrees. */
export default function SendZReportDialog({
  report,
  companyName,
  provider = "economic",
  onClose,
  onDone,
}: {
  report: AccountingZReport;
  companyName: string;
  provider?: AccountingProvider;
  onClose: () => void;
  onDone: (toast: ToastMessage) => void;
}) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);
  const dinero = provider === "dinero";
  const name = t("Z-report {number}", { number: report.zNumber });
  // Dinero cannot be searched by StarPay: when an earlier attempt may have arrived, a person must look first.
  const unsure = dinero && (report.delivery?.status === "unknown" || report.delivery?.status === "sending");
  const ready = report.problems.length === 0 && (!unsure || checked);
  // VAT is reported per period, and the voucher has one date.
  const crossesMonth = report.periodFrom.slice(0, 7) !== report.date.slice(0, 7);

  const send = async () => {
    setBusy(true);
    try {
      const { data } = dinero ? await api.dinero.send(report.id, unsure) : await api.accounting.send(report.id);
      onDone({
        type: "success",
        message: dinero
          ? data.voucherNumber
            ? t("{name} was sent to Dinero as draft voucher {number}.", { name, number: data.voucherNumber })
            : t("{name} was sent to Dinero as a draft.", { name })
          : data.voucherNumber
            ? t("{name} was sent to e-conomic as draft voucher {number}.", { name, number: data.voucherNumber })
            : t("{name} was sent to e-conomic as a draft.", { name }),
      });
    } catch (err: unknown) {
      const fallback = dinero ? t("It could not be sent to Dinero.") : t("It could not be sent to e-conomic.");
      onDone({ type: "error", message: `${name}: ${getErrorMessage(err, fallback)}` });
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
        <div className="flex justify-end gap-2.5">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t("Cancel")}
          </Button>
          <Button onClick={() => void send()} busy={busy} busyLabel={t("Sending...")} disabled={!ready}>
            {t("Send as draft")}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        <p className="text-foreground-muted">
          {dinero
            ? t("Booked on {date}. Nothing is final until your accountant books the draft in Dinero.", { date: formatDate(report.date) })
            : t("Booked on {date}. Nothing is final until your accountant books the draft in e-conomic.", { date: formatDate(report.date) })}
        </p>
        {report.delivery && !dinero ? (
          <p className="rounded-xl border border-border bg-background-subtle px-3 py-2 text-foreground-muted">
            {t("StarPay first checks whether an earlier attempt reached e-conomic, so it is not booked twice.")}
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
              <li key={i}>{problemText(p, t)}</li>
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
