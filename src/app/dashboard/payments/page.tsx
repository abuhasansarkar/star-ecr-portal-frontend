"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { downloadCsv, formatDateTime, formatDkk, getErrorMessage } from "@/utils/format";
import { danishDay } from "@/utils/danishDate";
import { createLoader } from "@/utils/loadEach";
import { useAuth } from "@/hooks";
import ModalDrawer from "@/components/ui/ModalDrawer";
import Pagination from "@/components/ui/Pagination";
import { useLatched } from "@/components/ui/presence";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import { Badge, Button, Field, Input, Section, Select, StatCard, transactionStatusLabel } from "@/components/ui/primitives";
import LedgerTable from "@/components/payments/LedgerTable";
import ReceiptDrawer from "@/components/payments/ReceiptDrawer";
import SaleModal from "@/components/payments/SaleModal";
import CardAttempts from "@/components/payments/CardAttempts";
import PaymentMethodSplit from "@/components/payments/PaymentMethodSplit";
import { useRefreshKey } from "@/components/dashboard/RefreshContext";
import { usePermissions } from "@/context/AuthContext";
import { useT } from "@/i18n";
import type {
  Branch,
  CashDrawerShift,
  PaymentConfig,
  PaymentMethod,
  PosRegister,
  PosStaffAccount,
  PosTransaction,
  Product,
  TransactionListResponse,
} from "@/types/api";

type StatusFilter = "" | "completed" | "partially_refunded" | "refunded" | "voided";

