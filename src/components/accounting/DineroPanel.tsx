"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { usePermissions } from "@/context/AuthContext";
import { useT } from "@/i18n";
import { formatDate, formatDateTime, formatDkk, getErrorMessage } from "@/utils/format";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Pagination from "@/components/ui/Pagination";
import type { ToastMessage } from "@/components/ui/ToastBanner";
import { Badge, Button, CardSkeleton, EmptyState, Section } from "@/components/ui/primitives";
import type { AccountingZReport, AccountingZReportList, DineroOverview } from "@/types/api";
import DineroMappingDrawer from "./DineroMappingDrawer";
import SendZReportDialog from "./SendZReportDialog";
import { DeliveryStatus } from "./shared";

/**
 * Connection to Dinero: sign in at Visma, pick the company, choose accounts, and send Z-reports as draft vouchers.
 * Dinero cannot be searched for drafts, so a report whose arrival is uncertain waits for a person to look in Dinero.
 */
export default function DineroPanel({ onToast }: { onToast: (toast: ToastMessage) => void }) {
  const { t } = useT();
  const can = usePermissions();
  const [overview, setOverview] = useState<DineroOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reports, setReports] = useState<AccountingZReportList | null>(null);
  const [page, setPage] = useState(1);
  /** "connect" | "disconnect" | "confirm" | the id of the company being chosen. */
  const [busy, setBusy] = useState<string | number | null>(null);
  const [mappingOpen, setMappingOpen] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [sending, setSending] = useState<AccountingZReport | null>(null);
  const [marking, setMarking] = useState<AccountingZReport | null>(null);

  const status = overview?.connection?.status;
  const connected = status === "active" || status === "revoked";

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
  const loadReports = useCallback(
    () =>
      api.dinero
        .zReports({ page })
        .then((res) => setReports(res.data))
        .catch((err: unknown) => setLoadError(getErrorMessage(err, t("Z-reports could not be loaded.")))),
    [page, t]
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);
  useEffect(() => {
    if (connected) void loadReports();
  }, [connected, loadReports]);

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

  const markSent = async (report: AccountingZReport) => {
    setBusy("confirm");
    const name = t("Z-report {number}", { number: report.zNumber });
    try {
      await api.dinero.confirmSent(report.id);
      onToast({ type: "success", message: t("{name} is marked as sent.", { name }) });
    } catch (err: unknown) {
      onToast({ type: "error", message: `${name}: ${getErrorMessage(err, t("The change could not be saved."))}` });
    } finally {
      setBusy(null);
      setMarking(null);
      void loadReports();
    }
  };

  const description = t("Send each Z-report to Dinero as a draft voucher. Your accountant checks and books it there.");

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

          {loadError ? (
            <p role="alert" className="border-t border-border px-5 py-3 text-xs text-error">
              {loadError}
            </p>
          ) : null}
          {!reports ? (
            loadError ? null : (
              <div className="border-t border-border p-5">
                <CardSkeleton count={2} className="h-12" />
              </div>
            )
          ) : reports.items.length === 0 ? (
            <div className="border-t border-border">
              <EmptyState title={t("No Z-reports yet")} description={t("Close the day under Reports. The Z-report then appears here.")} />
            </div>
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {reports.items.map((r) => {
                const name = t("Z-report {number}", { number: r.zNumber });
                const d = r.delivery;
                // While sending, nothing to press: a send that never finishes becomes "unknown" after a few minutes.
                const done = d?.status === "sent" || d?.status === "sending";
                const unsure = d?.status === "unknown";
                const empty = r.problems.some((p) => p.code === "empty");
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs">
                    <div className="min-w-0 space-y-1">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-foreground">{name}</span>
                        <span className="text-foreground-muted">
                          {formatDate(r.date)} · {r.registerName || t("Portal")}
                        </span>
                        <DeliveryStatus report={r} />
                      </p>
                      {d?.error && d.status !== "sent" ? <p className="break-words text-error">{d.error}</p> : null}
                      {unsure && d.reference ? <p className="text-foreground-muted">{t("Look in Dinero for a voucher with the reference {reference}.", { reference: d.reference })}</p> : null}
                      {d?.status === "retry" && d.nextAttemptAt ? (
                        <p className="text-foreground-muted">{t("Next attempt after {time}", { time: formatDateTime(d.nextAttemptAt) })}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold text-foreground">{formatDkk(r.total)}</span>
                      {can.accounting && unsure ? (
                        <Button size="sm" variant="secondary" onClick={() => setMarking(r)} aria-label={t("{name} is in Dinero", { name })}>
                          {t("It is in Dinero")}
                        </Button>
                      ) : null}
                      {can.accounting && !done && !empty ? (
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
          onClose={() => setSending(null)}
          onDone={(toast) => {
            setSending(null);
            onToast(toast);
            void loadReports();
            void loadOverview(); // a refusal may mean that the connection stopped working
          }}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(marking)}
        onClose={() => setMarking(null)}
        onConfirm={() => marking && void markSent(marking)}
        isBusy={busy === "confirm"}
        title={t("Mark {name} as sent?", { name: t("Z-report {number}", { number: marking?.zNumber ?? "" }) })}
        description={t("Only do this if you found the voucher with the reference {reference} in Dinero. StarPay will then not send it again.", {
          reference: marking?.delivery?.reference ?? "",
        })}
        confirmLabel="Mark as sent"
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
