"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { usePermissions } from "@/context/AuthContext";
import { useT, type Translate } from "@/i18n";
import { formatDate, formatDateTime, formatDkk, getErrorMessage } from "@/utils/format";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Pagination from "@/components/ui/Pagination";
import type { ToastMessage } from "@/components/ui/ToastBanner";
import { Badge, Button, CardSkeleton, EmptyState, Section } from "@/components/ui/primitives";
import type { AccountingProblem, AccountingZReport, AccountingZReportList, EconomicOverview } from "@/types/api";
import EconomicMappingDrawer from "./EconomicMappingDrawer";
import SendZReportDialog from "./SendZReportDialog";

export function problemText(p: AccountingProblem, t: Translate): string {
  switch (p.code) {
    case "journal":
      return t("Choose a journal.");
    case "vat":
      return t("Choose an account for sales with {rate}% VAT.", { rate: (p.rateBps ?? 0) / 100 });
    case "payment":
      return t("Choose an account for the payment method {name}.", { name: p.name || p.paymentCode });
    case "rounding":
      return t("Choose an account for cash rounding.");
    case "empty":
      return t("No sales to book.");
    default:
      return t("Sales and payments do not add up. Contact StarPay support.");
  }
}

function DeliveryStatus({ report }: { report: AccountingZReport }) {
  const { t } = useT();
  const d = report.delivery;
  if (!d) return report.problems.some((p) => p.code === "empty") ? <Badge>{t("No sales to book.")}</Badge> : <Badge>{t("Not sent")}</Badge>;
  if (d.status === "sent") {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <Badge tone="success">{t("Sent")}</Badge>
        {d.voucherNumber ? <span className="text-foreground-muted">{t("Voucher {number}", { number: d.voucherNumber })}</span> : null}
      </span>
    );
  }
  if (d.status === "failed") return <Badge tone="error">{t("Failed")}</Badge>;
  if (d.status === "retry") return <Badge tone="warning">{t("Trying again automatically")}</Badge>;
  return <Badge tone="info">{t("Sending...")}</Badge>;
}

/** Connection to e-conomic: connect, choose accounts, and send Z-reports as draft vouchers. */
export default function EconomicPanel({ onToast }: { onToast: (toast: ToastMessage) => void }) {
  const { t } = useT();
  const can = usePermissions();
  const [overview, setOverview] = useState<EconomicOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reports, setReports] = useState<AccountingZReportList | null>(null);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<"connect" | "disconnect" | null>(null);
  const [mappingOpen, setMappingOpen] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [sending, setSending] = useState<AccountingZReport | null>(null);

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
  const loadReports = useCallback(
    () =>
      api.accounting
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

  const description = t("Send each Z-report to e-conomic as a draft voucher. Your accountant checks and books it there.");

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
                const sent = r.delivery?.status === "sent" || r.delivery?.status === "sending";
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
                      {r.delivery?.error && r.delivery.status !== "sent" ? <p className="break-words text-error">{r.delivery.error}</p> : null}
                      {r.delivery?.status === "retry" && r.delivery.nextAttemptAt ? (
                        <p className="text-foreground-muted">{t("Next attempt after {time}", { time: formatDateTime(r.delivery.nextAttemptAt) })}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-semibold text-foreground">{formatDkk(r.total)}</span>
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