export default function PaymentsPage() {
  const { t } = useT();
  const can = usePermissions();
  const refreshKey = useRefreshKey();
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
  const [cardConfig, setCardConfig] = useState<PaymentConfig | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("");
  const [branchFilter, setBranchFilter] = useState("");
  const [trainingFilter, setTrainingFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [loading, setLoading] = useState(true);
  const [ledgerKey, setLedgerKey] = useState(0);
  const [metaKey, setMetaKey] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [exporting, setExporting] = useState(false);

  const [detailTx, setDetailTx] = useState<PosTransaction | null>(null);
  const [saleModalOpen, setSaleModalOpen] = useState(false);
  // Both stay rendered while they slide out after being closed.
  const receiptPanel = useLatched(detailTx !== null, detailTx);
  const salePanel = useLatched(saleModalOpen, true);

  // Payment method editor
  const [pmModalOpen, setPmModalOpen] = useState(false);
  const [pmEditing, setPmEditing] = useState<PaymentMethod | null>(null);
  const [pmCode, setPmCode] = useState("");
  const [pmDesc, setPmDesc] = useState("");
  const [pmDigital, setPmDigital] = useState(true);
  const [pmActive, setPmActive] = useState(true);
  const [savingPm, setSavingPm] = useState(false);

  useEffect(() => {
    let active = true;
    api.payments
      .config()
      .then((res) => active && setCardConfig(res.data))
      .catch(() => active && setCardConfig(null));
    return () => {
      active = false;
    };
  }, []);

  // Catalog, branches, shifts, staff and registers for the sale form and filters.
  useEffect(() => {
    let active = true;
    const load = createLoader(
      () => active,
      (err) => setToast({ type: "error", message: getErrorMessage(err, t("Some of the page could not be loaded.")) })
    );
    Promise.all([
      load(api.paymentMethods.list(), (res) => setMethods(res.data || [])),
      load(api.branches.list(), (res) => setBranches(res.data || [])),
      load(api.products.list({ limit: 100, status: "active" }), (res) => setProducts(res.data?.items || [])),
      load(api.shifts.list(), (res) => setShifts(res.data || [])),
      load(api.staff.list(), (res) => setStaff(res.data || [])),
      load(api.registers.syncStatus(), (res) => setRegisters(res.data?.registers || [])),
    ]).finally(() => {
      if (active) setMetaLoading(false);
    });
    return () => {
      active = false;
    };
  }, [metaKey, refreshKey, t]);

  useEffect(() => {
    let active = true;
    api.transactions
      .list({ branchId: branchFilter || undefined, status: statusFilter || undefined, isTraining: trainingFilter || undefined, page, limit: pageSize })
      .then((res) => {
        if (active) setTxResponse(res.data);
      })
      .catch((err: unknown) => {
        if (active) setToast({ type: "error", message: getErrorMessage(err, t("Failed to load transactions.")) });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [branchFilter, statusFilter, trainingFilter, page, pageSize, ledgerKey, refreshKey, t]);

  const reloadLedger = useCallback(() => setLedgerKey((k) => k + 1), []);

  const changeFilter = <T,>(setter: (v: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
    setLoading(true);
  };

  const openReceipt = async (txId: string) => {
    try {
      const res = await api.transactions.get(txId);
      setDetailTx(res.data);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to load receipt details.")) });
    }
  };

  const openPaymentMethod = (m: PaymentMethod | null) => {
    setPmEditing(m);
    setPmCode(m?.code ?? "");
    setPmDesc(m?.description ?? "");
    setPmDigital(m?.isDigital ?? true);
    setPmActive(m?.isActive ?? true);
    setPmModalOpen(true);
  };

  const handleSavePaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPm(true);
    const body = { code: pmCode.trim().toUpperCase(), description: pmDesc.trim(), isDigital: pmDigital, isActive: pmActive };
    try {
      if (pmEditing) {
        await api.paymentMethods.update(pmEditing.id, body);
        setToast({ type: "success", message: t("Updated payment method {pmCode}.", { pmCode: body.code }) });
      } else {
        await api.paymentMethods.create(body);
        setToast({ type: "success", message: t("Added payment method {pmCode}.", { pmCode: body.code }) });
      }
      setPmModalOpen(false);
      setMetaKey((k) => k + 1);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to save payment method.")) });
    } finally {
      setSavingPm(false);
    }
  };

  /** Every receipt that matches the filters, not only the page on screen. */
  const loadAllReceipts = async (): Promise<PosTransaction[]> => {
    const filters = { branchId: branchFilter || undefined, status: statusFilter || undefined, isTraining: trainingFilter || undefined, limit: 200 };
    const first = await api.transactions.list({ ...filters, page: 1 });
    const all = [...first.data.items];
    for (let p = 2; p <= first.data.pagination.totalPages; p++) all.push(...(await api.transactions.list({ ...filters, page: p })).data.items);
    // A sale made while the pages load moves a receipt to the next page: keep each one once.
    return [...new Map(all.map((tx) => [tx.id, tx])).values()];
  };

  const handleExportCsv = async () => {
    setExporting(true);
    let all: PosTransaction[];
    try {
      all = await loadAllReceipts();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("The export could not be created.")) });
      return;
    } finally {
      setExporting(false);
    }
    const rows = all.map((tx) => [
      tx.receiptNumber,
      formatDateTime(tx.transactionDatetime),
      t(transactionStatusLabel(tx.status)),
      tx.isTraining ? t("training") : t("live"),
      tx.netAmount,
      tx.totalVatAmount,
      tx.grossAmount,
      tx.rounding ?? 0,
      tx.amountDue ?? tx.grossAmount,
      tx.customerReference || "",
    ]);
    downloadCsv(
      `starpay-ledger-${danishDay()}.csv`,
      [t("Receipt no."), t("Date and time"), t("Status"), t("Mode"), t("Net (DKK)"), t("VAT (DKK)"), t("Gross (DKK)"), t("Rounding (DKK)"), t("Paid (DKK)"), t("Customer Reference")],
      rows
    );
  };

  const summary = txResponse?.summary;
  const txs = txResponse?.items || [];
  const filterClass = "!w-auto !py-1.5 font-semibold";

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("Gross Volume (Live)")} value={formatDkk(summary?.totalGrossAmount ?? 0)} loading={loading && !txResponse} hint={`${summary?.transactionCount ?? 0} ${t("non-training receipt(s)")}`} />
        <StatCard label={t("Net Ex-VAT Sales")} value={formatDkk(summary?.totalNetAmount ?? 0)} loading={loading && !txResponse} hint={t("SAF-T revenue basis")} />
        <StatCard label={t("Danish Moms / VAT")} value={formatDkk(summary?.totalVatAmount ?? 0)} loading={loading && !txResponse} hint={t("Calculated per receipt line")} />
        <StatCard
          label={t("Payment Rails Active")}
          value={`${methods.filter((m) => m.isActive).length} / ${methods.length}`}
          loading={metaLoading}
          hint={methods.map((m) => m.code).join(" • ") || "—"}
        />
      </div>

      <PaymentMethodSplit refreshKey={ledgerKey + refreshKey} />

      {/* Live Transaction Ledger */}
      <Section
        title={t("Live POS Transaction Ledger")}
        description={t("Sequential SAF-T receipts, VAT totals, itemized breakdowns, and linked refunds.")}
        actions={
          <>
            <Select aria-label={t("Filter by branch")} value={branchFilter} onChange={(e) => changeFilter(setBranchFilter)(e.target.value)} className={filterClass}>
              <option value="">{t("All Branches")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
            <Select aria-label={t("Filter by status")} value={statusFilter} onChange={(e) => changeFilter(setStatusFilter)(e.target.value as StatusFilter)} className={filterClass}>
              <option value="">{t("All Statuses")}</option>
              <option value="completed">{t("Completed")}</option>
              <option value="partially_refunded">{t("Partially refunded")}</option>
              <option value="refunded">{t("Refunded")}</option>
              <option value="voided">{t("Voided")}</option>
            </Select>
            <Select
              aria-label={t("Filter by mode")}
              value={trainingFilter}
              onChange={(e) => changeFilter(setTrainingFilter)(e.target.value as "" | "true" | "false")}
              className={filterClass}
            >
              <option value="">{t("Live + Training")}</option>
              <option value="false">{t("Live Only")}</option>
              <option value="true">{t("Training Only")}</option>
            </Select>
            <Button variant="secondary" size="sm" onClick={handleExportCsv} busy={exporting} busyLabel={t("Exporting...")} disabled={txs.length === 0}>
              {t("Export CSV")}
            </Button>
            <Button size="sm" hidden={!can.sales} onClick={() => {
                // Shifts open and close during the day: fetch the current ones for the form.
                setMetaKey((k) => k + 1);
                setSaleModalOpen(true);
              }}>
              {t("+ New POS Sale")}
            </Button>
          </>
        }
      >
        <div className="border-t border-border">
          <LedgerTable transactions={txs} loading={loading} onOpen={openReceipt} />
        </div>

        {txResponse ? (
          <Pagination
            page={txResponse.pagination.page}
            totalPages={txResponse.pagination.totalPages}
            total={txResponse.pagination.total}
            limit={pageSize}
            onPageChange={(p) => {
              setLoading(true);
              setPage(p);
            }}
            onLimitChange={(n) => {
              setLoading(true);
              setPageSize(n);
              setPage(1);
            }}
          />
        ) : null}
      </Section>

      {/* Card terminal attempts (also declined / cancelled ones) */}
      <CardAttempts refreshKey={ledgerKey + refreshKey} />

      {/* Payment Methods Configuration */}
      <Section
        title={t("Configured Payment Methods")}
        description={t("Tender types synced to POS terminals. Cash (non-digital) methods are reconciled against cash drawer shifts.")}
        actions={
          <Button variant="secondary" hidden={!can.shop} onClick={() => openPaymentMethod(null)}>
            {t("+ Add Payment Method")}
          </Button>
        }
      >
        <div className="grid gap-3 p-5 pt-0 sm:grid-cols-2 lg:grid-cols-4">
          {methods.map((m) => (
            <div key={m.id} className="space-y-2 rounded-xl border border-border bg-background-subtle p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-extrabold text-foreground">{m.code}</span>
                <Badge tone={m.isActive ? "success" : "neutral"}>{m.isActive ? t("Active") : t("Disabled")}</Badge>
              </div>
              <div className="text-xs text-foreground-muted">{m.description}</div>
              <div className="flex items-center justify-between pt-1 text-[11px]">
                <span className="text-foreground-subtle">{m.isDigital ? t("Digital Tender") : t("Physical Cash")}</span>
                <button
                  type="button"
                  hidden={!can.shop}
                  onClick={() => openPaymentMethod(m)}
                  aria-label={t("Edit payment method {code}", { code: m.code })}
                  className="font-semibold text-accent hover:underline"
                >
                  {t("Edit")}
                </button>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {receiptPanel.mounted && receiptPanel.value && (
        <ReceiptDrawer
          key={`${receiptPanel.session}-${receiptPanel.value.id}`}
          open={receiptPanel.open}
          tx={receiptPanel.value}
          methods={methods}
          onClose={() => setDetailTx(null)}
          onOpenReceipt={openReceipt}
          onRefunded={reloadLedger}
          notify={setToast}
        />
      )}

      {salePanel.mounted && (
        <SaleModal
          key={salePanel.session}
          open={salePanel.open}
          onClose={() => setSaleModalOpen(false)}
          onRecorded={reloadLedger}
          notify={setToast}
          methods={methods}
          branches={branches}
          products={products}
          shifts={shifts}
          staff={staff}
          registers={registers}
          cardConfig={cardConfig}
          cvrVerified={cvrVerified}
        />
      )}

      <ModalDrawer
        open={pmModalOpen}
        onClose={() => setPmModalOpen(false)}
        title={pmEditing ? t("Edit Payment Method ({code})", { code: pmEditing.code }) : t("New Payment Method")}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPmModalOpen(false)}>
              {t("Cancel")}
            </Button>
            <Button type="submit" form="pm-form" busy={savingPm} busyLabel={t("Saving...")}>
              {t("Save")}
            </Button>
          </div>
        }
      >
        <form id="pm-form" onSubmit={handleSavePaymentMethod} className="space-y-4 text-xs">
          <Field
            label={t("Code")}
            required
            hint={
              pmEditing
                ? t("Code and the digital/cash type cannot change once the method has been used in a sale (it would rewrite fiscal history). Create a new method instead and deactivate this one.")
                : undefined
            }
          >
            <Input required value={pmCode} onChange={(e) => setPmCode(e.target.value)} placeholder="VOUCHER" maxLength={20} className="font-mono uppercase" />
          </Field>
          <Field label={t("Description")} required>
            <Input required value={pmDesc} onChange={(e) => setPmDesc(e.target.value)} placeholder={t("Gift Voucher")} />
          </Field>
          <label className="flex cursor-pointer items-center gap-2 font-semibold text-foreground">
            <input type="checkbox" checked={pmDigital} onChange={(e) => setPmDigital(e.target.checked)} className="accent-accent" />
            {t("Digital payment (excluded from physical cash drawer reconciliation)")}
          </label>
          <label className="flex cursor-pointer items-center gap-2 font-semibold text-foreground">
            <input type="checkbox" checked={pmActive} onChange={(e) => setPmActive(e.target.checked)} className="accent-accent" />
            {t("Active on POS terminals")}
          </label>
        </form>
      </ModalDrawer>
    </div>
  );
}
