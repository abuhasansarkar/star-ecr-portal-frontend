"use client";

import React, { useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/i18n";
import { formatDate, formatDkk, getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import type { ToastMessage } from "@/components/ui/ToastBanner";
import { Button } from "@/components/ui/primitives";
import type { AccountingZReport } from "@/types/api";
import { problemText } from "./EconomicPanel";

/** Shows exactly what will be booked, and sends it when the person agrees. */
export default function SendZReportDialog({
  report,
  companyName,
  onClose,
  onDone,
}: {
  report: AccountingZReport;
  companyName: string;
  onClose: () => void;
  onDone: (toast: ToastMessage) => void;
}) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const name = t("Z-report {number}", { number: report.zNumber });
  const ready = report.problems.length === 0;
  // VAT is reported per period, and the voucher has one date.
  const crossesMonth = report.periodFrom.slice(0, 7) !== report.date.slice(0, 7);

  const send = async () => {
    setBusy(true);
    try {
      const { data } = await api.accounting.send(report.id);
      onDone({
        type: "success",
        message: data.voucherNumber
          ? t("{name} was sent to e-conomic as draft voucher {number}.", { name, number: data.voucherNumber })
          : t("{name} was sent to e-conomic as a draft.", { name }),
      });
    } catch (err: unknown) {
      onDone({ type: "error", message: `${name}: ${getErrorMessage(err, t("It could not be sent to e-conomic."))}` });
    }
  };

  return (
    <ModalDrawer
      open
      onClose={busy ? () => undefined : onClose}
      variant="modal"
      size="lg"
      title={t("Send {name} to e-conomic", { name })}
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
        <p className="text-foreground-muted">{t("Booked on {date}. Nothing is final until your accountant books the draft in e-conomic.", { date: formatDate(report.date) })}</p>
        {report.delivery ? (
          <p className="rounded-xl border border-border bg-background-subtle px-3 py-2 text-foreground-muted">
            {t("StarPay first checks whether an earlier attempt reached e-conomic, so it is not booked twice.")}
          </p>
        ) : null}
        {crossesMonth ? (
          <p role="alert" className="rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2 text-warning-foreground">
            {t("This Z-report has sales from {from} to {to}, in different months. Tell your accountant, because VAT may belong to two periods.", {
              from: formatDate(report.periodFrom),
              to: formatDate(report.date),
            })}
          </p>
        ) : null}
        {!ready ? (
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
        <p className="text-foreground-muted">{t("Sales are shown including VAT. e-conomic works out the VAT from the VAT code.")}</p>
      </div>
    </ModalDrawer>
  );
}
