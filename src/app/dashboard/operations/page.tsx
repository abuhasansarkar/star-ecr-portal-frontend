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

export default function OperationsPage() {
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
      setToast({ type: "error", message: getErrorMessage(err, "Failed to load operations data.") });
    } finally {
      setLoading(false);
    }
  }, []);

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
          setToast({ type: "error", message: getErrorMessage(err, "Failed to load operations data.") });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
      setToast({ type: "error", message: getErrorMessage(err, "Failed to save branch.") });
    } finally {
      setSavingBranch(false);
    }
  };

  const handleDeleteBranch = async () => {
    if (!deleteBranchTarget || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api.branches.remove(deleteBranchTarget.id);
      setToast({ type: "info", message: `Removed branch "${deleteBranchTarget.name}".` });
      setDeleteBranchTarget(null);
      await loadAll();
    } catch (err: unknown) {
      // 409 = branch has fiscal history; the server message explains to deactivate instead.
      setToast({ type: "error", message: getErrorMessage(err, "Could not remove branch.") });
      setDeleteBranchTarget(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const float = parseMoneyInput(shOpeningFloat);
    if (float === null || float < 0) {
      setToast({ type: "error", message: "Enter a valid opening float, e.g. 500,00." });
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
      setToast({ type: "success", message: "Cash drawer shift opened." });
      setOpenShiftModal(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to open shift.") });
    } finally {
      setShiftBusy(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingShiftTarget) return;
    const counted = parseMoneyInput(closingCashCounted);
    if (counted === null || counted < 0) {
      setToast({ type: "error", message: "Enter the counted cash, e.g. 1.250,50." });
      return;
    }
    setShiftBusy(true);
    try {
      const res = await api.shifts.close(closingShiftTarget.id, counted);
      setToast({
        type: "success",
        message: `Shift closed. Cash difference: ${formatDkk(res.data.cashDifference ?? 0)}.`,
      });
      setClosingShiftTarget(null);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to close shift.") });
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
      setToast({ type: "success", message: `Recorded heartbeat for ${hbTerminalId}.` });
      setHbModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to send heartbeat.") });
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
      setToast({ type: "success", message: "POS register updated." });
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to update POS register.") });
    } finally {
      setSavingReg(false);
    }
  };

  const handleDeleteRegister = async () => {
    if (!deleteRegTarget || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api.registers.remove(deleteRegTarget.id);
      setToast({ type: "success", message: `Removed register "${deleteRegTarget.name}".` });
      setDeleteRegTarget(null);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to remove POS register.") });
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
            { id: "branches", label: `Store Branches (${branches.length})` },
            { id: "shifts", label: `Cash Drawer Shifts (${shifts.length})` },
            { id: "registers", label: `POS Registers (${regStatus?.totalRegisters ?? 0})` },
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
              + New Branch
            </button>
          )}
          {tab === "shifts" && (
            <button
              type="button"
              onClick={() => setOpenShiftModal(true)}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              + Open Cash Shift
            </button>
          )}
          {tab === "registers" && (
            <button
              type="button"
              onClick={() => setHbModalOpen(true)}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              + Register / Heartbeat
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center text-xs text-foreground-muted">
          Loading branch, shift, and terminal telemetry...
        </div>
      ) : tab === "branches" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {branches.map((b) => (
            <div key={b.id} className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-foreground">{b.name}</h3>
                  <div className="text-xs text-foreground-muted mt-0.5">
                    {[b.addressStreet, b.addressPostal, b.addressCity].filter(Boolean).join(", ") ||
                      "No street address"}
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                    b.active ? "bg-success-subtle text-success-foreground" : "bg-background-subtle text-foreground-muted"
                  }`}
                >
                  {b.active ? "Active" : "Inactive"}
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
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteBranchTarget(b)}
                    className="font-semibold text-error hover:underline"
                  >
                    Delete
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
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Started</th>
                  <th className="p-3.5">Closed</th>
                  <th className="p-3.5">Opening Float</th>
                  <th className="p-3.5">Closing Counted</th>
                  <th className="p-3.5">Variance</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shifts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-foreground-muted">
                      No cash drawer shifts recorded yet.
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
                          {s.endTime ? "Closed" : "Open"}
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
              <div className="text-[11px] font-bold uppercase text-foreground-muted">Sync Rate</div>
              <div className="mt-1 text-2xl font-extrabold text-foreground">{regStatus?.syncRatePct ?? 100}%</div>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-foreground-muted">Synced / Total</div>
              <div className="mt-1 text-2xl font-extrabold text-foreground">
                {regStatus?.syncedRegisters ?? 0} / {regStatus?.totalRegisters ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-foreground-muted">Latest Catalog Version</div>
              <div className="mt-1 text-2xl font-extrabold font-mono text-foreground">
                v{regStatus?.latestCatalogVersion ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="text-[11px] font-bold uppercase text-foreground-muted">Queued Offline Events</div>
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
                <div className="font-mono text-foreground-muted">Terminal: {reg.terminalId}</div>
                <div className="text-foreground-muted">
                  Model: {reg.model || "—"} • Serial: {reg.serialNumber || "—"}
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
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteRegTarget(reg)}
                    className="rounded-lg border border-error/30 bg-error-subtle px-2.5 py-1 text-xs font-semibold text-error hover:bg-error/20"
                  >
                    Delete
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
        title={editingBranch ? `Edit Branch — ${editingBranch.name}` : "New Store Branch"}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setBranchModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="branch-form"
              disabled={savingBranch}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              {savingBranch ? "Saving..." : "Save Branch"}
            </button>
          </div>
        }
      >
        <form id="branch-form" onSubmit={handleSaveBranch} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-foreground mb-1">Branch Name *</label>
            <input
              type="text"
              required
              value={brName}
              onChange={(e) => setBrName(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground mb-1">Street Address</label>
            <input
              type="text"
              value={brStreet}
              onChange={(e) => setBrStreet(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-foreground mb-1">Postal Code</label>
              <input
                type="text"
                value={brPostal}
                onChange={(e) => setBrPostal(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">City</label>
              <input
                type="text"
                value={brCity}
                onChange={(e) => setBrCity(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-foreground mb-1">Phone</label>
              <input
                type="text"
                value={brPhone}
                onChange={(e) => setBrPhone(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">Timezone</label>
              <input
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
            Branch active
          </label>
        </form>
      </ModalDrawer>

      {/* Open Shift Modal */}
      <ModalDrawer
        open={openShiftModal}
        onClose={() => setOpenShiftModal(false)}
        title="Open Cash Drawer Shift"
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpenShiftModal(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="open-shift-form"
              disabled={shiftBusy}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              {shiftBusy ? "Opening..." : "Open Shift"}
            </button>
          </div>
        }
      >
        <form id="open-shift-form" onSubmit={handleOpenShift} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-foreground mb-1">Branch</label>
            <select
              value={shBranchId}
              onChange={(e) => setShBranchId(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value="">Default</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-foreground mb-1">Staff Account</label>
            <select
              value={shStaffId}
              onChange={(e) => setShStaffId(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value="">Unassigned</option>
              {staff.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.username}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-foreground mb-1">POS Register</label>
            <select
              value={shDeviceId}
              onChange={(e) => setShDeviceId(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              <option value="">Unassigned</option>
              {(regStatus?.registers || []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.terminalId} — {r.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-foreground mb-1">Opening Float (DKK)</label>
            <input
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
        title="Close & Reconcile Cash Drawer"
        subtitle={`Opening float: ${closingShiftTarget ? formatDkk(closingShiftTarget.openingFloat) : ""}`}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setClosingShiftTarget(null)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="close-shift-form"
              disabled={shiftBusy}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {shiftBusy ? "Closing..." : "Confirm Shift Close"}
            </button>
          </div>
        }
      >
        <form id="close-shift-form" onSubmit={handleCloseShift} className="space-y-3 text-xs">
          <p className="text-foreground-muted">
            Enter physical DKK counted in the drawer. The backend compares it against the opening float plus live cash receipts and logs `SHIFT_CLOSE` to the Electronic Journal.
          </p>
          <div>
            <label className="block font-semibold text-foreground mb-1">Closing Cash Counted (DKK) *</label>
            <input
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
        title="Record POS Register Heartbeat"
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setHbModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="hb-form"
              disabled={hbBusy}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
            >
              {hbBusy ? "Sending..." : "Send Heartbeat"}
            </button>
          </div>
        }
      >
        <form id="hb-form" onSubmit={handleSendHeartbeat} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-foreground mb-1">Terminal ID *</label>
              <input
                type="text"
                required
                value={hbTerminalId}
                onChange={(e) => setHbTerminalId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">Name</label>
              <input
                type="text"
                value={hbName}
                onChange={(e) => setHbName(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-foreground mb-1">Model</label>
              <input
                type="text"
                value={hbModel}
                onChange={(e) => setHbModel(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">Serial Number</label>
              <input
                type="text"
                value={hbSerial}
                onChange={(e) => setHbSerial(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-foreground mb-1">Branch</label>
              <select
                value={hbBranchId}
                onChange={(e) => setHbBranchId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">Default</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">Status</label>
              <select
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
              <label className="block font-semibold text-foreground mb-1">Synced Ver</label>
              <input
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
        title="Delete Branch"
        description={`Delete "${deleteBranchTarget?.name}"? Branches with sales or journal history are kept for bookkeeping compliance and cannot be deleted; deactivate them instead.`}
        confirmLabel="Delete Branch"
        destructive
        isBusy={deleteBusy}
      />

      {/* Edit Register Modal */}
      <ModalDrawer
        open={Boolean(editingReg)}
        onClose={() => setEditingReg(null)}
        title={`Edit Register — ${editingReg?.terminalId || ""}`}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingReg(null)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-register-form"
              disabled={savingReg}
              className="rounded-xl bg-accent px-5 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {savingReg ? "Saving..." : "Save Register"}
            </button>
          </div>
        }
      >
        <form id="edit-register-form" onSubmit={handleSaveRegister} className="space-y-3 text-xs">
          <div>
            <label htmlFor="edit-reg-name" className="block font-semibold text-foreground mb-1">
              Register Name *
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
                Branch
              </label>
              <select
                id="edit-reg-branch"
                value={editRegBranchId}
                onChange={(e) => setEditRegBranchId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">Unassigned</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-reg-status" className="block font-semibold text-foreground mb-1">
                Status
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
                Model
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
                Serial Number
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
        title="Delete POS Register"
        description={`Remove "${deleteRegTarget?.name}" (${deleteRegTarget?.terminalId})? Registers that have recorded sales are kept for compliance and cannot be deleted; set them offline instead.`}
        confirmLabel="Delete Register"
        destructive
        isBusy={deleteBusy}
      />
    </div>
  );
}
