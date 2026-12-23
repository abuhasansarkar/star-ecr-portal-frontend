"use client";

import React, { useState } from "react";
import { ApiError } from "@/lib/api";
import { useT } from "@/i18n";
import { formatDate, getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import type { ToastMessage } from "@/components/ui/ToastBanner";
import { Button, Field, Input, inputClass } from "@/components/ui/primitives";
import type { AccountingDelivery } from "@/types/api";

/** The first `{ code }` detail of an API error, e.g. PERIOD_CLOSED or ALREADY_BOOKED. */
export function errorDetail(err: unknown): { code?: string; suggestedDate?: string | null; reason?: string; date?: string } | null {
  if (!(err instanceof ApiError) || !Array.isArray(err.errors)) return null;
  const found = err.errors.find((e) => e && typeof e === "object" && "code" in e);
  return (found as { code?: string } | undefined) ?? null;
}

const CLOSED_REASONS: Record<string, string> = {
  no_year: "There is no accounting year for this date in e-conomic.",
  year_closed: "The accounting year of this date is closed in e-conomic.",
  period_barred: "The accounting period of this date is locked in e-conomic.",
};

/** Choose an open day for sales whose own day is in a closed period. */
export function ChooseOpenDateDialog({
  name,
  date,
  reason,
  suggestedDate,
  onClose,
  onChoose,
}: {
  name: string;
  date: string;
  reason?: string;
  suggestedDate: string | null | undefined;
  onClose: () => void;
  onChoose: (entryDate: string) => Promise<void>;
}) {
  const { t } = useT();
  const [entryDate, setEntryDate] = useState(suggestedDate ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choose = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onChoose(entryDate);
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("It could not be sent to e-conomic.")));
      setBusy(false);
    }
  };
  return (
    <ModalDrawer
      open
      onClose={busy ? () => undefined : onClose}
      variant="modal"
      size="md"
      title={t("Book {name} on another day", { name })}
      footer={
        <div className="flex justify-end gap-2.5">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t("Cancel")}
          </Button>
          <Button type="submit" form="choose-open-date" busy={busy} busyLabel={t("Sending...")} disabled={!entryDate}>
            {t("Book on this day")}
          </Button>
        </div>
      }
    >
      <form id="choose-open-date" onSubmit={(e) => void choose(e)} className="space-y-4 text-xs">
        <p className="rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2 text-warning-foreground">
          {t(CLOSED_REASONS[reason ?? ""] ?? CLOSED_REASONS.no_year)} {t("The sales of {date} can be booked on the first open day instead. The voucher and its Bilag say which day the sales were.", { date: formatDate(date) })}
        </p>
        <p className="text-foreground-muted">{t("Ask your accountant first: VAT is then reported in the period of the day you choose.")}</p>
        {error ? (
          <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle px-3 py-2 text-error-foreground">
            {error}
          </p>
        ) : null}
        <Field label={t("Book on")} required>
          <Input type="date" required min={date} value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
        </Field>
      </form>
    </ModalDrawer>
  );
}

/**
 * Corrects a voucher that was sent. A draft is deleted in e-conomic and the source sent again with today's accounts;
 * a booked voucher is reversed by a new voucher, after which the source can be sent again.
 */
