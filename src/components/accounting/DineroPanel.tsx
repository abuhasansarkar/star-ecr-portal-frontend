"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { usePermissions } from "@/context/AuthContext";
import { useT } from "@/i18n";
import { formatDate, formatDateTime, formatDkk, getErrorMessage } from "@/utils/format";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Pagination from "@/components/ui/Pagination";
import type { ToastMessage } from "@/components/ui/ToastBanner";
import { Badge, Button, CardSkeleton, EmptyState, Section } from "@/components/ui/primitives";
import type { AccountingDelivery, AccountingInventoryDay, AccountingZReport, AccountingZReportList, BookkeepingSettingsInput, DineroOverview } from "@/types/api";
import BookkeepingSettingsCard from "./BookkeepingSettingsCard";
import DeliveryActions from "./DeliveryActions";
import DineroMappingDrawer from "./DineroMappingDrawer";
import SendZReportDialog from "./SendZReportDialog";
import ZReportTabs, { EMPTY_TAB, type ZReportTab } from "./ZReportTabs";
import { DeliveryBadge, DeliveryNotes, DeliveryStatus, problemText } from "./shared";

/** A voucher whose arrival in Dinero is uncertain, waiting for a person: marked as found, or sent again after a look. */
type Unsure = { kind: "z"; report: AccountingZReport } | { kind: "day"; day: AccountingInventoryDay; resend: boolean };

/**
 * Connection to Dinero: sign in at Visma, pick the company, choose accounts and how vouchers are sent, and send
 * Z-reports with their Bilag, as drafts or booked. Dinero drafts cannot be searched; StarPay finds a voucher whose
 * arrival is uncertain by its Bilag file, and when that does not settle it, a person looks in Dinero.
 */
