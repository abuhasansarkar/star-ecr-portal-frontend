"use client";

import React, { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate, formatDateTime, getErrorMessage } from "@/utils/format";
import { ApiError } from "@/lib/api";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import type { Branch, PosRegister, PosRole, PosStaffAccount, PosStaffSession, StaffLoginRefusal, StaffLoginResult, StaffLoginWarning } from "@/types/api";

import { useT } from "@/i18n";
import { TableSkeleton } from "@/components/ui/primitives";
import { ALL_DAYS, WEEKDAYS, dayOn, describeHours, expiryDayInput, isStaffExpired, timeAgo, toggleDay } from "@/utils/staffAccess";
const PERMISSION_KEYS = [
  "sale",
  "refund",
  "discount",
  "shiftClose",
  "cashInOut",
  "customerBalance",
  "catalogEdit",
  "systemSettings",
  "fullControl",
] as const;
type PermissionKey = (typeof PERMISSION_KEYS)[number];
type RolePerms = Record<PermissionKey, boolean>;

const PERMISSION_LABELS: Record<PermissionKey, { label: string; hint: string }> = {
  sale: { label: "Record sales", hint: "Ring up receipts on a register" },
  refund: { label: "Issue refunds", hint: "Create linked refund receipts" },
  discount: { label: "Give discounts", hint: "Apply line discounts" },
  shiftClose: { label: "Close shifts", hint: "Count the drawer and end a shift" },
  cashInOut: { label: "Add / remove cash", hint: "Put cash into or take cash out of the drawer" },
  customerBalance: { label: "Add / remove customer points", hint: "Give rewards and correct loyalty points" },
  catalogEdit: { label: "Update categories and products", hint: "Change names, prices and categories on the till" },
  systemSettings: { label: "Configure system settings", hint: "Printer, receipt and till settings" },
  fullControl: { label: "Full control", hint: "Every right above, including future ones" },
};

const NEW_ROLE_PERMS: RolePerms = Object.fromEntries(PERMISSION_KEYS.map((k) => [k, k === "sale" || k === "shiftClose"])) as RolePerms;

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
  return Object.fromEntries(PERMISSION_KEYS.map((k) => [k, parsed[k] === true])) as RolePerms;
}

/** Full control grants every right, like the backend. */
const grants = (p: RolePerms, k: PermissionKey) => p.fullControl || p[k];

function isLocked(account: PosStaffAccount): boolean {
  return Boolean(account.lockedUntil && new Date(account.lockedUntil).getTime() > Date.now());
}

