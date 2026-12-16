"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import Pagination from "@/components/ui/Pagination";
import { formatDateTime, formatDkk, getErrorMessage, prettyJson } from "@/utils/format";
import type {
  SkatAuditLog,
  SkatChainResult,
  SkatJournalEvent,
  SkatList,
  SkatTransaction,
  SkatTransactionDetail,
  SkatVerifyResult,
  SkatZReport,
} from "@/types/skat-api";
import { useT } from "@/i18n";

const PAGE_SIZE = 25;

type Page =
  | ({ view: "transactions" } & SkatList<SkatTransaction>)
  | ({ view: "events" } & SkatList<SkatJournalEvent>)
  | ({ view: "zReports" } & SkatList<SkatZReport>)
  | ({ view: "audit" } & SkatList<SkatAuditLog>);
type View = Page["view"];

async function loadPage(view: View, page: number): Promise<Page> {
  const params = { page, limit: PAGE_SIZE };
  switch (view) {
    case "transactions":
      return { view, ...(await api.skat.transactions(params)).data };
    case "events":
      return { view, ...(await api.skat.journalEvents(params)).data };
    case "zReports":
      return { view, ...(await api.skat.zReports(params)).data };
    case "audit":
      return { view, ...(await api.skat.auditLogs(params)).data };
  }
}

const CHAIN_PROBLEMS = {
  SEQUENCE_GAP: "a record is missing before it",
  CHAIN_BROKEN: "it does not continue from the previous record",
  INVALID_SIGNATURE: "its signature does not match its content",
} as const;

const head = "border-b border-border bg-background-subtle text-[11px] font-bold uppercase text-foreground-muted";
const cell = "p-3.5";

