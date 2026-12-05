"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, formatDkk, getErrorMessage, parseMoneyInput } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import type {
  Branch,
  CashDrawerShift,
  PosRegister,
  PosStaffAccount,
  RegisterSyncStatus,
} from "@/types/api";

import { useT } from "@/i18n";
import { CardSkeleton } from "@/components/ui/primitives";
export default function OperationsPage() {
  const { t } = useT();
  const [tab, setTab] = useState<"branches" | "shifts" | "registers">("branches");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [shifts, setShifts] = useState<CashDrawerShift[]>([]);
  const [staff, setStaff] = useState<PosStaffAccount[]>([]);
  const [regStatus, setRegStatus] = useState<RegisterSyncStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Branch Modal
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [brName, setBrName] = useState("");
  const [brStreet, setBrStreet] = useState("");
  const [brPostal, setBrPostal] = useState("");
  const [brCity, setBrCity] = useState("");
  const [brPhone, setBrPhone] = useState("");
  const [brTimezone, setBrTimezone] = useState("Europe/Copenhagen");
  const [brActive, setBrActive] = useState(true);
  const [savingBranch, setSavingBranch] = useState(false);
  const [deleteBranchTarget, setDeleteBranchTarget] = useState<Branch | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Shift Modals
  const [openShiftModal, setOpenShiftModal] = useState(false);
  const [shBranchId, setShBranchId] = useState("");
  const [shStaffId, setShStaffId] = useState("");
  const [shDeviceId, setShDeviceId] = useState("");
  const [shOpeningFloat, setShOpeningFloat] = useState("500.00");
  const [closingShiftTarget, setClosingShiftTarget] = useState<CashDrawerShift | null>(null);
  const [closingCashCounted, setClosingCashCounted] = useState("500.00");
  const [shiftBusy, setShiftBusy] = useState(false);

  // Register Heartbeat Modal
  const [hbModalOpen, setHbModalOpen] = useState(false);
  const [hbTerminalId, setHbTerminalId] = useState("POS-TERM-01");
  const [hbName, setHbName] = useState("Front Counter Register");
  const [hbBranchId, setHbBranchId] = useState("");
  const [hbModel, setHbModel] = useState("StarPay-T1");
  const [hbSerial, setHbSerial] = useState("SN-STARPAY-001");
  const [hbStatus, setHbStatus] = useState<"online" | "offline" | "syncing">("online");
  const [hbVersion, setHbVersion] = useState("0");
  const [hbBusy, setHbBusy] = useState(false);

  // Edit / Delete Register
  const [editingReg, setEditingReg] = useState<PosRegister | null>(null);
  const [editRegName, setEditRegName] = useState("");
  const [editRegBranchId, setEditRegBranchId] = useState("");
  const [editRegStatus, setEditRegStatus] = useState<"online" | "offline" | "syncing">("online");
  const [editRegModel, setEditRegModel] = useState("");
  const [editRegSerial, setEditRegSerial] = useState("");
  const [savingReg, setSavingReg] = useState(false);
  const [deleteRegTarget, setDeleteRegTarget] = useState<PosRegister | null>(null);

  const loadAll = useCallback(async () => {
    try {
      const [brRes, shRes, regRes, stRes] = await Promise.all([
        api.branches.list(),
        api.shifts.list(),
        api.registers.syncStatus(),
        api.staff.list(),
      ]);
      setBranches(brRes.data || []);
      setShifts(shRes.data || []);
      setRegStatus(regRes.data || null);
      setStaff(stRes.data || []);
      if (brRes.data?.[0]?.id) {
        setShBranchId((prev) => prev || brRes.data[0].id);
        setHbBranchId((prev) => prev || brRes.data[0].id);
      }
      if (regRes.data?.latestCatalogVersion !== undefined) {
        setHbVersion(String(regRes.data.latestCatalogVersion));
      }
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to load operations data.")) });
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.branches.list(),
      api.shifts.list(),
      api.registers.syncStatus(),
      api.staff.list(),
    ])
      .then(([brRes, shRes, regRes, stRes]) => {
        if (!active) return;
        setBranches(brRes.data || []);
        setShifts(shRes.data || []);
        setRegStatus(regRes.data || null);
        setStaff(stRes.data || []);
        if (brRes.data?.[0]?.id) {
          setShBranchId((prev) => prev || brRes.data[0].id);
          setHbBranchId((prev) => prev || brRes.data[0].id);
        }
        if (regRes.data?.latestCatalogVersion !== undefined) {
          setHbVersion(String(regRes.data.latestCatalogVersion));
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setToast({ type: "error", message: getErrorMessage(err, t("Failed to load operations data.")) });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBranch(true);
    try {
      const payload = {
        name: brName.trim(),
        addressStreet: brStreet.trim() || undefined,
        addressPostal: brPostal.trim() || undefined,
        addressCity: brCity.trim() || undefined,
        phone: brPhone.trim() || undefined,
        timeZone: brTimezone.trim() || "Europe/Copenhagen",
        active: brActive,
      };
      if (editingBranch) {
        await api.branches.update(editingBranch.id, payload);
        setToast({ type: "success", message: `Branch "${brName}" updated.` });
      } else {
        await api.branches.create(payload);
        setToast({ type: "success", message: `Branch "${brName}" created.` });
      }
      setBranchModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to save branch.")) });
    } finally {
      setSavingBranch(false);
    }
  };

  const handleDeleteBranch = async () => {
    if (!deleteBranchTarget || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api.branches.remove(deleteBranchTarget.id);
      setToast({ type: "info", message: t("Removed branch \"{name}\".", { name: deleteBranchTarget.name }) });
      setDeleteBranchTarget(null);
      await loadAll();
    } catch (err: unknown) {
      // 409 = branch has fiscal history; the server message explains to deactivate instead.
      setToast({ type: "error", message: getErrorMessage(err, t("Could not remove branch.")) });
      setDeleteBranchTarget(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const float = parseMoneyInput(shOpeningFloat);
    if (float === null || float < 0) {
      setToast({ type: "error", message: t("Enter a valid opening float, e.g. 500,00.") });
      return;
    }
    setShiftBusy(true);
    try {
      await api.shifts.open({
        branchId: shBranchId || null,
        staffUserId: shStaffId || null,
        deviceId: shDeviceId || null,
        openingFloat: float,
      });
      setToast({ type: "success", message: t("Cash drawer shift opened.") });
      setOpenShiftModal(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to open shift.")) });
    } finally {
      setShiftBusy(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingShiftTarget) return;
    const counted = parseMoneyInput(closingCashCounted);
    if (counted === null || counted < 0) {
      setToast({ type: "error", message: t("Enter the counted cash, e.g. 1.250,50.") });
      return;
    }
    setShiftBusy(true);
    try {
      const res = await api.shifts.close(closingShiftTarget.id, counted);
      setToast({
        type: "success",
        message: t("Shift closed. Cash difference: {amount}.", { amount: formatDkk(res.data.cashDifference ?? 0) }),
      });
      setClosingShiftTarget(null);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to close shift.")) });
    } finally {
      setShiftBusy(false);
    }
  };

  const handleSendHeartbeat = async (e: React.FormEvent) => {
    e.preventDefault();
    setHbBusy(true);
    try {
      await api.registers.heartbeat({
        branchId: hbBranchId || null,
        terminalId: hbTerminalId.trim(),
        name: hbName.trim(),
        model: hbModel.trim() || null,
        serialNumber: hbSerial.trim() || null,
        status: hbStatus,
        lastSyncedVersion: Number(hbVersion) || 0,
        pendingQueueCount: 0,
      });
      setToast({ type: "success", message: t("Recorded heartbeat for {hbTerminalId}.", { hbTerminalId }) });
      setHbModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to send heartbeat.")) });
    } finally {
      setHbBusy(false);
    }
  };

  const openEditRegister = (reg: PosRegister) => {
    setEditingReg(reg);
    setEditRegName(reg.name);
    setEditRegBranchId(reg.branchId || "");
    setEditRegStatus(reg.status === "offline" || reg.status === "syncing" ? reg.status : "online");
    setEditRegModel(reg.model || "");
    setEditRegSerial(reg.serialNumber || "");
  };

  const handleSaveRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReg) return;
    setSavingReg(true);
    try {
      await api.registers.update(editingReg.id, {
        name: editRegName.trim(),
        branchId: editRegBranchId || null,
        status: editRegStatus,
        model: editRegModel.trim() || null,
        serialNumber: editRegSerial.trim() || null,
      });
      setEditingReg(null);
      setToast({ type: "success", message: t("POS register updated.") });
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to update POS register.")) });
    } finally {
      setSavingReg(false);
    }
  };

  const handleDeleteRegister = async () => {
    if (!deleteRegTarget || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api.registers.remove(deleteRegTarget.id);
      setToast({ type: "success", message: t("Removed register \"{name}\".", { name: deleteRegTarget.name }) });
      setDeleteRegTarget(null);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to remove POS register.")) });
      setDeleteRegTarget(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-border bg-card p-1">
          {[
            { id: "branches", label: t("Store Branches ({length})", { length: branches.length }) },
            { id: "shifts", label: t("Cash Drawer Shifts ({length})", { length: shifts.length }) },
            { id: "registers", label: t("POS Registers ({totalRegisters})", { totalRegisters: regStatus?.totalRegisters ?? 0 }) },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                tab === item.id
                  ? "bg-accent text-white shadow-xs"
                  : "text-foreground-muted hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          {tab === "branches" && (
            <button
              type="button"
              onClick={() => {
                setEditingBranch(null);
                setBrName("");
                setBrStreet("");
                setBrPostal("");
                setBrCity("");
                setBrPhone("");
                setBrTimezone("Europe/Copenhagen");
                setBrActive(true);
                setBranchModalOpen(true);
              }}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              {t("+ New Branch")}
            </button>
          )}
          {tab === "shifts" && (
            <button
              type="button"
              onClick={() => setOpenShiftModal(true)}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              {t("+ Open Cash Shift")}
            </button>
          )}
          {tab === "registers" && (
            <button
              type="button"
              onClick={() => setHbModalOpen(true)}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              {t("+ Register / Heartbeat")}
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <CardSkeleton count={3} className="h-28" />
      ) : tab === "branches" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {branches.map((b) => (
            <div key={b.id} className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-foreground">{b.name}</h3>
                  <div className="text-xs text-foreground-muted mt-0.5">
                    {[b.addressStreet, b.addressPostal, b.addressCity].filter(Boolean).join(", ") ||
                      t("No street address")}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    b.active ? "bg-success-subtle text-success-foreground" : "bg-background-subtle text-foreground-muted"
                  }`}
                >
                  {b.active ? t("Active") : t("Inactive")}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-foreground-muted">
                <span className="font-mono">{b.timeZone} • {b.phone || "No phone"}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBranch(b);
                      setBrName(b.name);
                      setBrStreet(b.addressStreet || "");
                      setBrPostal(b.addressPostal || "");
                      setBrCity(b.addressCity || "");
                      setBrPhone(b.phone || "");
                      setBrTimezone(b.timeZone);
                      setBrActive(b.active);
                      setBranchModalOpen(true);
                    }}
                    className="font-semibold text-accent hover:underline"
                  >
                    {t("Edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteBranchTarget(b)}
                    className="font-semibold text-error hover:underline"
                  >
                    {t("Delete")}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : tab === "shifts" ? (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                  <th className="p-3.5">{t("Status")}</th>
                  <th className="p-3.5">{t("Started")}</th>
                  <th className="p-3.5">{t("Closed")}</th>
                  <th className="p-3.5">{t("Opening Float")}</th>
                  <th className="p-3.5">{t("Closing Counted")}</th>
                  <th className="p-3.5">{t("Variance")}</th>
                  <th className="p-3.5 text-right">{t("Action")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shifts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-foreground-muted">
                      {t("No cash drawer shifts recorded yet.")}
                    </td>
                  </tr>
                ) : (
                  shifts.map((s) => (
                    <tr key={s.id} className="hover:bg-background-subtle">
                      <td className="p-3.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            s.endTime
                              ? "bg-background-subtle text-foreground-muted border border-border"
                              : "bg-success-subtle text-success-foreground"
                          }`}
                        >
                          {s.endTime ? t("Closed") : t("Open")}
                        </span>
                      </td>
                      <td className="p-3.5 text-foreground-muted">{formatDateTime(s.startTime)}</td>
                      <td className="p-3.5 text-foreground-muted">{formatDateTime(s.endTime)}</td>
                      <td className="p-3.5 font-mono font-semibold text-foreground">{formatDkk(s.openingFloat)}</td>
                      <td className="p-3.5 font-mono text-foreground">
                        {s.closingCashCounted !== null && s.closingCashCounted !== undefined
                          ? formatDkk(s.closingCashCounted)
                          : "—"}
                      </td>
                      <td className="p-3.5 font-mono font-bold">
                        {s.cashDifference !== null && s.cashDifference !== undefined ? (
                          <span className={s.cashDifference === 0 ? "text-success" : "text-warning"}>
                            {formatDkk(s.cashDifference)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="p-3.5 text-right">
                        {!s.endTime && (
                          <button
                            type="button"
                            onClick={() => {
                              setClosingShiftTarget(s);
                              setClosingCashCounted(s.openingFloat.toFixed(2));
                            }}
                            className="rounded-lg bg-accent px-3 py-1.5 text-[11px] font-semibold text-white"
                          >
                            Close &amp; Reconcile
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-foreground-muted">{t("Sync Rate")}</div>
              <div className="mt-1 text-2xl font-extrabold text-foreground">{regStatus?.syncRatePct ?? 100}%</div>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-foreground-muted">{t("Synced / Total")}</div>
              <div className="mt-1 text-2xl font-extrabold text-foreground">
                {regStatus?.syncedRegisters ?? 0} / {regStatus?.totalRegisters ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-foreground-muted">{t("Latest Catalog Version")}</div>
              <div className="mt-1 text-2xl font-extrabold font-mono text-foreground">
                v{regStatus?.latestCatalogVersion ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-foreground-muted">{t("Queued Offline Events")}</div>
              <div className="mt-1 text-2xl font-extrabold text-foreground">{regStatus?.queuedChanges ?? 0}</div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {(regStatus?.registers || []).map((reg) => (
              <div key={reg.id} className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-foreground">{reg.name}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      reg.status === "online"
                        ? "bg-success-subtle text-success-foreground"
                        : "bg-warning-subtle text-warning-foreground"
                    }`}
                  >
                    {reg.status}
                  </span>
                </div>
                <div className="font-mono text-foreground-muted">{t("Terminal:")} {reg.terminalId}</div>
                <div className="text-foreground-muted">
                  {t("Model:")} {reg.model || "—"} • {t("Serial:")} {reg.serialNumber || "—"}
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2 text-[11px] text-foreground-subtle">
                  <span className="font-mono">v{reg.lastSyncedVersion} • SAF-T {reg.saftVersion}</span>
                  <span>{formatDateTime(reg.lastHeartbeatAt)}</span>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openEditRegister(reg)}
                    className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-card-hover"
                  >
                    {t("Edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteRegTarget(reg)}
                    className="rounded-lg border border-error/30 bg-error-subtle px-2.5 py-1 text-xs font-semibold text-error hover:bg-error/20"
                  >
                    {t("Delete")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Branch Modal */}
      <ModalDrawer
        open={branchModalOpen}
        onClose={() => setBranchModalOpen(false)}
        title={editingBranch ? t("Edit Branch — {name}", { name: editingBranch.name }) : t("New Store Branch")}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBranchModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              {t("Cancel")}
            </button>
            <button
              type="submit"
              form="branch-form"
              disabled={savingBranch}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              {savingBranch ? t("Saving...") : t("Save Branch")}
            </button>
          </div>
        }
      >
        <form id="branch-form" onSubmit={handleSaveBranch} className="space-y-3 text-xs">
          <div>
            <label htmlFor="operations-branch-name" className="block font-semibold text-foreground mb-1">{t("Branch Name *")}</label>
            <input id="operations-branch-name"
              type="text"
              required
              value={brName}
              onChange={(e) => setBrName(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="operations-street-address" className="block font-semibold text-foreground mb-1">{t("Street Address")}</label>
            <input id="operations-street-address"
              type="text"
              value={brStreet}
              onChange={(e) => setBrStreet(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="operations-postal-code" className="block font-semibold text-foreground mb-1">{t("Postal Code")}</label>
              <input id="operations-postal-code"
                type="text"
                value={brPostal}
                onChange={(e) => setBrPostal(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label htmlFor="operations-city" className="block font-semibold text-foreground mb-1">{t("City")}</label>
              <input id="operations-city"
                type="text"
                value={brCity}
                onChange={(e) => setBrCity(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="operations-phone" className="block font-semibold text-foreground mb-1">{t("Phone")}</label>
              <input id="operations-phone"
                type="text"
                value={brPhone}
                onChange={(e) => setBrPhone(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label htmlFor="operations-timezone" className="block font-semibold text-foreground mb-1">{t("Timezone")}</label>
              <input id="operations-timezone"
                type="text"
                value={brTimezone}
                onChange={(e) => setBrTimezone(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={brActive}
              onChange={(e) => setBrActive(e.target.checked)}
              className="accent-accent"
            />
            {t("Branch active")}
          </label>
        </form>
      </ModalDrawer>

      {/* Open Shift Modal */}
      <ModalDrawer
        open={openShiftModal}
        onClose={() => setOpenShiftModal(false)}
        title={t("Open Cash Drawer Shift")}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpenShiftModal(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              {t("Cancel")}
            </button>
            <button
              type="submit"
              form="open-shift-form"
              disabled={shiftBusy}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              {shiftBusy ? t("Opening...") : t("Open Shift")}
            </button>
          </div>
        }
      >
        <form id="open-shift-form" onSubmit={handleOpenShift} className="space-y-3 text-xs">
          <div>
            <label htmlFor="operations-branch" className="block font-semibold text-foreground mb-1">{t("Branch")}</label>
            <select id="operations-branch"
              value={shBranchId}
              onChange={(e) => setShBranchId(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value="">{t("Default")}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="operations-staff-account" className="block font-semibold text-foreground mb-1">{t("Staff Account")}</label>
            <select id="operations-staff-account"
              value={shStaffId}
              onChange={(e) => setShStaffId(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value="">{t("Unassigned")}</option>
              {staff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.username}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="operations-pos-register" className="block font-semibold text-foreground mb-1">{t("POS Register")}</label>
            <select id="operations-pos-register"
              value={shDeviceId}
              onChange={(e) => setShDeviceId(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value="">{t("Unassigned")}</option>
              {(regStatus?.registers || []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.terminalId} — {r.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="operations-opening-float-dkk" className="block font-semibold text-foreground mb-1">{t("Opening Float (DKK)")}</label>
            <input id="operations-opening-float-dkk"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={shOpeningFloat}
              onChange={(e) => setShOpeningFloat(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
            />
          </div>
        </form>
      </ModalDrawer>

      {/* Close Shift Modal */}
      <ModalDrawer
        open={Boolean(closingShiftTarget)}
        onClose={() => setClosingShiftTarget(null)}
        title={t("Close & Reconcile Cash Drawer")}
        subtitle={t("Opening float: {value}", { value: closingShiftTarget ? formatDkk(closingShiftTarget.openingFloat) : "" })}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setClosingShiftTarget(null)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              {t("Cancel")}
            </button>
            <button
              type="submit"
              form="close-shift-form"
              disabled={shiftBusy}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {shiftBusy ? t("Closing...") : t("Confirm Shift Close")}
            </button>
          </div>
        }
      >
        <form id="close-shift-form" onSubmit={handleCloseShift} className="space-y-3 text-xs">
          <p className="text-foreground-muted">
            Enter physical DKK counted in the drawer. The backend compares it against the opening float plus live cash receipts and logs `SHIFT_CLOSE` to the Electronic Journal.
          </p>
          <div>
            <label htmlFor="operations-closing-cash-counted-dkk" className="block font-semibold text-foreground mb-1">{t("Closing Cash Counted (DKK) *")}</label>
            <input id="operations-closing-cash-counted-dkk"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              required
              value={closingCashCounted}
              onChange={(e) => setClosingCashCounted(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
            />
          </div>
        </form>
      </ModalDrawer>

      {/* Register Heartbeat Modal */}
      <ModalDrawer
        open={hbModalOpen}
        onClose={() => setHbModalOpen(false)}
        title={t("Record POS Register Heartbeat")}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setHbModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              {t("Cancel")}
            </button>
            <button
              type="submit"
              form="hb-form"
              disabled={hbBusy}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              {hbBusy ? t("Sending...") : t("Send Heartbeat")}
            </button>
          </div>
        }
      >
        <form id="hb-form" onSubmit={handleSendHeartbeat} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="operations-terminal-id" className="block font-semibold text-foreground mb-1">{t("Terminal ID *")}</label>
              <input id="operations-terminal-id"
                type="text"
                required
                value={hbTerminalId}
                onChange={(e) => setHbTerminalId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label htmlFor="operations-name" className="block font-semibold text-foreground mb-1">{t("Name")}</label>
              <input id="operations-name"
                type="text"
                value={hbName}
                onChange={(e) => setHbName(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="operations-model" className="block font-semibold text-foreground mb-1">{t("Model")}</label>
              <input id="operations-model"
                type="text"
                value={hbModel}
                onChange={(e) => setHbModel(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="operations-serial-number" className="block font-semibold text-foreground mb-1">{t("Serial Number")}</label>
              <input id="operations-serial-number"
                type="text"
                value={hbSerial}
                onChange={(e) => setHbSerial(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="operations-branch-2" className="block font-semibold text-foreground mb-1">{t("Branch")}</label>
              <select id="operations-branch-2"
                value={hbBranchId}
                onChange={(e) => setHbBranchId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">{t("Default")}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="operations-status" className="block font-semibold text-foreground mb-1">{t("Status")}</label>
              <select id="operations-status"
                value={hbStatus}
                onChange={(e) => setHbStatus(e.target.value as "online" | "offline" | "syncing")}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="online">online</option>
                <option value="syncing">syncing</option>
                <option value="offline">offline</option>
              </select>
            </div>
            <div>
              <label htmlFor="operations-synced-ver" className="block font-semibold text-foreground mb-1">{t("Synced Ver")}</label>
              <input id="operations-synced-ver"
                type="number"
                value={hbVersion}
                onChange={(e) => setHbVersion(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
          </div>
        </form>
      </ModalDrawer>

      <ConfirmDialog
        open={Boolean(deleteBranchTarget)}
        onClose={() => setDeleteBranchTarget(null)}
        onConfirm={handleDeleteBranch}
        title={t("Delete Branch")}
        description={t("Delete \"{name}\"? Branches with sales or journal history are kept for bookkeeping compliance and cannot be deleted; deactivate them instead.", { name: deleteBranchTarget?.name })}
        confirmLabel={t("Delete Branch")}
        destructive
        isBusy={deleteBusy}
      />

      {/* Edit Register Modal */}
      <ModalDrawer
        open={Boolean(editingReg)}
        onClose={() => setEditingReg(null)}
        title={t("Edit Register — {terminalId}", { terminalId: editingReg?.terminalId || "" })}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingReg(null)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              {t("Cancel")}
            </button>
            <button
              type="submit"
              form="edit-register-form"
              disabled={savingReg}
              className="rounded-xl bg-accent px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {savingReg ? t("Saving...") : t("Save Register")}
            </button>
          </div>
        }
      >
        <form id="edit-register-form" onSubmit={handleSaveRegister} className="space-y-3 text-xs">
          <div>
            <label htmlFor="edit-reg-name" className="block font-semibold text-foreground mb-1">
              {t("Register Name *")}
            </label>
            <input
              id="edit-reg-name"
              type="text"
              required
              value={editRegName}
              onChange={(e) => setEditRegName(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-reg-branch" className="block font-semibold text-foreground mb-1">
                {t("Branch")}
              </label>
              <select
                id="edit-reg-branch"
                value={editRegBranchId}
                onChange={(e) => setEditRegBranchId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">{t("Unassigned")}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-reg-status" className="block font-semibold text-foreground mb-1">
                {t("Status")}
              </label>
              <select
                id="edit-reg-status"
                value={editRegStatus}
                onChange={(e) =>
                  setEditRegStatus(e.target.value as "online" | "offline" | "syncing")
                }
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="online">online</option>
                <option value="syncing">syncing</option>
                <option value="offline">offline</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="edit-reg-model" className="block font-semibold text-foreground mb-1">
                {t("Model")}
              </label>
              <input
                id="edit-reg-model"
                type="text"
                value={editRegModel}
                onChange={(e) => setEditRegModel(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor="edit-reg-serial" className="block font-semibold text-foreground mb-1">
                {t("Serial Number")}
              </label>
              <input
                id="edit-reg-serial"
                type="text"
                value={editRegSerial}
                onChange={(e) => setEditRegSerial(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
          </div>
        </form>
      </ModalDrawer>

      <ConfirmDialog
        open={Boolean(deleteRegTarget)}
        onClose={() => setDeleteRegTarget(null)}
        onConfirm={handleDeleteRegister}
        title={t("Delete POS Register")}
        description={t("Remove \"{name}\" ({terminalId})? Registers that have recorded sales are kept for compliance and cannot be deleted; set them offline instead.", { name: deleteRegTarget?.name, terminalId: deleteRegTarget?.terminalId })}
        confirmLabel={t("Delete Register")}
        destructive
        isBusy={deleteBusy}
      />
    </div>
  );
}
