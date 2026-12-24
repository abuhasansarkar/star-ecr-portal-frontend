"use client";

import React, { useState } from "react";
import { useT } from "@/i18n";
import { addDays, danishDay } from "@/utils/danishDate";
import { formatDate, formatDateTime } from "@/utils/format";
import { Button, Field, Input } from "@/components/ui/primitives";
import type { BookkeepingSettings, BookkeepingSettingsInput } from "@/types/api";

type Values = Required<BookkeepingSettingsInput>;

/** A mistyped year must not send everything, or nothing. The server has the same limits. */
const FIRST_DAY = "2020-01-01";

const savedValues = (s: BookkeepingSettings): Values => ({
  autoSend: s.autoSend,
  autoSendFrom: s.autoSend && s.autoSendFrom ? danishDay(new Date(s.autoSendFrom)) : danishDay(),
  bookingMode: s.bookingMode,
  inventory: s.inventory,
});

const optionClass = (selected: boolean, off?: boolean) =>
  `flex items-start gap-2.5 rounded-xl border p-3 ${off ? "cursor-not-allowed opacity-60" : "cursor-pointer"} ${selected ? "border-accent bg-accent-subtle" : "border-border hover:border-accent/50"}`;

/**
 * How vouchers go to the bookkeeping system: automatically or by hand, left as drafts or booked by StarPay, and
 * whether stock is booked. Shared by the bookkeeping systems; `providerLabel` names the one connected.
 */
export default function BookkeepingSettingsCard({
  settings,
  providerLabel,
  stockTracked,
  canEdit,
  disabled,
  onSave,
}: {
  settings: BookkeepingSettings;
  providerLabel: string;
  /** Some products have stock tracking: only then is stock bookkeeping offered. */
  stockTracked: boolean;
  canEdit: boolean;
  disabled?: boolean;
  onSave: (values: BookkeepingSettingsInput) => Promise<void>;
}) {
  const { t } = useT();
  const [saved] = useState(() => savedValues(settings));
  const [values, setValues] = useState<Values>(saved);
  const [saving, setSaving] = useState(false);

  const dayChanged = values.autoSend && (!saved.autoSend || values.autoSendFrom !== saved.autoSendFrom);
  const changed = values.autoSend !== saved.autoSend || dayChanged || values.bookingMode !== saved.bookingMode || values.inventory !== saved.inventory;
  const lastDay = addDays(danishDay(), 365);
  const dayInvalid = values.autoSend && !(values.autoSendFrom >= FIRST_DAY && values.autoSendFrom <= lastDay);
  const save = async () => {
    setSaving(true);
    try {
      const { autoSendFrom, ...rest } = values;
      await onSave(values.autoSend ? { ...rest, autoSendFrom } : rest);
    } finally {
      setSaving(false);
    }
  };
  const off = !canEdit || disabled || saving;

  return (
    <div className="space-y-4 border-t border-border px-5 py-4 text-xs">
      <p className="text-sm font-bold text-foreground">{t("How vouchers are sent")}</p>
      <div className="rounded-xl border border-border p-3">
        <label className="flex cursor-pointer items-start gap-2.5">
          <input type="checkbox" className="mt-0.5 accent-accent" checked={values.autoSend} disabled={off} onChange={(e) => setValues({ ...values, autoSend: e.target.checked })} />
          <span>
            <span className="font-semibold text-foreground">{t("Send new Z-reports automatically")}</span>
            <span className="block text-foreground-muted">
              {!values.autoSend
                ? t("Off: you send each Z-report by hand.")
                : saved.autoSend && settings.autoSendFrom && !dayChanged
                  ? t("On since {time}. Z-reports made before are sent by hand.", { time: formatDateTime(settings.autoSendFrom) })
                  : t("Choose the day it starts. Z-reports made before are sent by hand.")}
            </span>
          </span>
        </label>
        {values.autoSend ? (
          <div className="mt-3 space-y-2 border-t border-border pt-3 sm:pl-6">
            <Field label={t("Send Z-reports made from")} required className="max-w-52" error={!dayInvalid ? undefined : values.autoSendFrom ? t("Choose a day from 2020 to a year from now.") : t("Choose a day.")}>
              <Input type="date" required min={FIRST_DAY} max={lastDay} value={values.autoSendFrom} disabled={off} onChange={(e) => setValues({ ...values, autoSendFrom: e.target.value })} />
            </Field>
            {dayChanged && !dayInvalid && values.autoSendFrom <= danishDay() ? (
              <p role="status" className="rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2 text-warning-foreground">
                {values.bookingMode === "book"
                  ? t("Z-reports made since {date} that are not sent yet are sent and booked in {provider} shortly after you save.", { date: formatDate(values.autoSendFrom), provider: providerLabel })
                  : t("Z-reports made since {date} that are not sent yet are sent to {provider} shortly after you save.", { date: formatDate(values.autoSendFrom), provider: providerLabel })}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      <fieldset>
        <legend className="mb-1.5 font-semibold text-foreground">{t("Booking")}</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className={optionClass(values.bookingMode === "draft", off)}>
            <input type="radio" name="booking-mode" className="mt-0.5 accent-accent" checked={values.bookingMode === "draft"} disabled={off} onChange={() => setValues({ ...values, bookingMode: "draft" })} />
            <span>
              <span className="font-semibold text-foreground">{t("As a draft")}</span>
              <span className="block text-foreground-muted">{t("Your accountant checks and books the voucher in {provider}.", { provider: providerLabel })}</span>
            </span>
          </label>
          <label className={optionClass(values.bookingMode === "book", off)}>
            <input type="radio" name="booking-mode" className="mt-0.5 accent-accent" checked={values.bookingMode === "book"} disabled={off} onChange={() => setValues({ ...values, bookingMode: "book" })} />
            <span>
              <span className="font-semibold text-foreground">{t("Book and check")}</span>
              <span className="block text-foreground-muted">{t("StarPay books the voucher with its Bilag and checks what {provider} booked. Ask your accountant first.", { provider: providerLabel })}</span>
            </span>
          </label>
        </div>
      </fieldset>

      {stockTracked || settings.inventory ? (
        <label className="flex cursor-pointer items-start gap-2">
          <input type="checkbox" className="mt-0.5 accent-accent" checked={values.inventory} disabled={off} onChange={(e) => setValues({ ...values, inventory: e.target.checked })} />
          <span>
            <span className="font-semibold text-foreground">{t("Book stock")}</span>
            <span className="block text-foreground-muted">{t("The cost of goods sold with each Z-report, and waste and counts as a voucher per day, at the buy price. Needs stock accounts.")}</span>
          </span>
        </label>
      ) : null}

      {canEdit && changed ? (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="secondary" disabled={saving} onClick={() => setValues(saved)}>
            {t("Cancel")}
          </Button>
          <Button size="sm" busy={saving} busyLabel={t("Saving...")} disabled={disabled || dayInvalid} onClick={() => void save()}>
            {t("Save settings")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
