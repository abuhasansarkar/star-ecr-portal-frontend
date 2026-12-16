"use client";

import React, { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { downloadJson, formatDateTime, formatDkk, getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Badge, Button, Field, Input, Skeleton } from "@/components/ui/primitives";
import type { ToastMessage } from "@/components/ui/ToastBanner";
import { usePermissions } from "@/context/AuthContext";
import { useT } from "@/i18n";
import type { Customer, CustomerDetail, LoyaltySettings } from "@/types/api";

const LEDGER_LABELS = { earn: "Earned", reverse: "Refund", redeem: "Reward", adjust: "Correction" } as const;

interface CustomerDrawerProps {
  /** False while the panel slides out (the page keeps it rendered until then). Default true. */
  open?: boolean;
  /** null = create a new customer. */
  customerId: string | null;
  loyalty: LoyaltySettings | null;
  onClose: () => void;
  onSaved: (customer: Customer) => void;
  notify: (toast: ToastMessage) => void;
}

/** Create or edit a customer; for existing ones also points, rewards, history and GDPR erasure. */
export default function CustomerDrawer({ open = true, customerId, loyalty, onClose, onSaved, notify }: CustomerDrawerProps) {
  const { t } = useT();
  const can = usePermissions();
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [loaded, setLoaded] = useState(customerId === null);
  const [detailKey, setDetailKey] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The profile fields are filled once: a reload after a change of points must not undo typing.
  const filled = useRef(false);
  const [saved, setSaved] = useState({ name: "", email: "", phone: "", notes: "", consent: false });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);

  const [pointsDelta, setPointsDelta] = useState("");
  const [pointsReason, setPointsReason] = useState("");
  const [pointsBusy, setPointsBusy] = useState(false);
  const [confirmReward, setConfirmReward] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);
  const [erasing, setErasing] = useState(false);

  useEffect(() => {
    if (!customerId) return;
    let active = true;
    api.customers
      .get(customerId)
      .then((res) => {
        if (!active) return;
        const c = res.data;
        setDetail(c);
        setLoadError(null);
        if (filled.current) return;
        filled.current = true;
        setName(c.name);
        setEmail(c.email ?? "");
        setPhone(c.phone ?? "");
        setNotes(c.notes);
        setConsent(c.marketingConsent);
        setSaved({ name: c.name, email: c.email ?? "", phone: c.phone ?? "", notes: c.notes, consent: c.marketingConsent });
      })
      .catch((err: unknown) => active && setLoadError(getErrorMessage(err, t("Could not load the customer."))))
      .finally(() => active && setLoaded(true));
    return () => {
      active = false;
    };
  }, [customerId, detailKey, t]);

  const dirty = name !== saved.name || email !== saved.email || phone !== saved.phone || notes !== saved.notes || consent !== saved.consent;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      notify({ type: "error", message: t("Enter the customer's name.") });
      return;
    }
    setSaving(true);
    const body = { name: name.trim(), email: email.trim() || null, phone: phone.trim() || null, notes: notes.trim(), marketingConsent: consent };
    try {
      const res = customerId ? await api.customers.update(customerId, body) : await api.customers.create(body);
      notify({ type: "success", message: customerId ? t("Saved {name}.", { name: res.data.name }) : t("Added {name} as customer no. {number}.", { name: res.data.name, number: res.data.customerNumber }) });
      setSaved({ name, email, phone, notes, consent });
      onSaved(res.data);
      if (customerId) setDetailKey((k) => k + 1);
    } catch (err: unknown) {
      notify({ type: "error", message: getErrorMessage(err, t("Could not save the customer.")) });
    } finally {
      setSaving(false);
    }
  };

  const changePoints = async (kind: "redeem" | "adjust", points: number, reason?: string) => {
    if (!customerId) return;
    setPointsBusy(true);
    try {
      const res = await api.customers.changePoints(customerId, { kind, points, reason });
      notify({ type: "success", message: t("{name} now has {points} points.", { name: res.data.customer.name, points: res.data.customer.pointsBalance }) });
      setPointsDelta("");
      setPointsReason("");
      onSaved(res.data.customer);
      setDetailKey((k) => k + 1);
    } catch (err: unknown) {
      notify({ type: "error", message: getErrorMessage(err, t("Could not change the points.")) });
    } finally {
      setPointsBusy(false);
      setConfirmReward(false);
    }
  };

  const submitAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    const points = Number(pointsDelta.replace(",", "."));
    if (!Number.isInteger(points) || points === 0) {
      notify({ type: "error", message: t("Enter whole points, e.g. 50 or -20.") });
      return;
    }
    if (!pointsReason.trim()) {
      notify({ type: "error", message: t("Give a reason for the correction.") });
      return;
    }
    void changePoints("adjust", points, pointsReason.trim());
  };

  const [exporting, setExporting] = useState(false);
  const exportData = async () => {
    if (!customerId) return;
    setExporting(true);
    try {
      const res = await api.customers.exportData(customerId);
      downloadJson(`customer-data-${customerId.slice(0, 8)}.json`, res.data);
      notify({ type: "success", message: t("The customer's data was downloaded.") });
    } catch (err: unknown) {
      notify({ type: "error", message: getErrorMessage(err, t("Could not download the customer's data.")) });
    } finally {
      setExporting(false);
    }
  };

  const erase = async () => {
    if (!customerId) return;
    setErasing(true);
    try {
      const res = await api.customers.erase(customerId);
      notify({ type: "success", message: t("The customer's personal data was erased.") });
      setConfirmErase(false);
      onSaved(res.data);
      onClose();
    } catch (err: unknown) {
      notify({ type: "error", message: getErrorMessage(err, t("Could not erase the customer.")) });
    } finally {
      setErasing(false);
    }
  };

  const canRedeem = Boolean(loyalty?.enabled && detail && detail.pointsBalance >= (loyalty?.rewardThresholdPoints ?? Infinity));

  return (
    <ModalDrawer
      guardUnsaved={dirty && can.customers}
      open={open}
      onClose={onClose}
      title={customerId ? (detail ? t("Customer no. {number}", { number: detail.customerNumber }) : t("Customer")) : t("New customer")}
      subtitle={detail ? t("Customer since {date}", { date: formatDateTime(detail.createdAt) }) : undefined}
      size="lg"
    >
      {!loaded ? (
        <div className="space-y-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-24" />
        </div>
      ) : customerId && !detail ? (
        <div role="alert" className="space-y-3 rounded-xl border border-error/30 bg-error-subtle p-4 text-xs text-error">
          <p>{loadError ?? t("Could not load the customer.")}</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setLoaded(false);
              setDetailKey((k) => k + 1);
            }}
          >
            {t("Try again")}
          </Button>
        </div>
      ) : (
        <div className="space-y-5 text-xs">
          {detail ? (
            <dl className="grid grid-cols-3 gap-3 rounded-xl border border-border bg-background-subtle p-4">
              <div>
                <dt className="text-[10px] font-bold uppercase text-foreground-muted">{t("Points")}</dt>
                <dd data-testid="points-balance" className={`font-mono text-lg font-extrabold ${detail.pointsBalance < 0 ? "text-error" : "text-foreground"}`}>
                  {detail.pointsBalance}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase text-foreground-muted">{t("Visits")}</dt>
                <dd className="font-mono text-lg font-bold text-foreground">{detail.visitCount}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold uppercase text-foreground-muted">{t("Spent")}</dt>
                <dd className="font-mono text-lg font-bold text-foreground">{formatDkk(detail.totalSpent)}</dd>
              </div>
            </dl>
          ) : null}

          {loadError ? <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-error">{loadError}</p> : null}

          <form onSubmit={save}>
            <fieldset disabled={!can.customers} className="space-y-3">
            <Field label={t("Name")} required>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("Email")}>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoComplete="off" placeholder={t("customer@example.dk")} />
              </Field>
              <Field label={t("Phone")}>
                <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} autoComplete="off" placeholder="+45 12 34 56 78" />
              </Field>
            </div>
            <Field label={t("Notes")}>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
            </Field>
            <label className="flex cursor-pointer items-start gap-2 text-foreground">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-accent" />
              <span>
                <span className="font-semibold">{t("The customer agrees to receive offers by email/SMS")}</span>
                <span className="block text-[11px] text-foreground-muted">{t("Only tick this when the customer has actively said yes. The time of consent is recorded.")}</span>
              </span>
            </label>
            {can.customers ? (
              <Button type="submit" busy={saving} busyLabel={t("Saving...")}>
                {customerId ? t("Save changes") : t("Add customer")}
              </Button>
            ) : null}
            </fieldset>
          </form>

          {detail ? (
            <>
              <section className="space-y-3 rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 font-bold text-foreground">
                    {t("Loyalty points")}
                    {canRedeem ? <Badge tone="success">{t("Reward available")}</Badge> : null}
                  </h3>
                  {loyalty?.enabled && can.customers ? (
                    <Button size="sm" disabled={!canRedeem || pointsBusy} onClick={() => setConfirmReward(true)}>
                      {loyalty.rewardDescription
                        ? t("Give reward: {reward} (−{points})", { reward: loyalty.rewardDescription, points: loyalty.rewardThresholdPoints })
                        : t("Give reward (−{points})", { points: loyalty.rewardThresholdPoints })}
                    </Button>
                  ) : null}
                </div>
                {loyalty?.enabled && !canRedeem ? (
                  <p className="text-[11px] text-foreground-muted">
                    {t("{points} more points to the next reward.", { points: Math.max(0, loyalty.rewardThresholdPoints - detail.pointsBalance) })}
                  </p>
                ) : null}
                {can.customers ? <form onSubmit={submitAdjust} className="grid gap-2 sm:grid-cols-[8rem_1fr_auto]">
                  <Input aria-label={t("Points to add or remove")} inputMode="numeric" value={pointsDelta} onChange={(e) => setPointsDelta(e.target.value)} placeholder="+50 / -20" />
                  <Input aria-label={t("Reason for the correction")} value={pointsReason} onChange={(e) => setPointsReason(e.target.value)} placeholder={t("Reason for the correction")} maxLength={200} />
                  <Button type="submit" variant="secondary" disabled={pointsBusy}>
                    {t("Correct")}
                  </Button>
                </form> : null}
                {detail.ledger.length ? (
                  <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                    {detail.ledger.map((e) => (
                      <li key={e.id} className="flex items-center justify-between gap-3 bg-background px-3 py-2">
                        <div className="min-w-0">
                          <Badge tone={e.points >= 0 ? "success" : "neutral"}>{t(LEDGER_LABELS[e.kind])}</Badge>
                          <span className="ml-2 text-[11px] text-foreground-subtle">{formatDateTime(e.createdAt)}</span>
                          {e.reason ? <div className="truncate text-[11px] text-foreground-muted">{e.reason}</div> : null}
                        </div>
                        <div className="shrink-0 text-right font-mono">
                          <div className={`font-bold ${e.points < 0 ? "text-error" : "text-success-foreground"}`}>
                            {e.points > 0 ? "+" : ""}
                            {e.points}
                          </div>
                          <div className="text-[10px] text-foreground-subtle">= {e.balanceAfter}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-foreground-muted">{t("No points yet.")}</p>
                )}
              </section>

              <section>
                <h3 className="mb-2 font-bold text-foreground">{t("Recent receipts")}</h3>
                {detail.receipts.length ? (
                  <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                    {detail.receipts.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-2 bg-background px-3 py-2">
                        <span className="font-mono font-semibold text-foreground">
                          #{r.receiptNumber} {r.isRefund ? <Badge tone="warning">{t("Refund")}</Badge> : null}
                        </span>
                        <span className="text-foreground-muted">{formatDateTime(r.transactionDatetime)}</span>
                        <span className="font-mono font-bold text-foreground">{formatDkk(r.amountDue)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-foreground-muted">{t("No receipts yet.")}</p>
                )}
              </section>

              {can.customerData ? <section className="space-y-2 rounded-xl border border-border p-4">
                <h3 className="font-bold text-foreground">{t("Customer's data (GDPR)")}</h3>
                <p className="text-[11px] text-foreground-muted">
                  {t("When a customer asks what you store about them, download everything here (profile, consent, points and purchases) and send it to them.")}
                </p>
                <Button variant="secondary" onClick={() => void exportData()} busy={exporting} busyLabel={t("Downloading...")}>
                  {t("Download customer data")}
                </Button>
              </section> : null}

              {can.eraseCustomers ? <section className="space-y-2 rounded-xl border border-error/30 p-4">
                <h3 className="font-bold text-error">{t("Erase personal data (GDPR)")}</h3>
                <p className="text-[11px] text-foreground-muted">
                  {t("Removes name, email, phone and notes for good and writes off remaining points. Receipts are kept, as bookkeeping law requires, but no longer show who the customer was.")}
                </p>
                <Button variant="danger" onClick={() => setConfirmErase(true)}>
                  {t("Erase customer data")}
                </Button>
              </section> : null}
            </>
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={confirmReward}
        onClose={() => setConfirmReward(false)}
        onConfirm={() => loyalty && void changePoints("redeem", loyalty.rewardThresholdPoints, loyalty.rewardDescription || undefined)}
        title={t("Give the reward?")}
        description={t("{points} points are taken from {name}.", { points: loyalty?.rewardThresholdPoints ?? 0, name: detail?.name ?? "" })}
        confirmLabel={t("Give reward")}
        isBusy={pointsBusy}
      />

      <ConfirmDialog
        open={confirmErase}
        onClose={() => setConfirmErase(false)}
        onConfirm={erase}
        title={t("Erase this customer's data?")}
        description={t("This cannot be undone.")}
        confirmLabel={t("Erase data")}
        destructive
        isBusy={erasing}
      />
    </ModalDrawer>
  );
}
