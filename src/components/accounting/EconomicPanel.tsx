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
import type { AccountingInventoryDay, AccountingZReport, AccountingZReportList, BookkeepingSettingsInput, EconomicOverview } from "@/types/api";
import BookkeepingSettingsCard from "./BookkeepingSettingsCard";
import DeliveryActions from "./DeliveryActions";
import EconomicMappingDrawer from "./EconomicMappingDrawer";
import SendZReportDialog from "./SendZReportDialog";
import ZReportTabs, { EMPTY_TAB, type ZReportTab } from "./ZReportTabs";
import { DeliveryBadge, DeliveryNotes, DeliveryStatus, problemText } from "./shared";

export { problemText } from "./shared";

/** Connection to e-conomic: connect, choose accounts and how vouchers are sent, and send Z-reports with their Bilag. */
export default function EconomicPanel({ onToast }: { onToast: (toast: ToastMessage) => void }) {
  const { t } = useT();
  const can = usePermissions();
  const [overview, setOverview] = useState<EconomicOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reports, setReports] = useState<AccountingZReportList | null>(null);
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<ZReportTab>("all");
  /** Only the latest request may fill the list: answers can arrive in another order than the tabs were pressed. */
  const latestRequest = useRef(0);
  const [busy, setBusy] = useState<"connect" | "disconnect" | null>(null);
  const [mappingOpen, setMappingOpen] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [sending, setSending] = useState<AccountingZReport | null>(null);
  const [days, setDays] = useState<{ enabled: boolean; items: AccountingInventoryDay[] } | null>(null);
  const [sendingDay, setSendingDay] = useState<string | null>(null);

  const status = overview?.connection?.status;
  const connected = status === "active" || status === "revoked";

  const loadOverview = useCallback(
    () =>
      api.accounting
        .overview()
        .then((res) => {
          setOverview(res.data);
          setLoadError(null);
        })
        .catch((err: unknown) => setLoadError(getErrorMessage(err, t("The e-conomic connection could not be loaded.")))),
    [t]
  );
  const loadReports = useCallback(() => {
    const request = ++latestRequest.current;
    return api.accounting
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

  const stockOn = Boolean(overview?.settings?.inventory);
  const loadDays = useCallback(
    () =>
      api.accounting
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

  const saveSettings = async (values: BookkeepingSettingsInput) => {
    try {
      const res = await api.accounting.saveSettings(values);
      setOverview(res.data);
      onToast({ type: "success", message: t("The settings are saved.") });
      void loadReports();
    } catch (err: unknown) {
      onToast({ type: "error", message: getErrorMessage(err, t("The settings could not be saved.")) });
    }
  };
  const reverse = async (name: string, deliveryId: string, reason: string) => {
    await api.accounting.reverse(deliveryId, reason);
    done(t("{name}: the voucher was reversed. Send it again with the right accounts.", { name }));
  };
  const deleteDraft = async (name: string, deliveryId: string, reason: string) => {
    const { data } = await api.accounting.deleteDraft(deliveryId, reason);
    if (data.resent) done(t("{name}: the draft was deleted and sent again as voucher {number}.", { name, number: data.resent.voucherNumber ?? "" }));
    else {
      onToast({ type: "error", message: t("{name}: the draft was deleted, but sending it again failed: {reason}", { name, reason: data.error ?? "" }) });
      refresh();
    }
  };
  const sendDay = async (date: string) => {
    setSendingDay(date);
    try {
      const { data } = await api.accounting.sendInventoryDay(date);
      done(t("Stock adjustments of {date} were sent to e-conomic as voucher {number}.", { date: formatDate(date), number: data.voucherNumber ?? "" }));
    } catch (err: unknown) {
      onToast({ type: "error", message: getErrorMessage(err, t("It could not be sent to e-conomic.")) });
      refresh();
    } finally {
      setSendingDay(null);
    }
  };

  // Back from e-conomic: say how it went, once, and take the result out of the address.
  useEffect(() => {
    const url = new URL(window.location.href);
    const outcome = url.searchParams.get("economic");
    if (!outcome) return;
    url.searchParams.delete("economic");
    window.history.replaceState(window.history.state, "", url);
    if (outcome === "connected") onToast({ type: "success", message: t("e-conomic is connected. Now choose which accounts to book on.") });
    else if (outcome === "signin") onToast({ type: "error", message: t("You were signed out while connecting e-conomic. Try again.") });
    else onToast({ type: "error", message: t("e-conomic was not connected. Try again.") });
  }, [onToast, t]);

  const connect = async () => {
    setBusy("connect");
    try {
      const res = await api.accounting.connect();
      window.location.assign(res.data.url);
    } catch (err: unknown) {
      onToast({ type: "error", message: getErrorMessage(err, t("e-conomic was not connected. Try again.")) });
      setBusy(null);
    }
  };

  const disconnect = async () => {
    setBusy("disconnect");
    try {
      const res = await api.accounting.disconnect();
      setOverview(res.data);
      setConfirmDisconnect(false);
      onToast({ type: "success", message: t("e-conomic is disconnected.") });
    } catch (err: unknown) {
      onToast({ type: "error", message: getErrorMessage(err, t("e-conomic could not be disconnected.")) });
    } finally {
      setBusy(null);
    }
  };

  const description = t("Send each Z-report to e-conomic as a voucher with its Bilag. Your accountant checks and books it there, or StarPay books it for you.");

  if (!overview) {
    return (
      <Section title="e-conomic" description={description}>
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

  // Dinero is connected: Z-reports go to one bookkeeping system at a time, so this one stays out of the way.
  if (overview.otherProvider) return null;

  const { connection } = overview;

  return (
    <Section
      title="e-conomic"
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
          <Button onClick={() => void connect()} busy={busy === "connect"}>
            {t("Connect e-conomic")}
          </Button>
        ) : null
      }
    >
      {!overview.configured ? (
        <p className="px-5 pb-5 text-xs text-foreground-muted">{t("e-conomic is not set up on this StarPay server yet.")}</p>
      ) : !connected ? (
        <p className="px-5 pb-5 text-xs text-foreground-muted">
          {can.accountingConnect
            ? t("You sign in at e-conomic and give StarPay access. Nothing is sent until you press Send.")
            : t("Only the owner or an administrator can connect e-conomic.")}
        </p>
      ) : null}

      {connected && connection ? (
        <>
          <div className="space-y-2 border-t border-border px-5 py-3.5 text-xs">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-foreground">{connection.companyName || t("Unnamed company")}</span>
              <span className="text-foreground-muted">{t("Agreement {number}", { number: connection.agreementNumber })}</span>
              {status === "active" ? <Badge tone="success">{t("Connected")}</Badge> : <Badge tone="error">{t("Not working")}</Badge>}
            </p>
            {status === "revoked" ? (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-error/30 bg-error-subtle px-3 py-2 text-error-foreground">
                {t("StarPay keeps checking the connection for a week. If you removed the access in e-conomic, connect again.")}
                {can.accountingConnect && overview.configured ? (
                  <Button size="sm" onClick={() => void connect()} busy={busy === "connect"}>
                    {t("Connect again")}
                  </Button>
                ) : null}
              </div>
            ) : null}
            {connection.cvrMatches === false ? (
              <p role="alert" className="rounded-xl border border-warning/40 bg-warning-subtle px-3 py-2 text-warning-foreground">
                {t("This e-conomic agreement has a different CVR number than your StarPay account. Check that it is the right company before you send anything.")}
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
              providerLabel="e-conomic"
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
          <ZReportTabs idPrefix="economic-reports" value={tab} counts={reports?.counts} onChange={chooseTab} />
          <div id="economic-reports-panel" role="tabpanel" aria-labelledby={`economic-reports-tab-${tab}`} key={tab}>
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
                  const sent = r.delivery?.status === "sent" || r.delivery?.status === "sending" || r.delivery?.status === "blocked";
                  const empty = r.problems.some((p) => p.code === "empty");
                  return (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                      <div className="min-w-0 space-y-1">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-foreground">{name}</span>
                          <span className="text-foreground-muted">
                            {formatDate(r.date)} · {r.registerName || t("Portal")}
                          </span>
                          <DeliveryStatus report={r} provider="economic" />
                        </p>
                        {r.delivery?.error && r.delivery.status !== "sent" && r.delivery.status !== "blocked" ? <p className="break-words text-error">{r.delivery.error}</p> : null}
                        {r.delivery?.status === "retry" && r.delivery.nextAttemptAt ? (
                          <p className="text-foreground-muted">{t("Next attempt after {time}", { time: formatDateTime(r.delivery.nextAttemptAt) })}</p>
                        ) : null}
                        <DeliveryNotes delivery={r.delivery} history={r.history} provider="economic" />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mr-1 font-mono font-semibold text-foreground">{formatDkk(r.total)}</span>
                        {can.accounting && !empty ? (
                          <DeliveryActions
                            name={name}
                            date={r.date}
                            delivery={r.delivery}
                            canEdit={can.accounting}
                            disabled={status !== "active"}
                            onToast={onToast}
                            onBilag={() =>
                              r.delivery?.id && r.delivery.reference && r.delivery.stage
                                ? api.accounting.downloadDeliveryBilag(r.delivery.id, r.delivery.reference)
                                : api.accounting.downloadZReportBilag(r.id, r.zNumber)
                            }
                            onResolve={async (entryDate) => {
                              const { data } = await api.accounting.resolvePeriod(r.id, entryDate);
                              done(t("{name} was sent to e-conomic as voucher {number}.", { name, number: data.voucherNumber ?? "" }));
                            }}
                            onReverse={(id, reason) => reverse(name, id, reason)}
                            onDeleteDraft={(id, reason) => deleteDraft(name, id, reason)}
                          />
                        ) : null}
                        {can.accounting && !sent && !empty ? (
                          <Button
                            size="sm"
                            variant={r.delivery ? "secondary" : "primary"}
                            disabled={status !== "active" || !overview.mapping}
                            aria-label={t("Send {name} to e-conomic", { name })}
                            onClick={() => setSending(r)}
                          >
                            {r.delivery ? t("Send again") : t("Send")}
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
                    const open = !day.delivery || ["retry", "failed"].includes(day.delivery.status);
                    return (
                      <li key={day.date} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                        <div className="min-w-0 space-y-1">
                          <p className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-foreground">{name}</span>
                            <span className="text-foreground-muted">{t("{count} movements", { count: day.movements })}</span>
                            {day.delivery ? <DeliveryBadge delivery={day.delivery} provider="economic" /> : <span className="text-foreground-muted">{t("Not sent")}</span>}
                          </p>
                          {day.problems.length && open ? <p className="text-error">{day.problems.map((p) => problemText(p, t)).join(" ")}</p> : null}
                          {day.delivery?.error && day.delivery.status !== "sent" && day.delivery.status !== "blocked" ? <p className="break-words text-error">{day.delivery.error}</p> : null}
                          <DeliveryNotes delivery={day.delivery} history={day.history} provider="economic" />
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {can.accounting ? (
                            <DeliveryActions
                              name={name}
                              date={day.date}
                              delivery={day.delivery}
                              canEdit={can.accounting}
                              disabled={status !== "active"}
                              onToast={onToast}
                              onBilag={() =>
                                day.delivery?.id && day.delivery.reference ? api.accounting.downloadDeliveryBilag(day.delivery.id, day.delivery.reference) : api.accounting.downloadDayBilag(day.date)
                              }
                              onResolve={async (entryDate) => {
                                const { data } = await api.accounting.resolveDayPeriod(day.date, entryDate);
                                done(t("Stock adjustments of {date} were sent to e-conomic as voucher {number}.", { date: formatDate(day.date), number: data.voucherNumber ?? "" }));
                              }}
                              onReverse={(id, reason) => reverse(name, id, reason)}
                              onDeleteDraft={(id, reason) => deleteDraft(name, id, reason)}
                            />
                          ) : null}
                          {can.accounting && open ? (
                            <Button
                              size="sm"
                              variant={day.delivery ? "secondary" : "primary"}
                              disabled={status !== "active" || day.problems.length > 0}
                              busy={sendingDay === day.date}
                              aria-label={t("Send {name} to e-conomic", { name })}
                              onClick={() => void sendDay(day.date)}
                            >
                              {day.delivery ? t("Send again") : t("Send")}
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
        <EconomicMappingDrawer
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
        open={confirmDisconnect}
        onClose={() => setConfirmDisconnect(false)}
        onConfirm={() => void disconnect()}
        isBusy={busy === "disconnect"}
        destructive
        title={t("Disconnect e-conomic?")}
        description={t("StarPay deletes its access and stops sending. Vouchers already sent stay in e-conomic. You can also remove the StarPay app inside e-conomic.")}
        confirmLabel="Disconnect"
      />
    </Section>
  );
}