export default function StaffPage() {
  const { t } = useT();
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
  // Real name: the SAF-T export lists every employee by first and last name.
  const [stFirstName, setStFirstName] = useState("");
  const [stLastName, setStLastName] = useState("");
  const [stPassword, setStPassword] = useState("");
  const [stBranchId, setStBranchId] = useState("");
  const [stRoleId, setStRoleId] = useState("");
  const [stActive, setStActive] = useState(true);
  const [stExpiry, setStExpiry] = useState("");
  const [stDays, setStDays] = useState(ALL_DAYS);
  const [stFrom, setStFrom] = useState("");
  const [stTo, setStTo] = useState("");
  const [savingStaff, setSavingStaff] = useState(false);

  // Role Modal
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<PosRole | null>(null);
  const [roleName, setRoleName] = useState("");
  const [rolePerms, setRolePerms] = useState<RolePerms>(NEW_ROLE_PERMS);
  const [savingRole, setSavingRole] = useState(false);

  // POS Staff Session Tester
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginDeviceId, setLoginDeviceId] = useState("");
  const [testResult, setTestResult] = useState<StaffLoginResult | null>(null);
  const [testError, setTestError] = useState<{ title: string; detail: string } | null>(null);
  const activeSession = testResult?.session ?? null;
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
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to load POS staff & roles.")) });
    } finally {
      setLoading(false);
    }
  }, [t]);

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
          setToast({ type: "error", message: getErrorMessage(err, t("Failed to load POS staff & roles.")) });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stUsername.trim().length < 2) {
      setToast({ type: "error", message: t("Username must be at least 2 characters.") });
      return;
    }
    if ((stPassword || !editingStaff) && stPassword.length < 4) {
      setToast({ type: "error", message: t("PIN / password must be at least 4 characters.") });
      return;
    }
    if (Boolean(stFrom) !== Boolean(stTo)) {
      setToast({ type: "error", message: t("Give both a from and a to time, or neither.") });
      return;
    }
    if (stDays === 0) {
      setToast({ type: "error", message: t("Choose at least one day.") });
      return;
    }
    const access = { expiresAt: stExpiry || null, loginDays: stDays, loginFrom: stFrom || null, loginTo: stTo || null };
    setSavingStaff(true);
    try {
      if (editingStaff) {
        await api.staff.update(editingStaff.id, {
          username: stUsername.trim(),
          firstName: stFirstName.trim() || null,
          lastName: stLastName.trim() || null,
          ...(stPassword.trim() ? { password: stPassword } : {}),
          branchId: stBranchId || null,
          roleId: stRoleId || null,
          active: stActive,
          ...access,
        });
        setToast({ type: "success", message: t("Updated staff account \"{stUsername}\".", { stUsername }) });
      } else {
        await api.staff.create({
          username: stUsername.trim(),
          firstName: stFirstName.trim() || null,
          lastName: stLastName.trim() || null,
          password: stPassword,
          branchId: stBranchId || null,
          roleId: stRoleId || null,
          active: stActive,
          ...access,
        });
        setToast({ type: "success", message: t("Created staff account \"{stUsername}\".", { stUsername }) });
      }
      setStaffModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to save staff account.")) });
    } finally {
      setSavingStaff(false);
    }
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRole(true);
    try {
      // Keep any extra keys (e.g. from a StarECR import) and overwrite only the managed permissions.
      const base = editingRole ? parseBlob(editingRole.permissionsBlob) : {};
      const permissionsBlob = JSON.stringify({ ...base, ...rolePerms });
      if (editingRole) {
        await api.staff.updateRole(editingRole.id, {
          name: roleName.trim(),
          permissionsBlob,
        });
        setToast({ type: "success", message: t("Updated role \"{roleName}\".", { roleName }) });
      } else {
        await api.staff.createRole({
          name: roleName.trim(),
          permissionsBlob,
        });
        setToast({ type: "success", message: t("Created role \"{roleName}\".", { roleName }) });
      }
      setRoleModalOpen(false);
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to save POS role.")) });
    } finally {
      setSavingRole(false);
    }
  };

  /** Plain-language explanation of a refused test login, from the server's reason code. */
  const explainRefusal = (err: unknown, username: string): { title: string; detail: string } => {
    const info = (err instanceof ApiError && Array.isArray(err.errors) ? err.errors[0] : null) as
      | ({ code?: StaffLoginRefusal } & Record<string, unknown>)
      | null;
    switch (info?.code) {
      case "STAFF_BAD_CREDENTIALS":
        return {
          title: t("Wrong username or PIN"),
          detail: t("Check the spelling of the username and the PIN. After 5 wrong PINs the account is locked for 15 minutes."),
        };
      case "STAFF_LOCKED":
        return {
          title: t("Locked after 5 wrong PINs"),
          detail: t("The account opens again at {time}. Until then nobody can log in with it, not even with the right PIN.", { time: formatDateTime(String(info.lockedUntil ?? "")) }),
        };
      case "STAFF_INACTIVE":
        return {
          title: t("The account is switched off"),
          detail: t("The PIN is right, but {username} is set to inactive. Edit the account and tick Active to let them log in.", { username }),
        };
      case "STAFF_EXPIRED":
        return {
          title: t("The account has expired"),
          detail: t("The PIN is right, but the account only worked until {date}. Edit the account to extend or remove the end date.", {
            date: formatDate(`${expiryDayInput(String(info.expiresAt ?? ""))}T12:00:00`),
          }),
        };
      case "STAFF_OUTSIDE_HOURS": {
        const when = describeHours(
          { loginDays: (info.loginDays as number | null) ?? null, loginFrom: (info.loginFrom as string | null) ?? null, loginTo: (info.loginTo as string | null) ?? null },
          t
        );
        return {
          title: t("Outside the allowed login times"),
          detail: t("The PIN is right, but {username} may only log in {when} (Danish time). Edit the account to change the times.", { username, when }),
        };
      }
      case "STAFF_OTHER_BRANCH":
        return {
          title: t("Register in another branch"),
          detail: t("The PIN is right, but {username} belongs to another branch, and Settings only lets cashiers log in on their own branch.", { username }),
        };
      case "REGISTER_NOT_FOUND":
        return { title: t("Register not found"), detail: t("The chosen register no longer exists. Reload the page and choose another one.") };
      default:
        return { title: t("The test login failed"), detail: getErrorMessage(err, t("POS login failed.")) };
    }
  };

  const WARNING_TEXT: Record<StaffLoginWarning, string> = {
    NO_ROLE: "This cashier has no role, so the till will refuse every action. Give them a role.",
    NO_SALE_RIGHT: "The role does not include Record sales, so this cashier cannot sell.",
    REGISTER_OTHER_BRANCH: "The register belongs to another branch than the cashier.",
    REGISTER_OFFLINE: "The register has not been in contact for more than 10 minutes. Check that it is switched on and online.",
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSessionBusy(true);
    setTestError(null);
    try {
      const res = await api.staff.loginSession({
        username: loginUsername.trim(),
        password: loginPassword,
        deviceId: loginDeviceId || null,
      });
      setTestResult(res.data);
      setLoginPassword("");
      await loadAll();
    } catch (err: unknown) {
      setTestResult(null);
      setTestError(explainRefusal(err, loginUsername.trim()));
    } finally {
      setSessionBusy(false);
    }
  };

  const handleStaffLogout = async () => {
    if (!activeSession) return;
    setSessionBusy(true);
    try {
      await api.staff.logoutSession(activeSession.id);
      setTestResult(null);
      setToast({ type: "info", message: t("Test login ended. The logout is recorded in the electronic journal.") });
      await loadAll();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("POS logout failed.")) });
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
            <h2 className="text-base font-bold text-foreground">{t("POS Staff Accounts")}</h2>
            <p className="text-xs text-foreground-muted">
              {t("Each cashier logs in at the till with a username and PIN. Their role decides what they may do.")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingStaff(null);
              setStUsername("");
              setStFirstName("");
              setStLastName("");
              setStPassword("");
              setStBranchId(branches[0]?.id || "");
              setStRoleId(roles.find((r) => r.name === "cashier")?.id || roles[0]?.id || "");
              setStActive(true);
              setStExpiry("");
              setStDays(ALL_DAYS);
              setStFrom("");
              setStTo("");
              setStaffModalOpen(true);
            }}
            className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white"
          >
            {t("+ Add Staff Account")}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                <th className="p-3.5">{t("Username")}</th>
                <th className="p-3.5">{t("Role")}</th>
                <th className="p-3.5">{t("Branch")}</th>
                <th className="p-3.5">{t("Status")}</th>
                <th className="p-3.5">{t("Access")}</th>
                <th className="p-3.5">{t("Created")}</th>
                <th className="p-3.5 text-right">{t("Action")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <TableSkeleton rows={4} cols={7} />
              ) : staff.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-foreground-muted">
                    No staff accounts yet. Create one or seed demo data (`cashier1` / `pin1234`).
                  </td>
                </tr>
              ) : (
                staff.map((st) => {
                  const role = roles.find((r) => r.id === st.roleId);
                  const br = branches.find((b) => b.id === st.branchId);
                  return (
                    <tr key={st.id} className="hover:bg-background-subtle">
                      <td className="p-3.5">
                        <div className="font-mono font-bold text-foreground">{st.username}</div>
                        {st.firstName || st.lastName ? (
                          <div className="text-foreground-muted">{[st.firstName, st.lastName].filter(Boolean).join(" ")}</div>
                        ) : (
                          <div className="text-warning-foreground">{t("Name missing (needed for SAF-T)")}</div>
                        )}
                      </td>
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
                            {st.active ? t("Active") : t("Disabled")}
                          </span>
                          {isLocked(st) && (
                            <span
                              title={t("Too many wrong PIN attempts. Reset the PIN to unlock now.")}
                              className="rounded-full bg-error-subtle px-2.5 py-0.5 text-[10px] font-bold uppercase text-error-foreground"
                            >
                              {t("Locked until")} {formatDateTime(st.lockedUntil)}
                            </span>
                          )}
                          {isStaffExpired(st) && (
                            <span className="rounded-full bg-error-subtle px-2.5 py-0.5 text-[10px] font-bold uppercase text-error-foreground">
                              {t("Expired")}
                            </span>
                          )}
                          {!role && (
                            <span
                              title={t("Without a role this account cannot record sales (deny by default).")}
                              className="rounded-full bg-warning-subtle px-2.5 py-0.5 text-[10px] font-bold uppercase text-warning-foreground"
                            >
                              {t("No role")}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5 text-foreground-muted">
                        {st.expiresAt ? (
                          <div className={isStaffExpired(st) ? "text-error" : ""}>
                            {t("Until {date}", { date: expiryDayInput(st.expiresAt).split("-").reverse().join(".") })}
                          </div>
                        ) : null}
                        {describeHours(st, t) ? <div>{describeHours(st, t)}</div> : null}
                        {!st.expiresAt && !describeHours(st, t) ? t("Always") : null}
                      </td>
                      <td className="p-3.5 text-foreground-muted">{formatDateTime(st.createdAt)}</td>
                      <td className="p-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStaff(st);
                            setStUsername(st.username);
                            setStFirstName(st.firstName || "");
                            setStLastName(st.lastName || "");
                            setStPassword("");
                            setStBranchId(st.branchId || "");
                            setStRoleId(st.roleId || "");
                            setStActive(st.active);
                            setStExpiry(expiryDayInput(st.expiresAt));
                            setStDays(st.loginDays ?? ALL_DAYS);
                            setStFrom(st.loginFrom ?? "");
                            setStTo(st.loginTo ?? "");
                            setStaffModalOpen(true);
                          }}
                          className="font-semibold text-accent hover:underline"
                        >
                          {t("Edit")}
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
              <h3 className="text-base font-bold text-foreground">{t("Till roles and rights")}</h3>
              <p className="text-xs text-foreground-muted">
                {t("Deny by default: staff can only do what their role explicitly allows.")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingRole(null);
                setRoleName("");
                setRolePerms(NEW_ROLE_PERMS);
                setRoleModalOpen(true);
              }}
              className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold hover:bg-card-hover"
            >
              {t("+ New Role")}
            </button>
          </div>

          <div className="space-y-3">
            {!loading && roles.length === 0 && (
              <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-foreground-muted">
                {t("No roles yet. Create a role before adding staff, or staff will not be able to record sales.")}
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
                      {t("Edit Permissions")}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PERMISSION_KEYS.map((k) => (
                      <span
                        key={k}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          grants(p, k) ? "bg-success-subtle text-success-foreground" : "bg-card text-foreground-subtle border border-border line-through"
                        }`}
                      >
                        {t(PERMISSION_LABELS[k].label)}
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
            <h3 className="text-base font-bold text-foreground">{t("Test cashier login")}</h3>
            <p className="text-xs text-foreground-muted">
              {t("Check that a cashier's username, PIN and role work before they use the till. The test logs in like a till does, and the login and logout are recorded in the electronic journal.")}
            </p>
          </div>

          {testResult ? (
            <div className="rounded-xl border border-success/40 bg-success-subtle p-4 space-y-3 text-xs" role="status">
              <div className="font-bold text-success-foreground">{t("{username} is logged in", { username: testResult.staff.username })}</div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt className="font-semibold text-foreground-muted">{t("Role")}</dt>
                <dd className="text-foreground">{testResult.role ? testResult.role.name : t("No role")}</dd>
                {testResult.role ? (
                  <>
                    <dt className="font-semibold text-foreground-muted">{t("May")}</dt>
                    <dd className="text-foreground">
                      {testResult.role.rights.length ? testResult.role.rights.map((r) => t(PERMISSION_LABELS[r as PermissionKey]?.label ?? r)).join(", ") : t("Nothing")}
                    </dd>
                  </>
                ) : null}
                <dt className="font-semibold text-foreground-muted">{t("Register")}</dt>
                <dd className="text-foreground">
                  {testResult.register ? `${testResult.register.name} (${testResult.register.terminalId})` : t("No register chosen")}
                </dd>
                {testResult.register ? (
                  <>
                    <dt className="font-semibold text-foreground-muted">{t("Last contact")}</dt>
                    <dd className="text-foreground" title={testResult.register.lastHeartbeatAt ? formatDateTime(testResult.register.lastHeartbeatAt) : undefined}>
                      {testResult.register.lastHeartbeatAt ? timeAgo(testResult.register.lastHeartbeatAt, t) : t("Never connected")}
                    </dd>
                  </>
                ) : null}
                <dt className="font-semibold text-foreground-muted">{t("Started")}</dt>
                <dd className="text-foreground">{formatDateTime(testResult.session.loginTime)}</dd>
              </dl>
              {testResult.warnings.length ? (
                <ul className="space-y-1 rounded-lg border border-warning/40 bg-warning-subtle p-2 text-warning-foreground">
                  {testResult.warnings.map((w) => (
                    <li key={w}>⚠ {t(WARNING_TEXT[w] ?? w)}</li>
                  ))}
                </ul>
              ) : null}
              <button
                type="button"
                disabled={sessionBusy}
                onClick={handleStaffLogout}
                className="rounded-xl bg-error px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                {sessionBusy ? t("Ending...") : t("End test login")}
              </button>
            </div>
          ) : (
            <form onSubmit={handleStaffLogin} className="space-y-3 text-xs">
              {testError ? (
                <div role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3">
                  <p className="font-bold text-error">{testError.title}</p>
                  <p className="mt-0.5 text-foreground">{testError.detail}</p>
                </div>
              ) : null}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="staff-username" className="block font-semibold text-foreground mb-1">{t("Username")}</label>
                  <input id="staff-username"
                    type="text"
                    required
                    autoComplete="off"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="staff-pin-password" className="block font-semibold text-foreground mb-1">{t("PIN / Password")}</label>
                  <input id="staff-pin-password"
                    type="password"
                    required
                    autoComplete="off"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="staff-pos-terminal-optional" className="block font-semibold text-foreground mb-1">{t("Register (optional)")}</label>
                <select id="staff-pos-terminal-optional"
                  value={loginDeviceId}
                  onChange={(e) => setLoginDeviceId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2"
                >
                  <option value="">{t("No particular register")}</option>
                  {registers.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.terminalId}) · {r.lastHeartbeatAt ? t("last contact {when}", { when: timeAgo(r.lastHeartbeatAt, t) }) : t("never connected")}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={sessionBusy}
                className="rounded-xl bg-accent px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                {sessionBusy ? t("Testing...") : t("Test login")}
              </button>
            </form>
          )}

          {openSessions.length > 0 && (
            <div className="pt-3 border-t border-border space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-foreground-muted">
                {t("Active Terminal Sessions (")}{openSessions.length})
              </div>
              <div className="divide-y divide-border rounded-xl border border-border bg-background-subtle">
                {openSessions.map((sess) => (
                  <div key={sess.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-foreground truncate">
                        {sess.username || sess.staffUserId}
                      </div>
                      <div className="text-[11px] text-foreground-muted">
                        {t("Started")} {formatDateTime(sess.loginTime)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={sessionBusy}
                      onClick={async () => {
                        setSessionBusy(true);
                        try {
                          await api.staff.logoutSession(sess.id);
                          if (activeSession?.id === sess.id) setTestResult(null);
                          setToast({ type: "success", message: t("Staff session ended.") });
                          await loadAll();
                        } catch (err: unknown) {
                          setToast({ type: "error", message: getErrorMessage(err, t("Failed to end session.")) });
                        } finally {
                          setSessionBusy(false);
                        }
                      }}
                      className="rounded-lg border border-error/30 bg-error-subtle px-2.5 py-1 text-[11px] font-semibold text-error hover:bg-error/20 shrink-0"
                    >
                      {t("End Session")}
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
        title={editingStaff ? t("Edit Staff — {username}", { username: editingStaff.username }) : t("New POS Staff Account")}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setStaffModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              {t("Cancel")}
            </button>
            <button
              type="submit"
              form="staff-form"
              disabled={savingStaff}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {savingStaff ? t("Saving...") : t("Save Staff")}
            </button>
          </div>
        }
      >
        <form id="staff-form" onSubmit={handleSaveStaff} className="space-y-3 text-xs">
          <div>
            <label htmlFor="staff-username-2" className="block font-semibold text-foreground mb-1">{t("Username *")}</label>
            <input id="staff-username-2"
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
          <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="staff-first-name" className="block font-semibold text-foreground mb-1">{t("First name")}</label>
            <input id="staff-first-name"
              type="text"
              value={stFirstName}
              onChange={(e) => setStFirstName(e.target.value)}
              maxLength={50}
              autoComplete="given-name"
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="staff-last-name" className="block font-semibold text-foreground mb-1">{t("Last name")}</label>
            <input id="staff-last-name"
              type="text"
              value={stLastName}
              onChange={(e) => setStLastName(e.target.value)}
              maxLength={100}
              autoComplete="family-name"
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          </div>
          <p className="text-foreground-muted">{t("The real name is required in the SAF-T export to SKAT.")}</p>
          <div>
            <label htmlFor="staff-new-pin" className="block font-semibold text-foreground mb-1">
              {editingStaff ? t("New PIN / Password (leave blank to keep)") : t("PIN / Password (min 4 chars) *")}
            </label>
            <input id="staff-new-pin"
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
                {t("This account is locked after repeated wrong PINs. Setting a new PIN unlocks it immediately.")}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="staff-role" className="block font-semibold text-foreground mb-1">{t("Role")}</label>
              <select id="staff-role"
                value={stRoleId}
                onChange={(e) => setStRoleId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">{t("None (cannot sell)")}</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="staff-branch" className="block font-semibold text-foreground mb-1">{t("Branch")}</label>
              <select id="staff-branch"
                value={stBranchId}
                onChange={(e) => setStBranchId(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">{t("All Branches")}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <fieldset className="space-y-3 rounded-xl border border-border p-3">
            <legend className="px-1 font-semibold text-foreground">{t("Access limits (optional)")}</legend>
            <div>
              <label htmlFor="staff-expiry" className="block font-semibold text-foreground mb-1">{t("Account works until")}</label>
              <div className="flex gap-2">
                <input
                  id="staff-expiry"
                  type="date"
                  value={stExpiry}
                  onChange={(e) => setStExpiry(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono"
                />
                {stExpiry ? (
                  <button type="button" onClick={() => setStExpiry("")} className="shrink-0 rounded-xl border border-border px-3 font-semibold">
                    {t("No end date")}
                  </button>
                ) : null}
              </div>
              <p className="mt-1 text-[11px] text-foreground-muted">{t("Leave empty for no end date. The account stops at midnight after this day (Danish time).")}</p>
            </div>
            <div role="group" aria-label={t("Allowed days")}>
              <div className="mb-1 font-semibold text-foreground">{t("Allowed days")}</div>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((d, i) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={dayOn(stDays, i)}
                    onClick={() => setStDays((m) => toggleDay(m, i))}
                    className={`rounded-lg px-2.5 py-1.5 font-semibold ${
                      dayOn(stDays, i) ? "bg-accent text-white" : "border border-border text-foreground-muted hover:text-foreground"
                    }`}
                  >
                    {t(d)}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="staff-from" className="block font-semibold text-foreground mb-1">{t("Log in from")}</label>
                <input id="staff-from" type="time" value={stFrom} onChange={(e) => setStFrom(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
              </div>
              <div>
                <label htmlFor="staff-to" className="block font-semibold text-foreground mb-1">{t("Log in until")}</label>
                <input id="staff-to" type="time" value={stTo} onChange={(e) => setStTo(e.target.value)} className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
              </div>
            </div>
            <p className="text-[11px] text-foreground-muted">{t("Danish time. Leave both empty for any time. 22:00–02:00 crosses midnight. The limits apply when the cashier logs in at the till.")}</p>
          </fieldset>
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={stActive}
              onChange={(e) => setStActive(e.target.checked)}
              className="accent-accent"
            />
            {t("Staff account active")}
          </label>
        </form>
      </ModalDrawer>

      {/* Role Modal */}
      <ModalDrawer
        open={roleModalOpen}
        onClose={() => setRoleModalOpen(false)}
        title={editingRole ? t("Edit Role — {name}", { name: editingRole.name }) : t("New POS Role")}
        variant="modal"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRoleModalOpen(false)}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold"
            >
              {t("Cancel")}
            </button>
            <button
              type="submit"
              form="role-form"
              disabled={savingRole}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {savingRole ? t("Saving...") : t("Save Role")}
            </button>
          </div>
        }
      >
        <form id="role-form" onSubmit={handleSaveRole} className="space-y-4 text-xs">
          <div>
            <label htmlFor="staff-role-name" className="block font-semibold text-foreground mb-1">{t("Role Name *")}</label>
            <input id="staff-role-name"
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
            <legend className="font-semibold text-foreground mb-1">{t("Permissions")}</legend>
            <p className="text-[11px] text-foreground-muted">{t("Anything left unchecked is denied on the POS.")}</p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {PERMISSION_KEYS.map((key) => (
                <label
                  key={key}
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 cursor-pointer ${
                    key === "fullControl" ? "border-accent/40 bg-accent/5 sm:col-span-2" : "border-border bg-background-subtle"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={grants(rolePerms, key)}
                    disabled={key !== "fullControl" && rolePerms.fullControl}
                    onChange={(e) => setRolePerms((prev) => ({ ...prev, [key]: e.target.checked }))}
                    className="mt-0.5 accent-accent"
                  />
                  <span>
                    <span className="block font-semibold text-foreground">{t(PERMISSION_LABELS[key].label)}</span>
                    <span className="block text-[11px] text-foreground-muted">{t(PERMISSION_LABELS[key].hint)}</span>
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