/** Records signed on the tills (SKAT tables): receipts, journal events, Z-reports, certificates and alerts. */
export default function SkatRecords() {
  const { t } = useT();
  const [view, setView] = useState<View>("transactions");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SkatTransactionDetail | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<SkatVerifyResult | null>(null);

  useEffect(() => {
    let active = true;
    loadPage(view, page)
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(getErrorMessage(err, t("Failed to load the till records.")));
      });
    return () => {
      active = false;
    };
  }, [view, page, t]);

  useEffect(() => {
    if (!openId) return;
    let active = true;
    api.skat
      .transaction(openId)
      .then((res) => {
        if (active) setDetail(res.data);
      })
      .catch((err: unknown) => {
        if (active) setError(getErrorMessage(err, t("Failed to load the till records.")));
      });
    return () => {
      active = false;
    };
  }, [openId, t]);

  const changeView = (next: View) => {
    setView(next);
    setPage(1);
    setOpenId(null);
  };

  const handleVerify = async () => {
    setVerifying(true);
    try {
      setVerifyResult((await api.skat.verify()).data);
      setError(null);
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("The signatures could not be checked.")));
    } finally {
      setVerifying(false);
    }
  };

  const describeChain = (label: string, chain: SkatChainResult) =>
    chain.brokenAt
      ? t("{label}: problem at {number}, {problem}", {
          label,
          number: chain.brokenAt.number,
          problem: t(CHAIN_PROBLEMS[chain.brokenAt.reason]),
        })
      : t("{label}: {checked} verified", { label, checked: chain.checked });

  const current = data?.view === view ? data : null;
  const registerOf = (row: { registerPrefix: string | null; registerName: string | null }) =>
    [row.registerPrefix, row.registerName].filter(Boolean).join(" · ") || "—";

  return (
    <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
      <div className="p-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-foreground">{t("Signed till records")}</h3>
          <p className="text-[11px] text-foreground-muted">
            {t("Receipts, events and Z-reports signed on each register. They can never be changed or deleted.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying}
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
          >
            {verifying ? t("Checking signatures…") : t("Check signatures")}
          </button>
          <select
            aria-label={t("Record type")}
            value={view}
            onChange={(e) => changeView(e.target.value as View)}
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold"
          >
            <option value="transactions">{t("Receipts")}</option>
            <option value="events">{t("Journal events")}</option>
            <option value="zReports">{t("Z-reports")}</option>
            <option value="audit">{t("Certificates and alerts")}</option>
          </select>
        </div>
      </div>

      {error && (
        <div role="alert" className="border-b border-border bg-error-subtle px-5 py-3 text-xs text-error-foreground">
          {error}
        </div>
      )}

      {verifyResult && (
        <div
          role="status"
          className={`border-b border-border px-5 py-3 text-xs ${
            verifyResult.valid ? "bg-success-subtle text-success-foreground" : "bg-error-subtle text-error-foreground"
          }`}
        >
          <div className="font-bold">
            {verifyResult.registers.length === 0
              ? t("No register has sent signed records yet.")
              : verifyResult.valid
                ? t("All signatures and chains are intact")
                : t("Problems found in the signed records")}
          </div>
          <ul className="mt-1 space-y-0.5">
            {verifyResult.registers.map((r) => (
              <li key={r.deviceId}>
                <strong>{registerOf(r)}</strong>:{" "}
                {[
                  describeChain(t("Receipts"), r.transactions),
                  describeChain(t("Journal events"), r.events),
                  describeChain(t("Z-reports"), r.zReports),
                ].join(" • ")}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!current ? (
        !error && <div className="p-8 text-center text-xs text-foreground-muted">{t("Loading...")}</div>
      ) : current.items.length === 0 ? (
        <div className="p-8 text-center text-xs text-foreground-muted">{t("No records from the tills yet.")}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            {current.view === "transactions" && (
              <>
                <thead>
                  <tr className={head}>
                    <th className={cell}>{t("Receipt")}</th>
                    <th className={cell}>{t("Time")}</th>
                    <th className={cell}>{t("Register")}</th>
                    <th className={cell}>{t("Type")}</th>
                    <th className={`${cell} text-right`}>{t("VAT")}</th>
                    <th className={`${cell} text-right`}>{t("Total")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {current.items.map((tx) => {
                    const open = openId === tx.id;
                    return (
                      <React.Fragment key={tx.id}>
                        <tr className="hover:bg-background-subtle">
                          <td className={cell}>
                            <button
                              type="button"
                              aria-expanded={open}
                              onClick={() => setOpenId(open ? null : tx.id)}
                              className="font-mono font-bold text-accent hover:underline"
                            >
                              {tx.receiptNumber}
                            </button>
                          </td>
                          <td className={`${cell} text-foreground-muted`}>{formatDateTime(tx.ecrTransactionAt)}</td>
                          <td className={cell}>{registerOf(tx)}</td>
                          <td className={`${cell} font-mono`}>{tx.transactionType}</td>
                          <td className={`${cell} text-right font-mono`}>{formatDkk(Number(tx.totalVatAmount))}</td>
                          <td className={`${cell} text-right font-mono font-bold`}>{formatDkk(Number(tx.totalGrossAmount))}</td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={6} className="bg-background-subtle p-4">
                              {detail?.id === tx.id ? <ReceiptDetail receipt={detail} /> : t("Loading...")}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </>
            )}

            {current.view === "events" && (
              <>
                <thead>
                  <tr className={head}>
                    <th className={cell}>{t("Number")}</th>
                    <th className={cell}>{t("Time")}</th>
                    <th className={cell}>{t("Register")}</th>
                    <th className={cell}>{t("Event")}</th>
                    <th className={cell}>{t("Details")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {current.items.map((ev) => (
                    <tr key={ev.id} className="align-top hover:bg-background-subtle">
                      <td className={`${cell} font-mono font-bold`}>{ev.eventNumberFormatted}</td>
                      <td className={`${cell} text-foreground-muted`}>{formatDateTime(ev.ecrEventAt)}</td>
                      <td className={cell}>{registerOf(ev)}</td>
                      <td className={`${cell} font-mono`}>{ev.eventType}</td>
                      <td className={cell}>
                        <Json value={ev.eventPayload} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </>
            )}

            {current.view === "zReports" && (
              <>
                <thead>
                  <tr className={head}>
                    <th className={cell}>{t("Number")}</th>
                    <th className={cell}>{t("Closed")}</th>
                    <th className={cell}>{t("Register")}</th>
                    <th className={`${cell} text-right`}>{t("Receipts")}</th>
                    <th className={`${cell} text-right`}>{t("VAT")}</th>
                    <th className={`${cell} text-right`}>{t("Sales")}</th>
                    <th className={`${cell} text-right`}>{t("Returns")}</th>
                    <th className={`${cell} text-right`}>{t("Grand total sales")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {current.items.map((z) => (
                    <tr key={z.id} className="hover:bg-background-subtle">
                      <td className={`${cell} font-mono font-bold`}>{z.zReportFormatted}</td>
                      <td className={`${cell} text-foreground-muted`}>{formatDateTime(z.ecrGeneratedAt)}</td>
                      <td className={cell}>{registerOf(z)}</td>
                      <td className={`${cell} text-right font-mono`}>{z.transactionCount}</td>
                      <td className={`${cell} text-right font-mono`}>{formatDkk(Number(z.periodVatSales))}</td>
                      <td className={`${cell} text-right font-mono`}>{formatDkk(Number(z.periodGrossSales))}</td>
                      <td className={`${cell} text-right font-mono`}>{formatDkk(Number(z.periodGrossReturns))}</td>
                      <td className={`${cell} text-right font-mono font-bold`}>{formatDkk(Number(z.grandTotalGrossSales))}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            )}

            {current.view === "audit" && (
              <>
                <thead>
                  <tr className={head}>
                    <th className={cell}>{t("Time")}</th>
                    <th className={cell}>{t("Category")}</th>
                    <th className={cell}>{t("Register")}</th>
                    <th className={cell}>{t("Details")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {current.items.map((log) => (
                    <tr key={log.id} className="align-top hover:bg-background-subtle">
                      <td className={`${cell} text-foreground-muted`}>{formatDateTime(log.recordedAt)}</td>
                      <td className={cell}>
                        <span
                          className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                            log.auditCategory === "SIGNATURE_CHAIN_GAP_ALERT"
                              ? "bg-error-subtle text-error-foreground"
                              : "bg-accent-subtle text-accent"
                          }`}
                        >
                          {log.auditCategory}
                        </span>
                      </td>
                      <td className={cell}>{registerOf(log)}</td>
                      <td className={cell}>
                        <Json
                          value={{
                            ...(log.certificateSerialNumber && {
                              certificateSerialNumber: log.certificateSerialNumber,
                              validTo: log.certificateValidTo,
                            }),
                            ...(log.merchantCvr && { cvr: log.merchantCvr, companyName: log.merchantCompanyName }),
                            ...log.auditDetails,
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </>
            )}
          </table>
        </div>
      )}

      {current && current.pagination.totalPages > 1 && (
        <div className="border-t border-border p-4">
          <Pagination
            page={current.pagination.page}
            totalPages={current.pagination.totalPages}
            total={current.pagination.total}
            limit={current.pagination.limit}
            onPageChange={setPage}
          />
        </div>
      )}
    </div>
  );
}

function Json({ value }: { value: object }) {
  return (
    <pre className="max-h-40 max-w-xl overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] text-foreground-muted">
      {prettyJson(value)}
    </pre>
  );
}

function ReceiptDetail({ receipt }: { receipt: SkatTransactionDetail }) {
  const { t } = useT();
  return (
    <div className="space-y-3">
      <ul className="space-y-1">
        {receipt.lines.map((line) => (
          <li key={line.id} className="flex justify-between gap-4">
            <span>
              {Number(line.quantity)} × {line.productName}{" "}
              <span className="font-mono text-foreground-muted">
                ({line.productCode}, {t("VAT")} {Number(line.vatRate)}%)
              </span>
            </span>
            <span className="font-mono">{formatDkk(Number(line.lineGrossAmount))}</span>
          </li>
        ))}
      </ul>
      <ul className="space-y-1 border-t border-border pt-3">
        {receipt.payments.map((payment) => (
          <li key={payment.id} className="flex justify-between gap-4">
            <span>
              {payment.paymentMethodCode}
              {Number(payment.changeAmount) !== 0 && (
                <span className="text-foreground-muted">
                  {" "}
                  {t("(received {tendered}, change {change})", {
                    tendered: formatDkk(Number(payment.tenderedAmount)),
                    change: formatDkk(Number(payment.changeAmount)),
                  })}
                </span>
              )}
            </span>
            <span className="font-mono">{formatDkk(Number(payment.amount))}</span>
          </li>
        ))}
      </ul>
      <dl className="space-y-1 border-t border-border pt-3 font-mono text-[11px] text-foreground-muted">
        {[
          [t("Signature"), receipt.signature],
          [t("Previous signature"), receipt.previousSignature],
          [t("Certificate"), `${receipt.certificateSerialNumber} (${receipt.signatureAlgorithm})`],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="inline font-sans font-semibold">{label}: </dt>
            <dd className="inline break-all">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
