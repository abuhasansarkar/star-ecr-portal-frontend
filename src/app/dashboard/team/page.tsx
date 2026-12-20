"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks";
import { formatDate, formatDateTime, getErrorMessage } from "@/utils/format";
import { danishDayEndIso, expiryDayInput, timeAgo } from "@/utils/staffAccess";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import ModalDrawer from "@/components/ui/ModalDrawer";
import type { TeamMember, TeamOverview, TeamRole } from "@/types/api";
import { useRefreshKey } from "@/components/dashboard/RefreshContext";
import { useT } from "@/i18n";
import { TableSkeleton } from "@/components/ui/primitives";

const ROLE_INFO: Record<TeamRole, { label: string; description: string }> = {
  administrator: {
    label: "Administrator",
    description: "Everything except billing, company identity (CVR, Google onboarding) and other administrators.",
  },
  manager: {
    label: "Manager",
    description: "Runs the shop: catalog, sales, refunds, shifts, staff, devices and reports. Cannot manage the team or company identity.",
  },
  supervisor: {
    label: "Supervisor",
    description: "Operations: sales, shifts, refunds, stock movements, customers and points, X/Z reports, notifications, plus all reads.",
  },
  accountant: {
    label: "Accountant",
    description: "Read-only access to sales, journal and reports, and can generate SAF-T exports.",
  },
};
const ROLES = Object.keys(ROLE_INFO) as TeamRole[];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Today as YYYY-MM-DD in Danish time: the earliest "access until" day that still gives access. */
const todayDk = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Copenhagen" });

type MemberStatus = "active" | "suspended" | "expired" | "removed";
function memberStatus(m: TeamMember, now = Date.now()): MemberStatus {
  if (m.disabledAt) return "removed";
  if (m.suspendedAt) return "suspended";
  if (m.accessExpiresAt && new Date(m.accessExpiresAt).getTime() <= now) return "expired";
  return "active";
}

const STATUS_STYLE: Record<MemberStatus, string> = {
  active: "bg-success-subtle text-success-foreground",
  suspended: "bg-warning-subtle text-warning-foreground",
  expired: "bg-error-subtle text-error",
  removed: "bg-background-subtle text-foreground-muted",
};
const STATUS_LABEL: Record<MemberStatus, string> = {
  active: "Active",
  suspended: "Suspended",
  expired: "Access ended",
  removed: "Removed",
};

interface InviteDraft {
  name: string;
  email: string;
  role: TeamRole;
  until: string;
}