export default function DineroPanel({ onToast }: { onToast: (toast: ToastMessage) => void }) {
  const { t } = useT();
  const can = usePermissions();
  const [overview, setOverview] = useState<DineroOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reports, setReports] = useState<AccountingZReportList | null>(null);
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<ZReportTab>("all");
  /** Only the latest request may fill the list: answers can arrive in another order than the tabs were pressed. */
  const latestRequest = useRef(0);
  /** "connect" | "disconnect" | "confirm" | the id of the company being chosen. */
  const [busy, setBusy] = useState<string | number | null>(null);
  const [mappingOpen, setMappingOpen] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [sending, setSending] = useState<AccountingZReport | null>(null);
  const [unsure, setUnsure] = useState<Unsure | null>(null);
  const [days, setDays] = useState<{ enabled: boolean; items: AccountingInventoryDay[] } | null>(null);
  const [sendingDay, setSendingDay] = useState<string | null>(null);

  const status = overview?.connection?.status;
  const connected = status === "active" || status === "revoked";
  const stockOn = Boolean(overview?.settings?.inventory);

  const loadOverview = useCallback(
    () =>
      api.dinero
        .overview()
        .then((res) => {
          setOverview(res.data);
          setLoadError(null);
        })
        .catch((err: unknown) => setLoadError(getErrorMessage(err, t("The Dinero connection could not be loaded.")))),
    [t]
  );
  const loadReports = useCallback(() => {
    const request = ++latestRequest.current;
    return api.dinero
      .zReports({ page, ...(tab === "all" ? {} : { status: tab }) })
      .then((res) => {
        if (request !== latestRequest.current) return;
        setReports(res.data);
        setLoadError(null);
        // The last report on the last page moved to another tab.
        if (page > res.data.pagination.totalPages) setPage(res.data.pagination.totalPages);
      })
      .catch((err: unknown) => {
        if (request === latestRequest.current) setLoadError(getErrorMessage(err, t("Z-reports could not be loaded.")));
      });
  }, [page, tab, t]);
  const chooseTab = (next: ZReportTab) => {
    if (next === tab) return;
    setTab(next);
    setPage(1);
    setReports((r) => r && { ...r, items: [], pagination: { ...r.pagination, total: -1, totalPages: 1 } }); // loading, with the counts kept
  };
  const loadDays = useCallback(
    () =>
      api.dinero
        .inventoryDays()
        .then((res) => setDays(res.data))
        .catch((err: unknown) => setLoadError(getErrorMessage(err, t("Stock adjustments could not be loaded.")))),
    [t]
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);
  useEffect(() => {
    if (connected) void loadReports();
  }, [connected, loadReports]);
  useEffect(() => {
    if (connected && stockOn) void loadDays();
  }, [connected, stockOn, loadDays]);

  const refresh = () => {
    void loadReports();
    if (stockOn) void loadDays();
    void loadOverview(); // a refusal may mean that the connection stopped working
  };
  const done = (message: string) => {
    onToast({ type: "success", message });
    refresh();
  };

  // Back from Visma: say how it went, once, and take the result out of the address.
  useEffect(() => {
    const url = new URL(window.location.href);
    const outcome = url.searchParams.get("dinero");
    if (!outcome) return;
    url.searchParams.delete("dinero");
    window.history.replaceState(window.history.state, "", url);
    if (outcome === "connected") onToast({ type: "success", message: t("Dinero is connected. Now choose which accounts to book on.") });
    else if (outcome === "choose") onToast({ type: "info", message: t("Your Visma login opens several companies. Choose the one StarPay should send Z-reports to.") });
    else if (outcome === "cancelled") onToast({ type: "error", message: t("Access was not given in Visma, so Dinero was not connected.") });
    else if (outcome === "nopro") onToast({ type: "error", message: t("Dinero was not connected: the company needs Dinero Pro or Total.") });
    else if (outcome === "signin") onToast({ type: "error", message: t("You were signed out while connecting Dinero. Try again.") });
    else if (outcome === "expired") onToast({ type: "error", message: t("The connection to Dinero took too long or was already used. Press Connect Dinero again.") });
    else if (outcome === "refused") onToast({ type: "error", message: t("Visma refused the connection to Dinero. Contact StarPay support.") });
    else if (outcome === "token") onToast({ type: "error", message: t("Visma did not accept StarPay's request for access to Dinero. Try again, and contact StarPay support if it continues.") });
    else if (outcome === "norefresh") onToast({ type: "error", message: t("Visma did not give StarPay lasting access to Dinero. Contact StarPay support.") });
    else if (outcome === "companies") onToast({ type: "error", message: t("You signed in, but Dinero did not show StarPay your companies. Try again, and contact StarPay support if it continues.") });
    else if (outcome === "nocompany") onToast({ type: "error", message: t("This Visma login has no Dinero company. Sign in with the login you use for Dinero.") });
    else onToast({ type: "error", message: t("Dinero was not connected. Try again.") });
  }, [onToast, t]);

  const connect = async () => {
    setBusy("connect");
    try {
      const res = await api.dinero.connect();
      window.location.assign(res.data.url);
    } catch (err: unknown) {
      onToast({ type: "error", message: getErrorMessage(err, t("Dinero was not connected. Try again.")) });
      setBusy(null);
    }
  };

  const choose = async (organizationId: number) => {
    setBusy(organizationId);
    try {
      const res = await api.dinero.chooseOrganization(organizationId);
      setOverview(res.data);
      onToast({ type: "success", message: t("Dinero is connected. Now choose which accounts to book on.") });
    } catch (err: unknown) {
      onToast({ type: "error", message: getErrorMessage(err, t("Dinero was not connected. Try again.")) });
      void loadOverview(); // the choice may have expired
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async () => {
    setBusy("disconnect");
    try {
      const res = await api.dinero.disconnect();
      setOverview(res.data);
      setConfirmDisconnect(false);
      onToast({ type: "success", message: t("Dinero is disconnected.") });
    } catch (err: unknown) {
      onToast({ type: "error", message: getErrorMessage(err, t("Dinero could not be disconnected.")) });
    } finally {
      setBusy(null);
    }
  };

  const saveSettings = async (values: BookkeepingSettingsInput) => {
    try {
      const res = await api.dinero.saveSettings(values);
      setOverview(res.data);
      onToast({ type: "success", message: t("The settings are saved.") });
      void loadReports();
    } catch (err: unknown) {
      onToast({ type: "error", message: getErrorMessage(err, t("The settings could not be saved.")) });
    }
  };

  const reverse = async (name: string, deliveryId: string, reason: string, confirmUnknown: boolean) => {
    await api.dinero.reverse(deliveryId, reason, confirmUnknown);
    done(t("{name}: the voucher was reversed. Send it again with the right accounts.", { name }));
  };
  const deleteDraft = async (name: string, deliveryId: string, reason: string) => {
    const { data } = await api.dinero.deleteDraft(deliveryId, reason);
    if (data.resent) done(t("{name}: the draft was deleted in Dinero and sent again.", { name }));
    else {
      onToast({ type: "error", message: t("{name}: the draft was deleted, but sending it again failed: {reason}", { name, reason: data.error ?? "" }) });
      refresh();
    }
  };
  const confirmFound = async (deliveryId: string) => {
    await api.dinero.confirmDelivery(deliveryId);
    done(t("The voucher is marked as sent."));
  };

  const sendDay = async (date: string, confirmUnknown = false) => {
    setSendingDay(date);
    const name = t("Stock adjustments of {date}", { date: formatDate(date) });
    try {
      const { data } = await api.dinero.sendInventoryDay(date, confirmUnknown);
      done(data.bookedAt ? t("{name} was booked in Dinero as voucher {number}.", { name, number: data.voucherNumber ?? "" }) : t("{name} was sent to Dinero as a draft.", { name }));
    } catch (err: unknown) {
      onToast({ type: "error", message: `${name}: ${getErrorMessage(err, t("It could not be sent to Dinero."))}` });
      refresh();
    } finally {
      setSendingDay(null);
    }
  };

  /** "It is in Dinero" (or, for a day, "I looked and it is not there: send again"). */
  const settleUnsure = async (item: Unsure) => {
    setBusy("confirm");
    const name = item.kind === "z" ? t("Z-report {number}", { number: item.report.zNumber }) : t("Stock adjustments of {date}", { date: formatDate(item.day.date) });
    try {
      if (item.kind === "z") await api.dinero.confirmSent(item.report.id);
      else if (item.resend) await sendDay(item.day.date, true);
      else if (item.day.delivery?.id) await api.dinero.confirmDelivery(item.day.delivery.id);
      if (item.kind === "z" || !item.resend) onToast({ type: "success", message: t("{name} is marked as sent.", { name }) });
    } catch (err: unknown) {
      onToast({ type: "error", message: `${name}: ${getErrorMessage(err, t("The change could not be saved."))}` });
    } finally {
      setBusy(null);
      setUnsure(null);
      refresh();
    }
  };

  const description = t("Send each Z-report to Dinero as a voucher with its Bilag. Your accountant checks and books it there, or StarPay books it for you.");

  if (!overview) {
    return (
      <Section title="Dinero" description={description}>
        <div className="px-5 pb-5">
          {loadError ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 text-xs text-error">
              {loadError}
              <Button variant="secondary" size="sm" onClick={() => void loadOverview()}>
                {t("Retry")}
              </Button>
            </div>
          ) : (
            <CardSkeleton count={1} />
          )}
        </div>
      </Section>
    );
  }

  // e-conomic is connected: Z-reports go to one bookkeeping system at a time, so this one stays out of the way.
  if (overview.otherProvider) return null;

  const { connection } = overview;
  const choosing = !connected && can.accountingConnect && overview.organizations?.length ? overview.organizations : null;
  const unsureNote = (d: AccountingDelivery | null) =>
    d?.status === "unknown" && d.reference ? <p className="text-foreground-muted">{t("Look in Dinero for a voucher with the reference {reference}.", { reference: d.reference })}</p> : null;

  return (
    <Section
      title="Dinero"
      description={description}
      actions={
        connected ? (
          <>
            {can.accounting ? (
              <Button variant={overview.mapping ? "secondary" : "primary"} onClick={() => setMappingOpen(true)} disabled={status !== "active"}>
                {t("Choose accounts")}
              </Button>
            ) : null}
            {can.accountingConnect ? (
              <Button variant="danger" onClick={() => setConfirmDisconnect(true)}>
                {t("Disconnect")}
              </Button>
            ) : null}
          </>
        ) : can.accountingConnect && overview.configured ? (
          <Button variant={choosing ? "secondary" : "primary"} onClick={() => void connect()} busy={busy === "connect"}>
            {t("Connect Dinero")}
          </Button>
        ) : null
      }
    >
      {!overview.configured ? (
        <p className="px-5 pb-5 text-xs text-foreground-muted">{t("Dinero is not set up on this StarPay server yet.")}</p>
      ) : !connected && !choosing ? (
        <p className="px-5 pb-5 text-xs text-foreground-muted">
          {can.accountingConnect
            ? t("You sign in at Visma and give StarPay access. Nothing is sent until you press Send. The company needs Dinero Pro or Total.")
            : t("Only the owner or an administrator can connect Dinero.")}
        </p>
      ) : null}

      {choosing ? (
        <div className="border-t border-border px-5 py-3.5 text-xs">
          <p className="mb-2 text-foreground">{t("Your Visma login opens several companies. Choose the one StarPay should send Z-reports to.")}</p>
          <ul className="divide-y divide-border rounded-xl border border-border">
            {choosing.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-foreground">{o.name || t("Unnamed company")}</span>
                  {o.cvr ? <span className="text-foreground-muted">{t("CVR {cvr}", { cvr: o.cvr })}</span> : null}
                  {!o.hasPro ? <Badge tone="warning">{t("No Dinero Pro")}</Badge> : null}
                </span>
                <Button size="sm" disabled={!o.hasPro || busy !== null} busy={busy === o.id} onClick={() => void choose(o.id)} aria-label={t("Choose {name}", { name: o.name || t("Unnamed company") })}>
                  {t("Choose")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {connected && connection ? (
        <>
          <div className="space-y-2 border-t border-border px-5 py-3.5 text-xs">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-foreground">{connection.companyName || t("Unnamed company")}</span>
              <span className="text-foreground-muted">{t("Company ID {number}", { number: connection.organizationId })}</span>
              {status === "active" ? <Badge tone="success">{t("Connected")}</Badge> : <Badge tone="error">{t("Not working")}</Badge>}
            </p>
            {status === "revoked" ? (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-error/30 bg-error-subtle px-3 py-2 text-error-foreground">
                {t("Dinero no longer accepts StarPay's access. Connect again to send Z-reports.")}
                {can.accountingConnect && overview.configured ? (
                  <Button size="sm" onClick={() => void connect()} busy={busy === "connect"}>
                    {t("Connect again")}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {connection.cvrMatches === false ? (
              <p role="alert" className="rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2 text-warning-foreground">
                {t("This Dinero company has a different CVR number than your StarPay account. Check that it is the right company before you send anything.")}
              </p>
            ) : null}
            {!overview.mapping ? (
              <p className="rounded-xl border border-accent/30 bg-accent-subtle px-3 py-2 text-foreground">{t("Choose accounts before you send the first Z-report. Ask your accountant if you are in doubt.")}</p>
            ) : null}
          </div>
          {overview.settings && can.accounting ? (
            <BookkeepingSettingsCard
              // Starts again from what is saved whenever that changes.
              key={JSON.stringify(overview.settings)}
              settings={overview.settings}
              providerLabel="Dinero"
              stockTracked={Boolean(overview.needed.stock)}
              canEdit={can.accounting}
              disabled={status !== "active"}
              onSave={saveSettings}
            />
          ) : null}

          {loadError ? (
            <p role="alert" className="border-t border-border px-5 py-3 text-xs text-error">
              {loadError}
            </p>
          ) : null}
          <ZReportTabs idPrefix="dinero-reports" value={tab} counts={reports?.counts} onChange={chooseTab} />
          <div id="dinero-reports-panel" role="tabpanel" aria-labelledby={`dinero-reports-tab-${tab}`} key={tab}>
            {!reports || reports.pagination.total < 0 ? (
              loadError ? null : (
                <div className="p-5">
                  <CardSkeleton count={2} className="h-12" />
                </div>
              )
            ) : reports.items.length === 0 ? (
              tab === "all" ? (
                <EmptyState title={t("No Z-reports yet")} description={t("Close the day under Reports. The Z-report then appears here.")} />
              ) : (
                <EmptyState title={t(EMPTY_TAB[tab])} />
              )
            ) : (
              <ul className="divide-y divide-border">
                {reports.items.map((r) => {
                  const name = t("Z-report {number}", { number: r.zNumber });
                  const d = r.delivery;
                  // While sending, nothing to press: a send that never finishes is looked into after a few minutes.
                  const finished = d?.status === "sent" || d?.status === "sending" || d?.status === "blocked";
                  const empty = r.problems.some((p) => p.code === "empty");
                  return (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                      <div className="min-w-0 space-y-1">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-foreground">{name}</span>
                          <span className="text-foreground-muted">
                            {formatDate(r.date)} · {r.registerName || t("Portal")}
                          </span>
                          <DeliveryStatus report={r} provider="dinero" />
                        </p>
                        {d?.error && d.status !== "sent" && d.status !== "blocked" ? <p className="break-words text-error">{d.error}</p> : null}
                        {unsureNote(d)}
                        {(d?.status === "retry" || d?.status === "unknown") && d.nextAttemptAt ? (
                          <p className="text-foreground-muted">
                            {d.status === "unknown"
                              ? t("StarPay looks for it in Dinero again after {time}.", { time: formatDateTime(d.nextAttemptAt) })
                              : t("Next attempt after {time}", { time: formatDateTime(d.nextAttemptAt) })}
                          </p>
                        ) : null}
                        <DeliveryNotes delivery={d} history={r.history} provider="dinero" canEdit={can.accounting} onConfirmFound={confirmFound} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mr-1 font-mono font-semibold text-foreground">{formatDkk(r.total)}</span>
                        {can.accounting && !empty ? (
                          <DeliveryActions
                            name={name}
                            date={r.date}
                            delivery={d}
                            provider="dinero"
                            canEdit={can.accounting}
                            disabled={status !== "active"}
                            onToast={onToast}
                            onBilag={() => (d?.id && d.reference && d.stage ? api.dinero.downloadDeliveryBilag(d.id, d.reference) : api.dinero.downloadZReportBilag(r.id, r.zNumber))}
                            onResolve={async (entryDate) => {
                              const { data } = await api.dinero.resolvePeriod(r.id, entryDate);
                              done(data.bookedAt ? t("{name} was booked in Dinero as voucher {number}.", { name, number: data.voucherNumber ?? "" }) : t("{name} was sent to Dinero as a draft.", { name }));
                            }}
                            onReverse={(id, reason, confirmUnknown) => reverse(name, id, reason, confirmUnknown)}
                            onDeleteDraft={(id, reason) => deleteDraft(name, id, reason)}
                          />
                        ) : null}
                        {can.accounting && d?.status === "unknown" ? (
                          <Button size="sm" variant="secondary" onClick={() => setUnsure({ kind: "z", report: r })} aria-label={t("{name} is in Dinero", { name })}>
                            {t("It is in Dinero")}
                          </Button>
                        ) : null}
                        {can.accounting && !finished && !empty ? (
                          <Button
                            size="sm"
                            variant={d ? "secondary" : "primary"}
                            disabled={status !== "active" || !overview.mapping}
                            aria-label={t("Send {name} to Dinero", { name })}
                            onClick={() => setSending(r)}
                          >
                            {d ? t("Send again") : t("Send")}
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {reports && reports.pagination.totalPages > 1 ? (
              <div className="border-t border-border px-5 py-3">
                <Pagination {...reports.pagination} onPageChange={setPage} />
              </div>
            ) : null}
          </div>
          {stockOn && days?.enabled ? (
            <div className="border-t border-border">
              <p className="px-5 pt-3.5 text-sm font-bold text-foreground">{t("Stock adjustments")}</p>
              <p className="px-5 pb-2 text-xs text-foreground-muted">{t("Waste, counts and corrections, one voucher per day once the day is over. Goods received are booked from the supplier's invoice.")}</p>
              {days.items.length === 0 ? (
                <p className="px-5 pb-3.5 text-xs text-foreground-muted">{t("No stock adjustments since stock bookkeeping was turned on.")}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {days.items.map((day) => {
                    const name = t("Stock adjustments of {date}", { date: formatDate(day.date) });
                    const d = day.delivery;
                    const open = !d || ["retry", "failed"].includes(d.status);
                    return (
                      <li key={day.date} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                        <div className="min-w-0 space-y-1">
                          <p className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-foreground">{name}</span>
                            <span className="text-foreground-muted">{t("{count} movements", { count: day.movements })}</span>
                            {d ? <DeliveryBadge delivery={d} provider="dinero" /> : <span className="text-foreground-muted">{t("Not sent")}</span>}
                          </p>
                          {day.problems.length && open ? <p className="text-error">{day.problems.map((p) => problemText(p, t, "dinero")).join(" ")}</p> : null}
                          {d?.error && d.status !== "sent" && d.status !== "blocked" ? <p className="break-words text-error">{d.error}</p> : null}
                          {unsureNote(d)}
                          <DeliveryNotes delivery={d} history={day.history} provider="dinero" canEdit={can.accounting} onConfirmFound={confirmFound} />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {can.accounting ? (
                            <DeliveryActions
                              name={name}
                              date={day.date}
                              delivery={d}
                              provider="dinero"
                              canEdit={can.accounting}
                              disabled={status !== "active"}
                              onToast={onToast}
                              onBilag={() => (d?.id && d.reference ? api.dinero.downloadDeliveryBilag(d.id, d.reference) : api.dinero.downloadDayBilag(day.date))}
                              onResolve={async (entryDate) => {
                                await api.dinero.resolveDayPeriod(day.date, entryDate);
                                done(t("{name} was sent to Dinero.", { name }));
                              }}
                              onReverse={(id, reason, confirmUnknown) => reverse(name, id, reason, confirmUnknown)}
                              onDeleteDraft={(id, reason) => deleteDraft(name, id, reason)}
                            />
                          ) : null}
                          {can.accounting && d?.status === "unknown" ? (
                            <>
                              <Button size="sm" variant="secondary" onClick={() => setUnsure({ kind: "day", day, resend: false })} aria-label={t("{name} is in Dinero", { name })}>
                                {t("It is in Dinero")}
                              </Button>
                              <Button size="sm" variant="secondary" disabled={status !== "active"} onClick={() => setUnsure({ kind: "day", day, resend: true })} aria-label={t("Send {name} to Dinero", { name })}>
                                {t("Send again")}
                              </Button>
                            </>
                          ) : null}
                          {can.accounting && open ? (
                            <Button
                              size="sm"
                              variant={d ? "secondary" : "primary"}
                              disabled={status !== "active" || day.problems.length > 0}
                              busy={sendingDay === day.date}
                              aria-label={t("Send {name} to Dinero", { name })}
                              onClick={() => void sendDay(day.date)}
                            >
                              {d ? t("Send again") : t("Send")}
                            </Button>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}
        </>
      ) : null}

      {mappingOpen ? (
        <DineroMappingDrawer
          overview={overview}
          onClose={() => setMappingOpen(false)}
          onSaved={(next) => {
            setOverview(next);
            setMappingOpen(false);
            onToast({ type: "success", message: t("The accounts are saved.") });
            void loadReports();
          }}
        />
      ) : null}
      {sending ? (
        <SendZReportDialog
          report={sending}
          companyName={connection?.companyName || ""}
          provider="dinero"
          bookingMode={overview.settings?.bookingMode ?? "draft"}
          onClose={() => setSending(null)}
          onDone={(toast) => {
            setSending(null);
            onToast(toast);
            refresh();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(unsure)}
        onClose={() => setUnsure(null)}
        onConfirm={() => unsure && void settleUnsure(unsure)}
        isBusy={busy === "confirm" || Boolean(sendingDay)}
        title={
          unsure?.kind === "day" && unsure.resend
            ? t("Send {name} again?", { name: t("Stock adjustments of {date}", { date: formatDate(unsure.day.date) }) })
            : t("Mark {name} as sent?", {
                name: unsure?.kind === "z" ? t("Z-report {number}", { number: unsure.report.zNumber }) : t("Stock adjustments of {date}", { date: formatDate(unsure?.day.date ?? "") }),
              })
        }
        description={
          unsure?.kind === "day" && unsure.resend
            ? t("Only do this if there is no voucher with the reference {reference} in Dinero. StarPay then makes it again.", { reference: unsure.day.delivery?.reference ?? "" })
            : t("Only do this if you found the voucher with the reference {reference} in Dinero. StarPay will then not send it again.", {
                reference: (unsure?.kind === "z" ? unsure.report.delivery?.reference : unsure?.day.delivery?.reference) ?? "",
              })
        }
        confirmLabel={unsure?.kind === "day" && unsure.resend ? "Send again" : "Mark as sent"}
      />
      <ConfirmDialog
        open={confirmDisconnect}
        onClose={() => setConfirmDisconnect(false)}
        onConfirm={() => void disconnect()}
        isBusy={busy === "disconnect"}
        destructive
        title={t("Disconnect Dinero?")}
        description={t("StarPay deletes its access and stops sending. Vouchers already sent stay in Dinero. You can also remove StarPay's access in your Visma account.")}
        confirmLabel="Disconnect"
      />
    </Section>
  );
}
