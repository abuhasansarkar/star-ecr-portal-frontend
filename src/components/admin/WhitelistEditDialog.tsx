"use client";

import React, { useState } from "react";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useT } from "@/i18n";
import type { CryptoWhitelistItem } from "@/types/api";

interface WhitelistEditDialogProps {
  item: CryptoWhitelistItem | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Correct an approved business, e.g. add the country and registration number to an older entry. */
export default function WhitelistEditDialog({ item, onClose, onSaved }: WhitelistEditDialogProps) {
  const { t } = useT();
  const [merchantName, setMerchantName] = useState(item?.merchantName ?? "");
  const [country, setCountry] = useState(item?.country ?? "");
  const [registrationNumber, setRegistrationNumber] = useState(item?.registrationNumber ?? "");
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item) return;
    if (!merchantName.trim()) return setError(t("Enter the business name."));
    if (!/^[A-Za-z]{2}$/.test(country.trim())) return setError(t("Enter the country as a 2-letter code, e.g. SE or DE."));
    if (registrationNumber.trim().length < 2) return setError(t("Enter the business's national registration number."));
    setBusy(true);
    setError(null);
    try {
      await api.whitelist.update(item.id, {
        merchantName: merchantName.trim(),
        country: country.trim().toUpperCase(),
        registrationNumber: registrationNumber.trim(),
        notes: notes.trim(),
      });
      onSaved();
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("Could not save the business.")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDrawer open={Boolean(item)} onClose={onClose} title={t("Edit approved business")} subtitle={item?.email} variant="modal" size="md" guardUnsaved>
      <form onSubmit={save} className="space-y-3 text-xs">
        {error ? (
          <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-error">
            {error}
          </p>
        ) : null}
        <Field label={t("Merchant / Business Name")} required>
          <Input value={merchantName} onChange={(e) => setMerchantName(e.target.value)} maxLength={200} />
        </Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label={t("Country")} required>
            <Input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))} placeholder="SE" />
          </Field>
          <div className="col-span-2">
            <Field label={t("Registration number")} required>
              <Input value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} maxLength={64} />
            </Field>
          </div>
        </div>
        <Field label={t("Notes (Optional)")}>
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("Cancel")}
          </Button>
          <Button type="submit" busy={busy} busyLabel={t("Saving...")}>
            {t("Save changes")}
          </Button>
        </div>
      </form>
    </ModalDrawer>
  );
}
