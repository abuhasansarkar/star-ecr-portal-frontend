"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api, createClientTransactionId } from "@/lib/api";
import { downloadCsv, formatDateTime, formatDkk, getErrorMessage, parseMoneyInput, roundToCash } from "@/utils/format";
import { printHtml } from "@/utils/print";
import { useAuth } from "@/hooks";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import type {
  Branch,
  CashDrawerShift,
  PaymentMethod,
  PosRegister,
  PosStaffAccount,
  PosTransaction,
  Product,
  TransactionListResponse,
} from "@/types/api";

export default function PaymentsPage() {
  const { user } = useAuth();
  // Live sales are blocked by the API until company (CVR) ownership is verified; training stays open.
  const cvrVerified = Boolean(user?.cvrVerifiedAt);
  const [txResponse, setTxResponse] = useState<TransactionListResponse | null>(null);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [shifts, setShifts] = useState<CashDrawerShift[]>([]);
  const [staff, setStaff] = useState<PosStaffAccount[]>([]);
  const [registers, setRegisters] = useState<PosRegister[]>([]);

  const [statusFilter, setStatusFilter] = useState<"" | "completed" | "partially_refunded" | "refunded" | "voided">("");
  const [branchFilter, setBranchFilter] = useState("");
  const [trainingFilter, setTrainingFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Receipt detail & refund
  const [detailTx, setDetailTx] = useState<PosTransaction | null>(null);
  const [refundReason, setRefundReason] = useState("Customer return");
  const [refundBusy, setRefundBusy] = useState(false);
  // Partial refund: units to return per original line id, and how the money goes back ("" = as paid).
  const [refundQty, setRefundQty] = useState<Record<string, string>>({});
  const [refundMethodCode, setRefundMethodCode] = useState("");
  const [receiptEmail, setReceiptEmail] = useState("");
  const [receiptPrinting, setReceiptPrinting] = useState(false);
  const [receiptEmailing, setReceiptEmailing] = useState(false);

  // New POS Sale Simulator
  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [saleLines, setSaleLines] = useState<{ productId: string; quantity: number }[]>([]);
  const [salePaymentCode, setSalePaymentCode] = useState("CASH");
  const [saleTenderAmount, setSaleTenderAmount] = useState("100.00");
  const [saleBranchId, setSaleBranchId] = useState("");
  const [saleShiftId, setSaleShiftId] = useState("");
  const [saleStaffId, setSaleStaffId] = useState("");
  const [saleDeviceId, setSaleDeviceId] = useState("");
  const [saleCustomerRef, setSaleCustomerRef] = useState("");
  const [saleTraining, setSaleTraining] = useState(false);
  const [creatingSale, setCreatingSale] = useState(false);
  // Idempotency key for the sale being composed. Kept across retries so a timed-out submit that
  // actually reached the server is never recorded twice; replaced only after a sale succeeds.
  const [saleClientTxId, setSaleClientTxId] = useState("");

  // Payment Method Drawer
  const [pmModalOpen, setPmModalOpen] = useState(false);
  const [pmEditing, setPmEditing] = useState<PaymentMethod | null>(null);
  const [pmCode, setPmCode] = useState("");
  const [pmDesc, setPmDesc] = useState("");
  const [pmDigital, setPmDigital] = useState(true);
  const [pmActive, setPmActive] = useState(true);
  const [savingPm, setSavingPm] = useState(false);

  const loadMeta = useCallback(async () => {
    try {
      const [pmRes, brRes, prodRes, shRes, stRes, regRes] = await Promise.all([
        api.paymentMethods.list(),
        api.branches.list(),
        api.products.list({ limit: 100 }),
        api.shifts.list(),
        api.staff.list(),
        api.registers.syncStatus(),
      ]);
      setMethods(pmRes.data || []);
      setBranches(brRes.data || []);
      setProducts(prodRes.data?.items || []);
      setShifts(shRes.data || []);
      setStaff(stRes.data || []);
      setRegisters(regRes.data?.registers || []);

      if (brRes.data?.[0]?.id) setSaleBranchId((prev) => prev || brRes.data[0].id);
      if (prodRes.data?.items?.[0]?.id) {
        setSaleLines((prev) =>
          prev.length > 0 ? prev : [{ productId: prodRes.data.items[0].id, quantity: 1 }]
        );
      }
    } catch {
      // handled in primary fetch
    }
  }, []);

  const loadTransactions = useCallback(async () => {
    try {
      const res = await api.transactions.list({
        branchId: branchFilter || undefined,
        status: statusFilter || undefined,
        isTraining: trainingFilter || undefined,
        page,
        limit: 50,
      });
      setTxResponse(res.data);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to load transactions.") });
    } finally {
      setLoading(false);
    }
  }, [branchFilter, statusFilter, trainingFilter, page]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.paymentMethods.list(),
      api.branches.list(),
      api.products.list({ limit: 100 }),
      api.shifts.list(),
      api.staff.list(),
      api.registers.syncStatus(),
    ])
      .then(([pmRes, brRes, prodRes, shRes, stRes, regRes]) => {
        if (!active) return;
        setMethods(pmRes.data || []);
        setBranches(brRes.data || []);
        setProducts(prodRes.data?.items || []);
        setShifts(shRes.data || []);
        setStaff(stRes.data || []);
        setRegisters(regRes.data?.registers || []);
        if (brRes.data?.[0]?.id) setSaleBranchId((prev) => prev || brRes.data[0].id);
        if (prodRes.data?.items?.[0]?.id) {
          setSaleLines((prev) =>
            prev.length > 0 ? prev : [{ productId: prodRes.data.items[0].id, quantity: 1 }]
          );
        }
      })
      .catch(() => {
        // handled in primary fetch
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    api.transactions
      .list({
        branchId: branchFilter || undefined,
        status: statusFilter || undefined,
        isTraining: trainingFilter || undefined,
        page,
        limit: 50,
      })
      .then((res) => {
        if (active) setTxResponse(res.data);
      })
      .catch((err: unknown) => {
        if (active) {
          setToast({ type: "error", message: getErrorMessage(err, "Failed to load transactions.") });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [branchFilter, statusFilter, trainingFilter, page]);

  const openReceipt = async (txId: string) => {
    try {
      const res = await api.transactions.get(txId);
      setDetailTx(res.data);
      setRefundQty({});
      setRefundMethodCode("");
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to load receipt details.") });
    }
  };

  const handlePrintReceipt = async () => {
    if (!detailTx) return;
    setReceiptPrinting(true);
    try {
      await printHtml(await api.transactions.receiptHtml(detailTx.id), `Receipt ${detailTx.receiptNumber}`);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Could not print the receipt.") });
    } finally {
      setReceiptPrinting(false);
    }
  };

  const handleEmailReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailTx) return;
    const email = receiptEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setToast({ type: "error", message: "Enter a valid email address for the customer." });
      return;
    }
    setReceiptEmailing(true);
    try {
      const res = await api.transactions.emailReceipt(detailTx.id, email);
      setToast(
        res.data.delivered
          ? { type: "success", message: `Receipt #${detailTx.receiptNumber} emailed to ${email}.` }
          : { type: "info", message: "Email is not configured on the server, so the receipt was not sent." }
      );
      if (res.data.delivered) setReceiptEmail("");
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Could not email the receipt.") });
    } finally {
      setReceiptEmailing(false);
    }
  };

  const refundSelection = (detailTx?.lines || [])
    .map((l) => ({ line: l, quantity: parseMoneyInput(refundQty[l.id] ?? "") }))
    .filter((s): s is { line: (typeof s)["line"]; quantity: number } => s.quantity !== null && s.quantity > 0);
  const refundEstimate = refundSelection.reduce(
    (sum, s) => sum + (s.line.quantity ? (s.line.lineGrossAmount * s.quantity) / s.line.quantity : 0),
    0
  );

  /** whole = true refunds everything still refundable; otherwise only the selected units. */
  const handleRefund = async (whole: boolean) => {
    if (!detailTx) return;
    if (!whole) {
      if (refundSelection.length === 0) {
        setToast({ type: "error", message: "Enter how many units of each item the customer returns." });
        return;
      }
      const over = refundSelection.find((s) => s.quantity > (s.line.refundableQuantity ?? s.line.quantity));
      if (over) {
        setToast({ type: "error", message: `Only ${over.line.refundableQuantity ?? over.line.quantity} of ${over.line.productName} can be refunded.` });
        return;
      }
    }
    setRefundBusy(true);
    try {
      const res = await api.transactions.refund(detailTx.id, {
        reason: refundReason.trim() || undefined,
        lines: whole ? undefined : refundSelection.map((s) => ({ lineId: s.line.id, quantity: s.quantity })),
        refundPaymentMethodCode: refundMethodCode || undefined,
      });
      setToast({
        type: "success",
        message: `Created refund receipt #${res.data.receiptNumber} (${formatDkk(res.data.amountDue)}).`,
      });
      setDetailTx(null);
      await loadTransactions();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Refund failed.") });
    } finally {
      setRefundBusy(false);
    }
  };

  const saleEstimatedTotal = saleLines.reduce((sum, line) => {
    const prod = products.find((p) => p.id === line.productId);
    return sum + (prod ? prod.grossPrice * line.quantity : 0);
  }, 0);
  const selectedSaleMethod = methods.find((m) => m.code === salePaymentCode);
  const saleIsCash = Boolean(selectedSaleMethod && !selectedSaleMethod.isDigital);
  // Danish rule: all-cash sales are rounded to the nearest 0.50 DKK.
  const saleEstimatedDue = saleIsCash ? roundToCash(saleEstimatedTotal) : saleEstimatedTotal;

  const openSaleModal = () => {
    setSaleTenderAmount(Math.max(10, Math.ceil(saleEstimatedTotal)).toFixed(2));
    setSaleClientTxId(createClientTransactionId());
    setSaleModalOpen(true);
  };

  const handleCreateSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saleLines.length === 0 || creatingSale) return;

    const tender = parseMoneyInput(saleTenderAmount);
    if (tender === null || tender <= 0) {
      setToast({ type: "error", message: "Enter a valid tendered amount, e.g. 125,50." });
      return;
    }
    // The client total is an estimate (the server rounds VAT per line); only block clearly short tenders.
    if (tender + 0.5 < saleEstimatedDue) {
      setToast({
        type: "error",
        message: `Tendered amount must cover the amount due (about ${formatDkk(saleEstimatedDue)}).`,
      });
      return;
    }

    const clientTransactionId = saleClientTxId || createClientTransactionId();
    if (!saleClientTxId) setSaleClientTxId(clientTransactionId);

    setCreatingSale(true);
    try {
      const res = await api.transactions.create({
        clientTransactionId,
        branchId: saleBranchId || null,
        shiftId: saleShiftId || null,
        staffUserId: saleStaffId || null,
        deviceId: saleDeviceId || null,
        customerReference: saleCustomerRef.trim() || null,
        isTraining: saleTraining || !cvrVerified,
        lines: saleLines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        payments: [{ paymentMethodCode: salePaymentCode, amount: tender }],
      });
      const roundingNote = res.data.rounding ? `, cash rounding ${formatDkk(res.data.rounding)}` : "";
      setToast({
        type: "success",
        message: res.data.idempotentReplay
          ? `This sale was already recorded as receipt #${res.data.receiptNumber}; no duplicate was created.`
          : `Recorded receipt #${res.data.receiptNumber} (${formatDkk(res.data.amountDue ?? res.data.grossAmount)}${roundingNote}).`,
      });
      setSaleClientTxId("");
      setSaleModalOpen(false);
      await loadTransactions();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to create POS transaction.") });
    } finally {
      setCreatingSale(false);
    }
  };

  const handleSavePaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPm(true);
    try {
      if (pmEditing) {
        await api.paymentMethods.update(pmEditing.id, {
          code: pmCode.trim().toUpperCase(),
          description: pmDesc.trim(),
          isDigital: pmDigital,
          isActive: pmActive,
        });
        setToast({ type: "success", message: `Updated payment method ${pmCode.toUpperCase()}.` });
      } else {
        await api.paymentMethods.create({
          code: pmCode.trim().toUpperCase(),
          description: pmDesc.trim(),
          isDigital: pmDigital,
          isActive: pmActive,
        });
        setToast({ type: "success", message: `Added payment method ${pmCode.toUpperCase()}.` });
      }
      setPmModalOpen(false);
      await loadMeta();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to save payment method.") });
    } finally {
      setSavingPm(false);
    }
  };

  const handleExportCsv = () => {
    const rows = (txResponse?.items || []).map((t) => [
      t.receiptNumber,
      t.transactionDatetime,
      t.status,
      t.isTraining ? "training" : "live",
      t.netAmount,
      t.totalVatAmount,
      t.grossAmount,
      t.rounding ?? 0,
      t.amountDue ?? t.grossAmount,
      t.customerReference || "",
    ]);
    downloadCsv(
      `starpay-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      ["ReceiptNumber", "Datetime", "Status", "Mode", "NetDKK", "VatDKK", "GrossDKK", "RoundingDKK", "PaidDKK", "CustomerRef"],
      rows
    );
  };

  const summary = txResponse?.summary;
  const txs = txResponse?.items || [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
            Gross Volume (Live)
          </div>
          <div className="mt-1 text-2xl font-extrabold text-foreground font-mono">
            {formatDkk(summary?.totalGrossAmount ?? 0)}
          </div>
          <div className="text-xs text-foreground-subtle mt-0.5">
            {summary?.transactionCount ?? 0} non-training receipt(s)
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
            Net Ex-VAT Sales
          </div>
          <div className="mt-1 text-2xl font-extrabold text-foreground font-mono">
            {formatDkk(summary?.totalNetAmount ?? 0)}
          </div>
          <div className="text-xs text-foreground-subtle mt-0.5">SAF-T revenue basis</div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
            Danish Moms / VAT
          </div>
          <div className="mt-1 text-2xl font-extrabold text-foreground font-mono">
            {formatDkk(summary?.totalVatAmount ?? 0)}
          </div>
          <div className="text-xs text-foreground-subtle mt-0.5">Calculated per receipt line</div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
            Payment Rails Active
          </div>
          <div className="mt-1 text-2xl font-extrabold text-foreground">
            {methods.filter((m) => m.isActive).length} / {methods.length}
          </div>
          <div className="text-xs text-success font-semibold mt-0.5">
            {methods.map((m) => m.code).join(" • ") || "Loading..."}
          </div>
        </div>
      </div>

      {/* Live Transaction Ledger */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="p-5 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-foreground">Live POS Transaction Ledger</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Sequential SAF-T receipts, VAT totals, itemized breakdowns, and linked refunds.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
            >
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "" | "completed" | "partially_refunded" | "refunded" | "voided");
                setPage(1);
              }}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
            >
              <option value="">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="partially_refunded">Partially refunded</option>
              <option value="refunded">Refunded</option>
              <option value="voided">Voided</option>
            </select>

            <select
              value={trainingFilter}
              onChange={(e) => {
                setTrainingFilter(e.target.value as "" | "true" | "false");
                setPage(1);
              }}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground"
            >
              <option value="">Live + Training</option>
              <option value="false">Live Only</option>
              <option value="true">Training Only</option>
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover"
            >
              Export CSV
            </button>

            <button
              type="button"
              onClick={openSaleModal}
              className="rounded-xl bg-accent px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-accent/90"
            >
              + New POS Sale
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                <th className="p-3.5">Receipt #</th>
                <th className="p-3.5">Timestamp</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Net</th>
                <th className="p-3.5">VAT</th>
                <th className="p-3.5">Gross</th>
                <th className="p-3.5">Customer Ref</th>
                <th className="p-3.5 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-foreground-muted">
                    Loading transaction ledger...
                  </td>
                </tr>
              ) : txs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center space-y-2">
                    <div className="font-bold text-foreground">No Transactions Found</div>
                    <div className="text-foreground-muted">
                      Click &quot;+ New POS Sale&quot; to record a receipt or adjust your filters.
                    </div>
                  </td>
                </tr>
              ) : (
                txs.map((tx) => (
                  <tr
                    key={tx.id}
                    onClick={() => openReceipt(tx.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openReceipt(tx.id);
                      }
                    }}
                    tabIndex={0}
                    aria-label={`Open receipt ${tx.receiptNumber}`}
                    className="hover:bg-background-subtle focus:bg-background-subtle focus:outline-none cursor-pointer transition-colors"
                  >
                    <td className="p-3.5 font-mono font-bold text-foreground">
                      #{tx.receiptNumber}
                      {tx.originalTransactionId && (
                        <span className="ml-2 rounded bg-warning-subtle px-1.5 py-0.5 text-[10px] font-bold text-warning-foreground">
                          REFUND RECEIPT
                        </span>
                      )}
                      {tx.isTraining && (
                        <span className="ml-2 rounded bg-accent-subtle px-1.5 py-0.5 text-[10px] font-bold text-accent">
                          TRAINING
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-foreground-muted">{formatDateTime(tx.transactionDatetime)}</td>
                    <td className="p-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                          tx.status === "refunded" || tx.status === "partially_refunded"
                            ? "bg-warning-subtle text-warning-foreground"
                            : tx.status === "voided"
                            ? "bg-error-subtle text-error-foreground"
                            : "bg-success-subtle text-success-foreground"
                        }`}
                      >
                        {tx.status === "partially_refunded" ? "part. refunded" : tx.status}
                      </span>
                    </td>
                    <td className="p-3.5 font-mono text-foreground-muted">{formatDkk(tx.netAmount)}</td>
                    <td className="p-3.5 font-mono text-foreground-muted">{formatDkk(tx.totalVatAmount)}</td>
                    <td className="p-3.5 font-mono font-bold text-foreground">
                      {formatDkk(tx.grossAmount)}
                      {tx.rounding ? (
                        <div className="text-[10px] font-normal text-foreground-subtle">
                          paid {formatDkk(tx.amountDue)} (rounding {formatDkk(tx.rounding)})
                        </div>
                      ) : null}
                    </td>
                    <td className="p-3.5 text-foreground-muted">{tx.customerReference || "—"}</td>
                    <td className="p-3.5 text-right">
                      <span className="font-semibold text-accent">Inspect →</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {txResponse && txResponse.pagination.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs">
            <span className="text-foreground-muted">
              Page {txResponse.pagination.page} of {txResponse.pagination.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-border px-3 py-1 font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= txResponse.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-border px-3 py-1 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Payment Methods Configuration */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-foreground">Configured Payment Methods</h3>
            <p className="text-xs text-foreground-muted">
              Tender types synced to POS terminals (`isDigital = false` reconciles against Cash Drawer Shifts).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPmEditing(null);
              setPmCode("");
              setPmDesc("");
              setPmDigital(true);
              setPmActive(true);
              setPmModalOpen(true);
            }}
            className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-card-hover"
          >
            + Add Payment Method
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {methods.map((m) => (
            <div key={m.id} className="rounded-xl border border-border bg-background-subtle p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-extrabold text-foreground">{m.code}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                    m.isActive ? "bg-success-subtle text-success-foreground" : "bg-card text-foreground-muted"
                  }`}
                >
                  {m.isActive ? "Active" : "Disabled"}
                </span>
              </div>
              <div className="text-xs text-foreground-muted">{m.description}</div>
              <div className="flex items-center justify-between pt-1 text-[11px]">
                <span className="text-foreground-subtle">{m.isDigital ? "Digital Tender" : "Physical Cash"}</span>
                <button
                  type="button"
                  onClick={() => {
                    setPmEditing(m);
                    setPmCode(m.code);
                    setPmDesc(m.description);
                    setPmDigital(m.isDigital);
                    setPmActive(m.isActive);
                    setPmModalOpen(true);
                  }}
                  className="font-semibold text-accent hover:underline"
                >
                  Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Receipt Detail & Refund Drawer */}
      <ModalDrawer
        open={Boolean(detailTx)}
        onClose={() => setDetailTx(null)}
        title={detailTx ? `Receipt #${detailTx.receiptNumber}` : "Receipt"}
        subtitle={detailTx ? formatDateTime(detailTx.transactionDatetime) : undefined}
        variant="drawer"
        size="lg"
      >
        {detailTx && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-3 gap-3 rounded-xl border border-border bg-background-subtle p-4">
              <div>
                <div className="text-[10px] uppercase font-bold text-foreground-muted">Net</div>
                <div className="font-mono text-sm font-bold text-foreground">{formatDkk(detailTx.netAmount)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-foreground-muted">VAT</div>
                <div className="font-mono text-sm font-bold text-foreground">{formatDkk(detailTx.totalVatAmount)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold text-foreground-muted">Gross Total</div>
                <div className="font-mono text-sm font-extrabold text-foreground">{formatDkk(detailTx.grossAmount)}</div>
              </div>
              {detailTx.rounding ? (
                <div className="col-span-3 flex items-center justify-between border-t border-border pt-2 text-[11px]">
                  <span className="text-foreground-muted">
                    Cash rounding {formatDkk(detailTx.rounding)}
                  </span>
                  <span className="font-mono font-bold text-foreground">Paid {formatDkk(detailTx.amountDue)}</span>
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-border bg-background p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-foreground">Customer receipt copy</div>
                  <div className="text-[11px] text-foreground-muted">Printed and emailed copies are marked KOPI and logged in the electronic journal.</div>
                </div>
                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  disabled={receiptPrinting}
                  className="rounded-xl border border-border px-3 py-2 font-semibold text-accent hover:bg-card-hover disabled:opacity-50"
                >
                  {receiptPrinting ? "Preparing..." : "Print receipt"}
                </button>
              </div>
              {detailTx.isTraining ? (
                <p className="text-[11px] text-foreground-muted">Training receipts cannot be emailed to customers.</p>
              ) : (
                <form onSubmit={handleEmailReceipt} className="flex flex-wrap gap-2">
                  <label htmlFor="receipt-email" className="sr-only">Customer email</label>
                  <input
                    id="receipt-email"
                    type="email"
                    autoComplete="off"
                    value={receiptEmail}
                    onChange={(e) => setReceiptEmail(e.target.value)}
                    placeholder="customer@example.dk"
                    className="min-w-0 flex-1 rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
                  />
                  <button
                    type="submit"
                    disabled={receiptEmailing || !receiptEmail.trim()}
                    className="rounded-xl bg-accent px-4 py-2 font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
                  >
                    {receiptEmailing ? "Sending..." : "Email receipt"}
                  </button>
                </form>
              )}
            </div>

            {detailTx.originalTransactionId && (
              <div className="rounded-xl border border-border bg-background-subtle px-4 py-2.5 text-foreground-muted">
                Refund receipt.{" "}
                <button
                  type="button"
                  onClick={() => openReceipt(detailTx.originalTransactionId as string)}
                  className="font-semibold text-accent hover:underline"
                >
                  View original receipt
                </button>
              </div>
            )}

            <div>
              <h4 className="font-bold text-foreground mb-2">Line Items</h4>
              <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                {(detailTx.lines || []).map((l) => (
                  <div key={l.id} className="flex items-center justify-between bg-background px-4 py-3">
                    <div>
                      <div className="font-semibold text-foreground">
                        {l.quantity} × {l.productName}
                      </div>
                      <div className="font-mono text-[11px] text-foreground-muted">
                        Ex-VAT {formatDkk(l.unitPriceExVat)} • VAT {l.lineVatRate}% ({formatDkk(l.lineVatAmount)})
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-bold text-foreground">{formatDkk(l.lineGrossAmount)}</div>
                      {l.refundedQuantity ? (
                        <div className="text-[11px] font-semibold text-warning-foreground">{l.refundedQuantity} returned</div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-bold text-foreground mb-2">Payments &amp; Change</h4>
              <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                {(detailTx.payments || []).map((p) => {
                  const method = methods.find((m) => m.id === p.paymentMethodId);
                  return (
                    <div key={p.id} className="flex items-center justify-between bg-background px-4 py-2.5">
                      <span className="font-semibold text-foreground">
                        {p.isChange ? "Change Returned" : method?.code || "Payment"}
                      </span>
                      <span className="font-mono font-bold text-foreground">{formatDkk(p.amount)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {detailTx.refunds && detailTx.refunds.length > 0 && (
              <div>
                <h4 className="font-bold text-foreground mb-2">Refund receipts</h4>
                <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
                  {detailTx.refunds.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => openReceipt(r.id)}
                      className="flex w-full items-center justify-between bg-background px-4 py-2.5 text-left hover:bg-card-hover"
                    >
                      <span className="font-semibold text-accent">#{r.receiptNumber}</span>
                      <span className="text-foreground-muted">{formatDateTime(r.transactionDatetime)}</span>
                      <span className="font-mono font-bold text-foreground">{formatDkk(r.amountDue)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(detailTx.status === "completed" || detailTx.status === "partially_refunded") && !detailTx.originalTransactionId && (
              <div className="rounded-xl border border-warning/40 bg-warning-subtle p-4 space-y-3">
                <div className="font-bold text-warning-foreground">Issue refund receipt</div>
                <p className="text-[11px] text-warning-foreground/80">
                  Enter the units the customer returns, or refund everything that is left. Each refund gets its own receipt number.
                </p>
                <div className="divide-y divide-border rounded-xl border border-border bg-card overflow-hidden">
                  {(detailTx.lines || []).map((l) => {
                    const left = l.refundableQuantity ?? l.quantity;
                    return (
                      <div key={l.id} className="flex items-center justify-between gap-3 px-3 py-2">
                        <label htmlFor={`refund-qty-${l.id}`} className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-foreground">{l.productName}</span>
                          <span className="text-[11px] text-foreground-muted">{left > 0 ? `${left} of ${l.quantity} refundable` : "Fully returned"}</span>
                        </label>
                        <input
                          id={`refund-qty-${l.id}`}
                          type="text"
                          inputMode="decimal"
                          disabled={left <= 0}
                          value={refundQty[l.id] ?? ""}
                          onChange={(e) => setRefundQty((prev) => ({ ...prev, [l.id]: e.target.value }))}
                          placeholder="0"
                          aria-label={`Units of ${l.productName} to refund`}
                          className="w-20 rounded-lg border border-border bg-background px-2 py-1.5 text-right font-mono disabled:opacity-40"
                        />
                        <button
                          type="button"
                          disabled={left <= 0}
                          onClick={() => setRefundQty((prev) => ({ ...prev, [l.id]: String(left).replace(".", ",") }))}
                          className="text-[11px] font-semibold text-accent hover:underline disabled:opacity-40"
                        >
                          All
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="Refund reason (logged to Electronic Journal)"
                    aria-label="Refund reason"
                    className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
                  />
                  <select
                    value={refundMethodCode}
                    onChange={(e) => setRefundMethodCode(e.target.value)}
                    aria-label="Refund payment method"
                    className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
                  >
                    <option value="">Pay back as the customer paid</option>
                    {methods
                      .filter((m) => m.isActive)
                      .map((m) => (
                        <option key={m.id} value={m.code}>
                          Pay back by {m.code} — {m.description}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={refundBusy || refundSelection.length === 0}
                    onClick={() => handleRefund(false)}
                    className="rounded-xl bg-error px-4 py-2 text-xs font-bold text-white hover:bg-error/90 disabled:opacity-50"
                  >
                    {refundBusy ? "Processing..." : `Refund selected${refundSelection.length ? ` (≈ ${formatDkk(refundEstimate)})` : ""}`}
                  </button>
                  <button
                    type="button"
                    disabled={refundBusy}
                    onClick={() => handleRefund(true)}
                    className="rounded-xl border border-error/40 px-4 py-2 text-xs font-bold text-error hover:bg-error-subtle disabled:opacity-50"
                  >
                    {detailTx.status === "partially_refunded" ? "Refund everything left" : "Refund entire receipt"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </ModalDrawer>

      {/* New POS Sale Modal */}
      <ModalDrawer
        open={saleModalOpen}
        onClose={() => setSaleModalOpen(false)}
        title="New POS Sale (Live Checkout Simulator)"
        subtitle="Creates a SAF-T sequential receipt via POST /api/v1/transactions"
        variant="modal"
        size="xl"
        footer={
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-foreground font-mono">
              Estimated total: {formatDkk(saleEstimatedTotal)}
              {saleIsCash && saleEstimatedDue !== saleEstimatedTotal && (
                <span className="ml-2 font-normal text-foreground-muted">
                  (cash due {formatDkk(saleEstimatedDue)})
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSaleModalOpen(false)}
                className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="pos-sale-form"
                disabled={creatingSale || saleLines.length === 0}
                className="rounded-xl bg-accent px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {creatingSale ? "Recording..." : "Complete POS Sale"}
              </button>
            </div>
          </div>
        }
      >
        <form id="pos-sale-form" onSubmit={handleCreateSale} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block font-semibold text-foreground mb-1">Branch</label>
              <select
                value={saleBranchId}
                onChange={(e) => setSaleBranchId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">None</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">Open Shift</label>
              <select
                value={saleShiftId}
                onChange={(e) => setSaleShiftId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">No shift linked</option>
                {shifts
                  .filter((s) => !s.endTime)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      Open Shift ({formatDkk(s.openingFloat)} float)
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">Staff</label>
              <select
                value={saleStaffId}
                onChange={(e) => setSaleStaffId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">Merchant Admin</option>
                {staff.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.username}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">POS Terminal</label>
              <select
                value={saleDeviceId}
                onChange={(e) => setSaleDeviceId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">Portal Web Terminal</option>
                {registers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.terminalId} ({r.name})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-foreground">Cart Lines</span>
              <button
                type="button"
                onClick={() => {
                  if (products[0]?.id) {
                    setSaleLines((prev) => [...prev, { productId: products[0].id, quantity: 1 }]);
                  }
                }}
                className="font-semibold text-accent hover:underline"
              >
                + Add Item
              </button>
            </div>

            {saleLines.map((line, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={line.productId}
                  onChange={(e) =>
                    setSaleLines((prev) =>
                      prev.map((l, i) => (i === idx ? { ...l, productId: e.target.value } : l))
                    )
                  }
                  className="flex-1 rounded-xl border border-border bg-background px-3 py-2"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatDkk(p.grossPrice)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={line.quantity}
                  onChange={(e) =>
                    setSaleLines((prev) =>
                      prev.map((l, i) => (i === idx ? { ...l, quantity: Math.max(1, Number(e.target.value)) } : l))
                    )
                  }
                  className="w-20 rounded-xl border border-border bg-background px-3 py-2 font-mono"
                />
                <button
                  type="button"
                  aria-label="Remove line"
                  disabled={saleLines.length <= 1}
                  onClick={() => setSaleLines((prev) => prev.filter((_, i) => i !== idx))}
                  className="px-2 text-error font-bold disabled:opacity-30"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3 pt-2 border-t border-border">
            <div>
              <label className="block font-semibold text-foreground mb-1">Payment Method</label>
              <select
                value={salePaymentCode}
                onChange={(e) => setSalePaymentCode(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                {methods
                  .filter((m) => m.isActive)
                  .map((m) => (
                    <option key={m.id} value={m.code}>
                      {m.code} — {m.description}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">Tendered Amount (DKK)</label>
              <input
                type="text"
                inputMode="decimal"
                value={saleTenderAmount}
                onChange={(e) => setSaleTenderAmount(e.target.value)}
                placeholder="125,50"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
              <p className="mt-1 text-[11px] text-foreground-subtle">Change is calculated by the server.</p>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">Customer Reference</label>
              <input
                type="text"
                value={saleCustomerRef}
                onChange={(e) => setSaleCustomerRef(e.target.value)}
                placeholder="Table 4 / Order #..."
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={saleTraining || !cvrVerified}
              disabled={!cvrVerified}
              onChange={(e) => setSaleTraining(e.target.checked)}
              className="accent-accent"
            />
            Record as Training Mode receipt (`TRAINING_SALE`, excluded from SAF-T totals)
          </label>
          {!cvrVerified && (
            <p role="note" className="rounded-xl border border-warning/40 bg-warning-subtle p-3 text-warning-foreground">
              Live sales unlock once you verify that you own this company (CVR). Until then every sale is recorded in training mode.
            </p>
          )}
        </form>
      </ModalDrawer>

      {/* Payment Method Modal */}
      <ModalDrawer
        open={pmModalOpen}
        onClose={() => setPmModalOpen(false)}
        title={pmEditing ? `Edit Payment Method (${pmEditing.code})` : "New Payment Method"}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPmModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="pm-form"
              disabled={savingPm}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {savingPm ? "Saving..." : "Save"}
            </button>
          </div>
        }
      >
        <form id="pm-form" onSubmit={handleSavePaymentMethod} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-foreground mb-1">Code *</label>
            <input
              type="text"
              required
              value={pmCode}
              onChange={(e) => setPmCode(e.target.value)}
              placeholder="VOUCHER"
              maxLength={20}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 font-mono uppercase"
            />
            {pmEditing && (
              <p className="mt-1 text-[11px] text-foreground-subtle">
                Code and the digital/cash type cannot change once the method has been used in a sale (it would
                rewrite fiscal history). Create a new method instead and deactivate this one.
              </p>
            )}
          </div>
          <div>
            <label className="block font-semibold text-foreground mb-1">Description *</label>
            <input
              type="text"
              required
              value={pmDesc}
              onChange={(e) => setPmDesc(e.target.value)}
              placeholder="Gift Voucher"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2"
            />
          </div>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={pmDigital}
              onChange={(e) => setPmDigital(e.target.checked)}
              className="accent-accent"
            />
            Digital payment (excluded from physical cash drawer reconciliation)
          </label>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={pmActive}
              onChange={(e) => setPmActive(e.target.checked)}
              className="accent-accent"
            />
            Active on POS terminals
          </label>
        </form>
      </ModalDrawer>
    </div>
  );
}
