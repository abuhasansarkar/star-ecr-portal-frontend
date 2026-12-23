"use client";

import React, { useState } from "react";
import { useT } from "@/i18n";
import { formatDateTime } from "@/utils/format";
import { Button } from "@/components/ui/primitives";
import type { BookkeepingSettings } from "@/types/api";

type Values = Pick<BookkeepingSettings, "autoSend" | "bookingMode" | "inventory">;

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
  onSave: (values: Values) => Promise<void>;
}) {
  const { t } = useT();
  const [values, setValues] = useState<Values>({ autoSend: settings.autoSend, bookingMode: settings.bookingMode, inventory: settings.inventory });
  const [saving, setSaving] = useState(false);

  const changed = values.autoSend !== settings.autoSend || values.bookingMode !== settings.bookingMode || values.inventory !== settings.inventory;
  const save = async () => {
    setSaving(true);
    try {
      await onSave(values);
    } finally {
      setSaving(false);
    }
  };
  const off = !canEdit || disabled || saving;

  return (
    <div className="space-y-3 border-t border-border px-5 py-3.5 text-xs">
      <p className="text-sm font-bold text-foreground">{t("How vouchers are sent")}</p>
      <label className="flex cursor-pointer items-start gap-2">
        <input type="checkbox" className="mt-0.5 accent-accent" checked={values.autoSend} disabled={off} onChange={(e) => setValues({ ...values, autoSend: e.target.checked })} />
        <span>
          <span className="font-semibold text-foreground">{t("Send new Z-reports automatically")}</span>
          <span className="block text-foreground-muted">
            {settings.autoSend && settings.autoSendFrom
              ? t("On since {time}. Z-reports made before are sent by hand.", { time: formatDateTime(settings.autoSendFrom) })
              : t("From the moment you turn it on. Z-reports made before are sent by hand.")}
          </span>
        </span>
      </label>

      <fieldset className="space-y-1.5">
        <legend className="mb-1 font-semibold text-foreground">{t("Booking")}</legend>
        <label className="flex cursor-pointer items-start gap-2">
          <input type="radio" name="booking-mode" className="mt-0.5 accent-accent" checked={values.bookingMode === "draft"} disabled={off} onChange={() => setValues({ ...values, bookingMode: "draft" })} />
          <span>
            {t("As a draft")}
            <span className="block text-foreground-muted">{t("Your accountant checks and books the voucher in {provider}.", { provider: providerLabel })}</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-2">
          <input type="radio" name="booking-mode" className="mt-0.5 accent-accent" checked={values.bookingMode === "book"} disabled={off} onChange={() => setValues({ ...values, bookingMode: "book" })} />
          <span>
            {t("Book and check")}
            <span className="block text-foreground-muted">{t("StarPay books the voucher with its Bilag and checks what {provider} booked. Ask your accountant first.", { provider: providerLabel })}</span>
          </span>
        </label>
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
          <Button size="sm" variant="secondary" disabled={saving} onClick={() => setValues({ autoSend: settings.autoSend, bookingMode: settings.bookingMode, inventory: settings.inventory })}>
            {t("Cancel")}
          </Button>
          <Button size="sm" busy={saving} busyLabel={t("Saving...")} disabled={disabled} onClick={() => void save()}>
            {t("Save settings")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