export default function TeamPage() {
  const { t } = useT();
  const { user } = useAuth();
  const refreshKey = useRefreshKey();
  const isOwner = user?.role !== "team";
  // Administrators manage the team too, but cannot create, change or remove administrators.
  const isAdministrator = user?.role === "team" && user?.teamRole === "administrator";
  const canManage = isOwner || isAdministrator;
  const assignableRoles = isAdministrator ? ROLES.filter((r) => r !== "administrator") : ROLES;
  const mayManageRole = (r: TeamRole) => !isAdministrator || r !== "administrator";
  const [data, setData] = useState<TeamOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [draft, setDraft] = useState<InviteDraft>({ name: "", email: "", role: "manager", until: "" });
  const [confirmInvite, setConfirmInvite] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);

  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [editRole, setEditRole] = useState<TeamRole>("manager");
  const [editUntil, setEditUntil] = useState("");
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    if (!canManage) return;
    let active = true;
    api.team
      .list()
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (active) setLoadError(getErrorMessage(err, t("Could not load your team.")));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey, refreshKey, canManage, t]);

  if (!canManage) {
    return (
      <div className="p-8 max-w-xl mx-auto text-center text-sm text-foreground-muted">
        {t("Only the account owner and administrators can manage team access.")}
      </div>
    );
  }

  const roleLabel = (r: TeamRole) => t(ROLE_INFO[r]?.label ?? r);
  const lastDay = (iso: string | null) => (iso ? formatDate(`${expiryDayInput(iso)}T12:00:00`) : null);

  /** Step 1: check the form, then ask for confirmation. */
  const reviewInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.name.trim().length < 2) {
      setToast({ type: "error", message: t("Enter the person's name.") });
      return;
    }
    if (!EMAIL_RE.test(draft.email.trim())) {
      setToast({ type: "error", message: t("Enter a valid email address.") });
      return;
    }
    if (draft.until && draft.until < todayDk()) {
      setToast({ type: "error", message: t("The access end date cannot be in the past.") });
      return;
    }
    setConfirmInvite(true);
  };

  /** Step 2: send it. */
  const sendInvite = async () => {
    setInviting(true);
    try {
      const res = await api.team.invite({
        name: draft.name.trim(),
        email: draft.email.trim(),
        role: draft.role,
        accessExpiresAt: draft.until ? danishDayEndIso(draft.until) : null,
      });
      setDevLink(res.data.devLink ?? null);
      setToast(
        res.data.delivered
          ? { type: "success", message: t("Invitation sent to {email}.", { email: res.data.email }) }
          : { type: "info", message: t("Email is not configured, so the invitation was not emailed. Share the link below.") }
      );
      setDraft({ name: "", email: "", role: draft.role, until: "" });
      setConfirmInvite(false);
      reload();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not send the invitation.")) });
      setConfirmInvite(false);
    } finally {
      setInviting(false);
    }
  };

  const act = async (fn: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await fn();
      setToast({ type: "success", message: success });
      reload();
      return true;
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Action failed.")) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (m: TeamMember) => {
    setEditing(m);
    setEditRole(m.role);
    setEditUntil(expiryDayInput(m.accessExpiresAt));
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (editUntil && editUntil < todayDk() && editUntil !== expiryDayInput(editing.accessExpiresAt)) {
      setToast({ type: "error", message: t("The access end date cannot be in the past.") });
      return;
    }
    const changes: { role?: TeamRole; accessExpiresAt?: string | null } = {};
    if (editRole !== editing.role) changes.role = editRole;
    if (editUntil !== expiryDayInput(editing.accessExpiresAt)) changes.accessExpiresAt = editUntil ? danishDayEndIso(editUntil) : null;
    if (!Object.keys(changes).length) {
      setEditing(null);
      return;
    }
    const ok = await act(() => api.team.updateMemberFull(editing.id, changes), t("Changes to {name} saved.", { name: editing.name }));
    if (ok) setEditing(null);
  };

  const toggleSuspend = async (m: TeamMember) => {
    const suspend = !m.suspendedAt;
    const ok = await act(
      () => api.team.updateMemberFull(m.id, { suspended: suspend }),
      suspend ? t("{name} is suspended and has been signed out.", { name: m.name }) : t("{name} can sign in again.", { name: m.name })
    );
    if (ok) setEditing(null);
  };

  const members = data?.members ?? [];
  const current = members.filter((m) => !m.disabledAt);
  const input = "w-full rounded-xl border border-border bg-background px-3 py-2";

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-6xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <form onSubmit={reviewInvite} className="lg:col-span-2 rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4 text-xs" noValidate>
          <div>
            <h2 className="text-base font-bold text-foreground">{t("Invite a team member")}</h2>
            <p className="text-foreground-muted">{t("They get their own login, so you never share your password. Everything they change is logged with their name.")}</p>
            {isAdministrator ? (
              <p className="mt-1 text-foreground-muted">{t("As an administrator you can manage everyone except administrators. Only the account owner can add or change an administrator.")}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="invite-name" className="block font-semibold text-foreground mb-1">{t("Name")}</label>
            <input id="invite-name" value={draft.name} maxLength={100} autoComplete="off" onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} placeholder={t("e.g. Mette Hansen")} className={input} />
          </div>
          <div>
            <label htmlFor="invite-email" className="block font-semibold text-foreground mb-1">{t("Email")}</label>
            <input id="invite-email" type="email" value={draft.email} maxLength={254} autoComplete="off" onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} placeholder={t("colleague@company.dk")} className={input} />
          </div>
          <fieldset className="space-y-2">
            <legend className="font-semibold text-foreground mb-1">{t("Role")}</legend>
            {assignableRoles.map((r) => (
              <label key={r} className={`flex gap-2 rounded-xl border p-3 cursor-pointer ${draft.role === r ? "border-accent bg-accent-subtle" : "border-border"}`}>
                <input type="radio" name="invite-role" value={r} checked={draft.role === r} onChange={() => setDraft((d) => ({ ...d, role: r }))} className="mt-0.5 accent-accent" />
                <span>
                  <span className="block font-semibold text-foreground">{roleLabel(r)}</span>
                  <span className="text-foreground-muted">{t(ROLE_INFO[r].description)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <div>
            <label htmlFor="invite-until" className="block font-semibold text-foreground mb-1">{t("Access until (optional)")}</label>
            <input id="invite-until" type="date" value={draft.until} min={todayDk()} onChange={(e) => setDraft((d) => ({ ...d, until: e.target.value }))} className={input} />
            <p className="mt-1 text-foreground-muted">{t("Leave empty for access with no end date. Access ends at midnight after this day; you get an alert.")}</p>
          </div>
          <button type="submit" disabled={inviting} className="w-full rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent/90 disabled:opacity-50">
            {t("Send invitation")}
          </button>
          {devLink ? (
            <div className="rounded-xl border border-border bg-background-subtle p-3">
              <p className="font-semibold text-foreground">{t("Invitation link (development)")}</p>
              <p className="break-all font-mono text-[11px] text-foreground-muted" data-testid="dev-invite-link">{devLink}</p>
            </div>
          ) : null}
        </form>

        <div className="lg:col-span-3 space-y-6">
          {loadError ? (
            <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs text-error">{loadError}</p>
          ) : null}

          <section className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden" aria-labelledby="members-title">
            <h2 id="members-title" className="p-5 pb-3 text-base font-bold text-foreground">{t("Team members ({count})", { count: current.length })}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-y border-border bg-background-subtle text-[11px] font-bold uppercase text-foreground-muted">
                    <th className="p-3">{t("Person")}</th>
                    <th className="p-3">{t("Role")}</th>
                    <th className="p-3">{t("Status")}</th>
                    <th className="p-3">{t("Last login")}</th>
                    <th className="p-3">2FA</th>
                    <th className="p-3 text-right">{t("Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loading && !data ? (
                    <TableSkeleton rows={3} cols={6} />
                  ) : members.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-foreground-muted">{t("No team members yet.")}</td>
                    </tr>
                  ) : (
                    members.map((m) => {
                      const status = memberStatus(m);
                      return (
                        <tr key={m.id} className={status === "removed" ? "opacity-60" : "hover:bg-background-subtle"}>
                          <td className="p-3">
                            <span className="block font-semibold text-foreground">{m.name}</span>
                            <span className="text-foreground-muted">{m.email}</span>
                          </td>
                          <td className="p-3">{roleLabel(m.role)}</td>
                          <td className="p-3">
                            <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[status]}`}>{t(STATUS_LABEL[status])}</span>
                            {m.accessExpiresAt && status !== "removed" ? (
                              <span className="block mt-0.5 text-foreground-muted">{t("Until {date}", { date: lastDay(m.accessExpiresAt) ?? "" })}</span>
                            ) : null}
                          </td>
                          <td className="p-3 text-foreground-muted" title={m.lastLoginAt ? formatDateTime(m.lastLoginAt) : undefined}>
                            {timeAgo(m.lastLoginAt, t)}
                          </td>
                          <td className="p-3">{m.twoFactorEnabled ? <span className="text-success-foreground font-semibold">{t("On")}</span> : <span className="text-foreground-muted">{t("Off")}</span>}</td>
                          <td className="p-3 text-right">
                            {status !== "removed" && !mayManageRole(m.role) ? (
                              <span className="text-foreground-subtle">{t("Owner only")}</span>
                            ) : status !== "removed" ? (
                              <button
                                type="button"
                                onClick={() => openEdit(m)}
                                aria-label={t("Edit {name}", { name: m.name })}
                                className="rounded-lg border border-border px-3 py-1 font-semibold text-foreground hover:bg-background-subtle"
                              >
                                {t("Edit")}
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden" aria-labelledby="invites-title">
            <h2 id="invites-title" className="p-5 pb-3 text-base font-bold text-foreground">{t("Pending invitations ({count})", { count: data?.invitations.length ?? 0 })}</h2>
            {data && data.invitations.length > 0 ? (
              <ul className="divide-y divide-border border-t border-border text-xs">
                {data.invitations.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <span>
                      <span className="font-semibold text-foreground">{i.name || i.email}</span>{" "}
                      {i.name ? <span className="text-foreground-muted">{i.email} </span> : null}
                      <span className="text-foreground-muted">
                        · {roleLabel(i.role)}
                        {i.accessExpiresAt ? ` · ${t("access until {date}", { date: lastDay(i.accessExpiresAt) ?? "" })}` : ""} · {t("link expires {date}", { date: formatDateTime(i.expiresAt) })}
                      </span>
                    </span>
                    {mayManageRole(i.role) ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => act(() => api.team.revokeInvitation(i.id), t("Invitation to {email} withdrawn.", { email: i.email }))}
                        className="font-semibold text-error hover:underline disabled:opacity-50"
                      >
                        {t("Withdraw")}
                      </button>
                    ) : (
                      <span className="text-foreground-subtle">{t("Owner only")}</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 pb-5 text-xs text-foreground-muted">{t("No pending invitations.")}</p>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmInvite}
        title={t("Send this invitation?")}
        description={t("{name} ({email}) gets an email with a link to create their own login. The link works for 7 days.", { name: draft.name.trim(), email: draft.email.trim() })}
        confirmLabel={t("Send invitation")}
        isBusy={inviting}
        onClose={() => !inviting && setConfirmInvite(false)}
        onConfirm={sendInvite}
      >
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border border-border bg-background-subtle p-3 text-xs">
          <dt className="font-semibold text-foreground-muted">{t("Name")}</dt>
          <dd className="text-foreground">{draft.name.trim()}</dd>
          <dt className="font-semibold text-foreground-muted">{t("Email")}</dt>
          <dd className="text-foreground break-all">{draft.email.trim()}</dd>
          <dt className="font-semibold text-foreground-muted">{t("Role")}</dt>
          <dd className="text-foreground">{roleLabel(draft.role)}</dd>
          <dt className="font-semibold text-foreground-muted">{t("Access")}</dt>
          <dd className="text-foreground">{draft.until ? t("Until {date}", { date: formatDate(`${draft.until}T12:00:00`) }) : t("No end date")}</dd>
        </dl>
      </ConfirmDialog>

      <ModalDrawer
        open={Boolean(editing)}
        onClose={() => !busy && setEditing(null)}
        title={editing ? t("Edit {name}", { name: editing.name }) : ""}
        subtitle={editing?.email}
        variant="modal"
        size="md"
        footer={
          <div className="flex flex-wrap justify-between gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => editing && setRemoveTarget(editing)}
              className="rounded-xl border border-error/30 px-4 py-2 text-sm font-semibold text-error hover:bg-error-subtle disabled:opacity-50"
            >
              {t("Remove")}
            </button>
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => setEditing(null)} className="rounded-xl border border-border px-4 py-2 text-sm font-semibold disabled:opacity-50">
                {t("Cancel")}
              </button>
              <button type="button" disabled={busy} onClick={saveEdit} className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent/90 disabled:opacity-50">
                {busy ? t("Saving...") : t("Save")}
              </button>
            </div>
          </div>
        }
      >
        {editing ? (
          <div className="space-y-5 text-xs">
            <div>
              <label htmlFor="edit-role" className="block font-semibold text-foreground mb-1">{t("Role")}</label>
              <select id="edit-role" value={editRole} onChange={(e) => setEditRole(e.target.value as TeamRole)} className={input}>
                {assignableRoles.map((r) => (
                  <option key={r} value={r}>{roleLabel(r)}</option>
                ))}
              </select>
              <p className="mt-1 text-foreground-muted">{t(ROLE_INFO[editRole].description)}</p>
            </div>
            <div>
              <label htmlFor="edit-until" className="block font-semibold text-foreground mb-1">{t("Access until")}</label>
              <div className="flex gap-2">
                <input id="edit-until" type="date" value={editUntil} min={todayDk()} onChange={(e) => setEditUntil(e.target.value)} className={input} />
                {editUntil ? (
                  <button type="button" onClick={() => setEditUntil("")} className="shrink-0 rounded-xl border border-border px-3 font-semibold">
                    {t("No end date")}
                  </button>
                ) : null}
              </div>
              <p className="mt-1 text-foreground-muted">{t("Extend the date or clear it to give access again after it has ended.")}</p>
            </div>
            <div className="rounded-xl border border-border p-3">
              <p className="font-semibold text-foreground">{editing.suspendedAt ? t("Suspended since {date}", { date: formatDateTime(editing.suspendedAt) }) : t("Temporarily disable")}</p>
              <p className="mt-0.5 text-foreground-muted">
                {editing.suspendedAt
                  ? t("They cannot sign in until you enable them again.")
                  : t("Signs them out at once and blocks sign-in until you enable them. Nothing is deleted.")}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => toggleSuspend(editing)}
                className={`mt-2 rounded-lg px-3 py-1.5 font-semibold disabled:opacity-50 ${editing.suspendedAt ? "bg-accent text-white hover:bg-accent/90" : "border border-warning/40 text-warning-foreground hover:bg-warning-subtle"}`}
              >
                {editing.suspendedAt ? t("Enable") : t("Suspend")}
              </button>
            </div>
            <p className="text-foreground-muted">
              {t("Joined {date}", { date: formatDateTime(editing.createdAt) })} · {t("Last login")}: {timeAgo(editing.lastLoginAt, t)}
            </p>
          </div>
        ) : null}
      </ModalDrawer>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title={t("Remove {name}?", { name: removeTarget?.name ?? "" })}
        description={t("They are signed out everywhere immediately and can no longer see or change anything in your account. Their past actions stay in the audit log.")}
        confirmLabel={t("Remove access")}
        destructive
        isBusy={busy}
        onClose={() => !busy && setRemoveTarget(null)}
        onConfirm={async () => {
          if (!removeTarget) return;
          const target = removeTarget;
          const ok = await act(() => api.team.removeMember(target.id), t("{name} no longer has access.", { name: target.name }));
          setRemoveTarget(null);
          if (ok) setEditing(null);
        }}
      />
    </div>
  );
}