function CorrectDialog({
  name,
  delivery,
  onClose,
  onReverse,
  onDeleteDraft,
}: {
  name: string;
  delivery: AccountingDelivery;
  onClose: () => void;
  onReverse: (reason: string) => Promise<void>;
  onDeleteDraft: (reason: string) => Promise<void>;
}) {
  const { t } = useT();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The accountant may have booked a draft meanwhile: then it can only be reversed.
  const [booked, setBooked] = useState(Boolean(delivery.bookedAt));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (booked) await onReverse(reason.trim());
      else await onDeleteDraft(reason.trim());
    } catch (err: unknown) {
      const code = errorDetail(err)?.code;
      if (code === "ALREADY_BOOKED") setBooked(true);
      if (code === "STILL_DRAFT") setBooked(false);
      setError(getErrorMessage(err, t("The voucher could not be corrected.")));
      setBusy(false);
    }
  };

  return (
    <ModalDrawer
      open
      onClose={busy ? () => undefined : onClose}
      variant="modal"
      size="md"
      title={t("Correct {name}", { name })}
      subtitle={delivery.voucherNumber ? t("Voucher {number}", { number: delivery.voucherNumber }) : undefined}
      footer={
        <div className="flex justify-end gap-2.5">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t("Cancel")}
          </Button>
          <Button type="submit" form="correct-voucher" variant="danger" busy={busy} busyLabel={t("Working...")} disabled={reason.trim().length < 3}>
            {booked ? t("Reverse voucher") : t("Delete draft and send again")}
          </Button>
        </div>
      }
    >
      <form id="correct-voucher" onSubmit={(e) => void submit(e)} className="space-y-4 text-xs">
        <p className="text-foreground-muted">
          {booked
            ? t("The voucher is booked, so it is not changed. StarPay books a reversal with the same accounts and opposite amounts, with its own Bilag. Then you can send the Z-report again with the right accounts.")
            : t("The voucher is still a draft. StarPay deletes the draft in e-conomic and sends it again with the accounts chosen now.")}
        </p>
        {error ? (
          <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle px-3 py-2 text-error-foreground">
            {error}
          </p>
        ) : null}
        <Field label={t("Reason")} required hint={t("Kept in the activity log and on the Bilag.")}>
          <textarea required minLength={3} maxLength={500} rows={3} className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </form>
    </ModalDrawer>
  );
}

/** Bilag, correction and closed-period actions for the voucher in force of one source. */
export default function DeliveryActions({
  name,
  date,
  delivery,
  canEdit,
  disabled,
  onBilag,
  onResolve,
  onReverse,
  onDeleteDraft,
  onToast,
}: {
  name: string;
  /** The day of the sales. */
  date: string;
  delivery: AccountingDelivery | null;
  canEdit: boolean;
  disabled?: boolean;
  onBilag: () => Promise<void>;
  onResolve: (entryDate: string) => Promise<void>;
  onReverse: (deliveryId: string, reason: string) => Promise<void>;
  onDeleteDraft: (deliveryId: string, reason: string) => Promise<void>;
  onToast: (toast: ToastMessage) => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState<"correct" | "date" | null>(null);
  const [downloading, setDownloading] = useState(false);
  const d = delivery;
  const correctable = d?.id && d.status === "sent" && d.kind !== "reversal" && Number.isInteger(d.voucherNumber) && d.stage;

  const bilag = async () => {
    setDownloading(true);
    try {
      await onBilag();
    } catch (err: unknown) {
      onToast({ type: "error", message: getErrorMessage(err, t("The Bilag could not be downloaded.")) });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <Button size="sm" variant="ghost" busy={downloading} onClick={() => void bilag()} aria-label={t("Download the Bilag of {name}", { name })}>
        {t("Bilag")}
      </Button>
      {canEdit && d?.status === "blocked" ? (
        <Button size="sm" disabled={disabled} onClick={() => setOpen("date")}>
          {t("Choose a day")}
        </Button>
      ) : null}
      {canEdit && correctable ? (
        <Button size="sm" variant="secondary" disabled={disabled} onClick={() => setOpen("correct")}>
          {t("Correct")}
        </Button>
      ) : null}
      {open === "date" && d ? (
        <ChooseOpenDateDialog
          name={name}
          date={d.blocked?.date ?? date}
          reason={d.blocked?.reason}
          suggestedDate={d.blocked?.suggestedDate}
          onClose={() => setOpen(null)}
          onChoose={async (entryDate) => {
            await onResolve(entryDate);
            setOpen(null);
          }}
        />
      ) : null}
      {open === "correct" && d?.id ? (
        <CorrectDialog
          name={name}
          delivery={d}
          onClose={() => setOpen(null)}
          onReverse={async (reason) => {
            await onReverse(d.id as string, reason);
            setOpen(null);
          }}
          onDeleteDraft={async (reason) => {
            await onDeleteDraft(d.id as string, reason);
            setOpen(null);
          }}
        />
      ) : null}
    </>
  );
}
