"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime, getErrorMessage } from "@/utils/format";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import type { Branch, PosRegister, PosRole, PosStaffAccount, PosStaffSession } from "@/types/api";

interface RolePerms {
  sale: boolean;
  refund: boolean;
  discount: boolean;
  shiftClose: boolean;
}

const PERMISSION_KEYS: (keyof RolePerms)[] = ["sale", "refund", "discount", "shiftClose"];

const PERMISSION_LABELS: Record<keyof RolePerms, { label: string; hint: string }> = {
  sale: { label: "Record sales", hint: "Ring up receipts on a register" },
  refund: { label: "Issue refunds", hint: "Create linked refund receipts" },
  discount: { label: "Give discounts", hint: "Apply line discounts" },
  shiftClose: { label: "Close shifts", hint: "Count the drawer and end a shift" },
};

function parseBlob(blob: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(blob || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** Mirrors the backend's deny-by-default rule: a permission is granted only when it is exactly `true`. */
function parsePermissions(blob: string): RolePerms {
  const parsed = parseBlob(blob);
  return {
    sale: parsed.sale === true,
    refund: parsed.refund === true,
    discount: parsed.discount === true,
    shiftClose: parsed.shiftClose === true,
  };
}

function isLocked(account: PosStaffAccount): boolean {
  return Boolean(account.lockedUntil && new Date(account.lockedUntil).getTime() > Date.now());
}

export default function StaffPage() {
  const [roles, setRoles] = useState<PosRole[]>([]);
  const [staff, setStaff] = useState<PosStaffAccount[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [registers, setRegisters] = useState<PosRegister[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Staff Modal
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<PosStaffAccount | null>(null);
  const [stUsername, setStUsername] = useState("");
  const [stPassword, setStPassword] = useState("");
  const [stBranchId, setStBranchId] = useState("");
  const [stRoleId, setStRoleId] = useState("");
  const [stActive, setStActive] = useState(true);
  const [savingStaff, setSavingStaff] = useState(false);

  // Role Modal
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<PosRole | null>(null);
  const [roleName, setRoleName] = useState("");
  const [rolePerms, setRolePerms] = useState<RolePerms>({
    sale: true,
    refund: false,
    discount: false,
    shiftClose: true,
  });
  const [savingRole, setSavingRole] = useState(false);

  // POS Staff Session Tester
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginDeviceId, setLoginDeviceId] = useState("");
  const [activeSession, setActiveSession] = useState<PosStaffSession | null>(null);
  const [openSessions, setOpenSessions] = useState<PosStaffSession[]>([]);
  const [sessionBusy, setSessionBusy] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [rolesRes, staffRes, brRes, regRes, sessRes] = await Promise.all([
        api.staff.listRoles(),
        api.staff.list(),
        api.branches.list(),
        api.registers.syncStatus(),
        api.staff.listSessions(true),
      ]);
      setRoles(rolesRes.data || []);
      setStaff(staffRes.data || []);
      setBranches(brRes.data || []);
      setRegisters(regRes.data?.registers || []);
      setOpenSessions(sessRes.data || []);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to load POS staff & roles.") });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.staff.listRoles(),
      api.staff.list(),
      api.branches.list(),
      api.registers.syncStatus(),
      api.staff.listSessions(true),
    ])
      .then(([rolesRes, staffRes, brRes, regRes, sessRes]) => {
        if (!active) return;
        setRoles(rolesRes.data || []);
        setStaff(staffRes.data || []);
        setBranches(brRes.data || []);
        setRegisters(regRes.data?.registers || []);
        setOpenSessions(sessRes.data || []);
      })
      .catch((err: unknown) => {
        if (active) {
          setToast({ type: "error", message: getErrorMessage(err, "Failed to load POS staff & roles.") });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stUsername.trim().length < 2) {
      setToast({ type: "error", message: "Username must be at least 2 characters." });
      return;
    }
    if ((stPassword || !editingStaff) && stPassword.length < 4) {
      setToast({ type: "error", message: "PIN / password must be at least 4 characters." });
      return;
    }
    setSavingStaff(true);
    try {
      if (editingStaff) {
        await api.staff.update(editingStaff.id, {
          username: stUsername.trim(),
          ...(stPassword.trim() ? { password: stPassword } : {}),
          branchId: stBranchId || null,
          roleId: stRoleId || null,
          active: stActive,
        });
        setToast({ type: "success", message: `Updated staff account "${stUsername}".` });
      } else {
        await api.staff.create({
          username: stUsername.trim(),
          password: stPassword,
          branchId: stBranchId || null,
          roleId: stRoleId || null,
          active: stActive,
        });
        setToast({ type: "success", message: `Created staff account "${stUsername}".` });
      }
      setStaffModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to save staff account.") });
    } finally {
      setSavingStaff(false);
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRole(true);
    try {
      // Keep any extra keys (e.g. from a StarECR import) and overwrite only the four managed permissions.
      const base = editingRole ? parseBlob(editingRole.permissionsBlob) : {};
      const permissionsBlob = JSON.stringify({ ...base, ...rolePerms });
      if (editingRole) {
        await api.staff.updateRole(editingRole.id, {
          name: roleName.trim(),
          permissionsBlob,
        });
        setToast({ type: "success", message: `Updated role "${roleName}".` });
      } else {
        await api.staff.createRole({
          name: roleName.trim(),
          permissionsBlob,
        });
        setToast({ type: "success", message: `Created role "${roleName}".` });
      }
      setRoleModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "Failed to save POS role.") });
    } finally {
      setSavingRole(false);
    }
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSessionBusy(true);
    try {
      const res = await api.staff.loginSession({
        username: loginUsername.trim(),
        password: loginPassword,
        deviceId: loginDeviceId || null,
      });
      setActiveSession(res.data.session);
      setToast({
        type: "success",
        message: `POS Session started for ${res.data.staff.username} (logged to Electronic Journal).`,
      });
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "POS login failed.") });
    } finally {
      setSessionBusy(false);
    }
  };

  const handleStaffLogout = async () => {
    if (!activeSession) return;
    setSessionBusy(true);
    try {
      await api.staff.logoutSession(activeSession.id);
      setActiveSession(null);
      setToast({ type: "info", message: "POS staff session ended (`STAFF_LOGOUT` recorded)." });
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, "POS logout failed.") });
    } finally {
      setSessionBusy(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Staff Accounts Section */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="p-5 border-b border-border flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-foreground">POS Staff Accounts</h2>
            <p className="text-xs text-foreground-muted">
              Cashier and manager terminal logins (`scrypt`-hashed PINs, assigned to branches &amp; roles).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingStaff(null);
              setStUsername("");
              setStPassword("");
              setStBranchId(branches[0]?.id || "");
              setStRoleId(roles.find((r) => r.name === "cashier")?.id || roles[0]?.id || "");
              setStActive(true);
              setStaffModalOpen(true);
            }}
            className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
          >
            + Add Staff Account
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                <th className="p-3.5">Username</th>
                <th className="p-3.5">Role</th>
                <th className="p-3.5">Branch</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Created</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-foreground-muted">
                    Loading staff directory...
                  </td>
                </tr>
              ) : staff.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-foreground-muted">
                    No staff accounts yet. Create one or seed demo data (`cashier1` / `pin1234`).
                  </td>
                </tr>
              ) : (
                staff.map((st) => {
                  const role = roles.find((r) => r.id === st.roleId);
                  const br = branches.find((b) => b.id === st.branchId);
                  return (
                    <tr key={st.id} className="hover:bg-background-subtle">
                      <td className="p-3.5 font-mono font-bold text-foreground">{st.username}</td>
                      <td className="p-3.5 text-foreground-muted uppercase">{role?.name || "—"}</td>
                      <td className="p-3.5 text-foreground-muted">{br?.name || "All Branches"}</td>
                      <td className="p-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              st.active
                                ? "bg-success-subtle text-success-foreground"
                                : "bg-background-subtle text-foreground-muted border border-border"
                            }`}
                          >
                            {st.active ? "Active" : "Disabled"}
                          </span>
                          {isLocked(st) && (
                            <span
                              title="Too many wrong PIN attempts. Reset the PIN to unlock now."
                              className="rounded-full bg-error-subtle px-2.5 py-0.5 text-[10px] font-bold uppercase text-error-foreground"
                            >
                              Locked until {formatDateTime(st.lockedUntil)}
                            </span>
                          )}
                          {!role && (
                            <span
                              title="Without a role this account cannot record sales (deny by default)."
                              className="rounded-full bg-warning-subtle px-2.5 py-0.5 text-[10px] font-bold uppercase text-warning-foreground"
                            >
                              No role
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5 text-foreground-muted">{formatDateTime(st.createdAt)}</td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStaff(st);
                            setStUsername(st.username);
                            setStPassword("");
                            setStBranchId(st.branchId || "");
                            setStRoleId(st.roleId || "");
                            setStActive(st.active);
                            setStaffModalOpen(true);
                          }}
                          className="font-semibold text-accent hover:underline"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom 2-column grid: POS Roles + Terminal Session Simulator */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-foreground">POS Roles &amp; Permissions</h3>
              <p className="text-xs text-foreground-muted">
                Deny by default: staff can only do what their role explicitly allows.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingRole(null);
                setRoleName("");
                setRolePerms({ sale: true, refund: false, discount: false, shiftClose: true });
                setRoleModalOpen(true);
              }}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold hover:bg-card-hover"
            >
              + New Role
            </button>
          </div>

          <div className="space-y-3">
            {!loading && roles.length === 0 && (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-foreground-muted">
                No roles yet. Create a role before adding staff, or staff will not be able to record sales.
              </div>
            )}
            {roles.map((r) => {
              const p = parsePermissions(r.permissionsBlob);
              return (
                <div key={r.id} className="rounded-xl border border-border bg-background-subtle p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold uppercase text-foreground">{r.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRole(r);
                        setRoleName(r.name);
                        setRolePerms(p);
                        setRoleModalOpen(true);
                      }}
                      className="font-semibold text-accent hover:underline"
                    >
                      Edit Permissions
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PERMISSION_KEYS.map((k) => (
                      <span
                        key={k}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          p[k] ? "bg-success-subtle text-success-foreground" : "bg-card text-foreground-subtle border border-border line-through"
                        }`}
                      >
                        {PERMISSION_LABELS[k].label}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4">
          <div>
            <h3 className="text-base font-bold text-foreground">POS Terminal Session Tester</h3>
            <p className="text-xs text-foreground-muted">
              Authenticate a staff PIN session (`/api/v1/staff/sessions/login` &amp; `/logout`) and write to the Electronic Journal.
            </p>
          </div>

          {activeSession ? (
            <div className="rounded-xl border border-success/40 bg-success-subtle p-4 space-y-3 text-xs">
              <div className="font-bold text-success-foreground" role="status">Active Staff Session Running</div>
              <div className="font-mono text-foreground">Session ID: {activeSession.id}</div>
              <div className="text-foreground-muted">Started: {formatDateTime(activeSession.loginTime)}</div>
              <button
                type="button"
                disabled={sessionBusy}
                onClick={handleStaffLogout}
                className="rounded-xl bg-error px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                {sessionBusy ? "Ending..." : "End Staff Session (STAFF_LOGOUT)"}
              </button>
            </div>
          ) : (
            <form onSubmit={handleStaffLogin} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">PIN / Password</label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">POS Terminal (Optional)</label>
                <select
                  value={loginDeviceId}
                  onChange={(e) => setLoginDeviceId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                >
                  <option value="">Any Register</option>
                  {registers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.terminalId} — {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={sessionBusy}
                className="rounded-xl bg-accent px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                {sessionBusy ? "Authenticating..." : "Start POS Session (STAFF_LOGIN)"}
              </button>
            </form>
          )}

          {openSessions.length > 0 && (
            <div className="pt-3 border-t border-border space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-foreground-muted">
                Active Terminal Sessions ({openSessions.length})
              </div>
              <div className="divide-y divide-border rounded-xl border border-border bg-background-subtle">
                {openSessions.map((sess) => (
                  <div key={sess.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-foreground truncate">
                        {sess.username || sess.staffUserId}
                      </div>
                      <div className="text-[11px] text-foreground-muted">
                        Started {formatDateTime(sess.loginTime)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={sessionBusy}
                      onClick={async () => {
                        setSessionBusy(true);
                        try {
                          await api.staff.logoutSession(sess.id);
                          if (activeSession?.id === sess.id) setActiveSession(null);
                          setToast({ type: "success", message: "Staff session ended." });
                          await loadAll();
                        } catch (err: unknown) {
                          setToast({ type: "error", message: getErrorMessage(err, "Failed to end session.") });
                        } finally {
                          setSessionBusy(false);
                        }
                      }}
                      className="rounded-lg border border-error/30 bg-error-subtle px-2.5 py-1 text-[11px] font-semibold text-error hover:bg-error/20 shrink-0"
                    >
                      End Session
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Staff Account Modal */}
      <ModalDrawer
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title={editingStaff ? `Edit Staff — ${editingStaff.username}` : "New POS Staff Account"}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setStaffModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="staff-form"
              disabled={savingStaff}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {savingStaff ? "Saving..." : "Save Staff"}
            </button>
          </div>
        }
      >
        <form id="staff-form" onSubmit={handleSaveStaff} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-foreground mb-1">Username *</label>
            <input
              type="text"
              required
              value={stUsername}
              onChange={(e) => setStUsername(e.target.value)}
              placeholder="cashier2"
              minLength={2}
              maxLength={50}
              autoComplete="off"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-foreground mb-1">
              {editingStaff ? "New PIN / Password (leave blank to keep)" : "PIN / Password (min 4 chars) *"}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              minLength={4}
              maxLength={100}
              required={!editingStaff}
              value={stPassword}
              onChange={(e) => setStPassword(e.target.value)}
              placeholder="••••"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
            />
            {editingStaff && isLocked(editingStaff) && (
              <p className="mt-1 text-[11px] text-error">
                This account is locked after repeated wrong PINs. Setting a new PIN unlocks it immediately.
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-foreground mb-1">Role</label>
              <select
                value={stRoleId}
                onChange={(e) => setStRoleId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">None (cannot sell)</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-foreground mb-1">Branch</label>
              <select
                value={stBranchId}
                onChange={(e) => setStBranchId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={stActive}
              onChange={(e) => setStActive(e.target.checked)}
              className="accent-accent"
            />
            Staff account active
          </label>
        </form>
      </ModalDrawer>

      {/* Role Modal */}
      <ModalDrawer
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        title={editingRole ? `Edit Role — ${editingRole.name}` : "New POS Role"}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRoleModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="role-form"
              disabled={savingRole}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {savingRole ? "Saving..." : "Save Role"}
            </button>
          </div>
        }
      >
        <form id="role-form" onSubmit={handleSaveRole} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-foreground mb-1">Role Name *</label>
            <input
              type="text"
              required
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="supervisor"
              maxLength={50}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="font-semibold text-foreground mb-1">Permissions</legend>
            <p className="text-[11px] text-foreground-muted">Anything left unchecked is denied on the POS.</p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {PERMISSION_KEYS.map((key) => (
                <label
                  key={key}
                  className="flex items-start gap-2 rounded-xl border border-border bg-background-subtle px-3 py-2.5 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={rolePerms[key]}
                    onChange={(e) => setRolePerms((prev) => ({ ...prev, [key]: e.target.checked }))}
                    className="mt-0.5 accent-accent"
                  />
                  <span>
                    <span className="block font-semibold text-foreground">{PERMISSION_LABELS[key].label}</span>
                    <span className="block text-[11px] text-foreground-muted">{PERMISSION_LABELS[key].hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </form>
      </ModalDrawer>
    </div>
  );
}
