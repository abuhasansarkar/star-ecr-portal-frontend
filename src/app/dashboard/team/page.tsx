"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks";
import { formatDateTime, getErrorMessage } from "@/utils/format";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import type { TeamMember, TeamOverview, TeamRole } from "@/types/api";

import { useT } from "@/i18n";
import { TableSkeleton } from "@/components/ui/primitives";
const ROLE_INFO: Record<TeamRole, { label: string; description: string }> = {
  manager: {
    label: "Manager",
    description: "Runs the shop: catalog, sales, refunds, shifts, staff, devices and reports. Cannot manage the team or company identity.",
  },
  accountant: {
    label: "Accountant",
    description: "Read-only access to sales, journal and reports, and can generate SAF-T exports.",
  },
};

export default function TeamPage() {
  const { t } = useT();
  const { user } = useAuth();
  const isOwner = user?.role !== "team";
  const [data, setData] = useState<TeamOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<TeamRole>("manager");
  const [inviting, setInviting] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);

  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    if (!isOwner) return;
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
  }, [reloadKey, isOwner, t]);

  if (!isOwner) {
    return (
      <div className="p-8 max-w-xl mx-auto text-center text-sm text-foreground-muted">
        {t("Only the account owner can manage team access.")}
      </div>
    );
  }

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setToast({ type: "error", message: t("Enter a valid email address.") });
      return;
    }
    setInviting(true);
    try {
      const res = await api.team.invite({ email: email.trim(), role });
      setDevLink(res.data.devLink ?? null);
      setToast(
        res.data.delivered
          ? { type: "success", message: t("Invitation sent to {email}.", { email: res.data.email }) }
          : { type: "info", message: t("Email is not configured, so the invitation was not emailed. Share the link below.") }
      );
      setEmail("");
      reload();
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Could not send the invitation.")) });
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
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Action failed.")) });
    } finally {
      setBusy(false);
    }
  };

  const activeMembers = data?.members.filter((m) => m.active) ?? [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-6xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      <div className="grid gap-6 lg:grid-cols-5">
        <form onSubmit={handleInvite} className="lg:col-span-2 rounded-2xl border border-border bg-card p-5 shadow-xs space-y-4 text-xs">
          <div>
            <h2 className="text-base font-bold text-foreground">{t("Invite a team member")}</h2>
            <p className="text-foreground-muted">{t("They get their own login, so you never share your password. Everything they change is logged with their name.")}</p>
          </div>
          <div>
            <label htmlFor="invite-email" className="block font-semibold text-foreground mb-1">{t("Email")}</label>
            <input
              id="invite-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("colleague@company.dk")}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </div>
          <fieldset className="space-y-2">
            <legend className="font-semibold text-foreground mb-1">{t("Role")}</legend>
            {(Object.keys(ROLE_INFO) as TeamRole[]).map((r) => (
              <label key={r} className={`flex gap-2 rounded-xl border p-3 cursor-pointer ${role === r ? "border-accent bg-accent-subtle" : "border-border"}`}>
                <input type="radio" name="invite-role" value={r} checked={role === r} onChange={() => setRole(r)} className="mt-0.5 accent-accent" />
                <span>
                  <span className="block font-semibold text-foreground">{t(ROLE_INFO[r].label)}</span>
                  <span className="text-foreground-muted">{t(ROLE_INFO[r].description)}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <button type="submit" disabled={inviting} className="w-full rounded-xl bg-accent px-4 py-2.5 font-semibold text-white hover:bg-accent/90 disabled:opacity-50">
            {inviting ? t("Sending...") : t("Send invitation")}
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
            <h2 id="members-title" className="p-5 pb-3 text-base font-bold text-foreground">{t("Team members (")}{activeMembers.length})</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-y border-border bg-background-subtle text-[11px] font-bold uppercase text-foreground-muted">
                    <th className="p-3">{t("Person")}</th>
                    <th className="p-3">{t("Role")}</th>
                    <th className="p-3">2FA</th>
                    <th className="p-3">{t("Joined")}</th>
                    <th className="p-3 text-right">{t("Action")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loading && !data ? (
                    <TableSkeleton rows={3} cols={5} />
                  ) : !data || data.members.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-foreground-muted">{t("No team members yet.")}</td>
                    </tr>
                  ) : (
                    data.members.map((m) => (
                      <tr key={m.id} className={m.active ? "hover:bg-background-subtle" : "opacity-60"}>
                        <td className="p-3">
                          <span className="block font-semibold text-foreground">{m.name}</span>
                          <span className="text-foreground-muted">{m.email}</span>
                        </td>
                        <td className="p-3">
                          {m.active ? (
                            <select
                              value={m.role}
                              disabled={busy}
                              aria-label={t("Role for {name}", { name: m.name })}
                              onChange={(e) => act(() => api.team.updateMember(m.id, e.target.value as TeamRole), t("{name} is now {value}.", { name: m.name, value: t(ROLE_INFO[e.target.value as TeamRole].label).toLowerCase() }))}
                              className="rounded-lg border border-border bg-background px-2 py-1"
                            >
                              <option value="manager">{t("Manager")}</option>
                              <option value="accountant">{t("Accountant")}</option>
                            </select>
                          ) : (
                            <span className="text-foreground-muted">{t("Removed")}</span>
                          )}
                        </td>
                        <td className="p-3">{m.twoFactorEnabled ? <span className="text-success-foreground font-semibold">{t("On")}</span> : <span className="text-foreground-muted">{t("Off")}</span>}</td>
                        <td className="p-3 text-foreground-muted">{formatDateTime(m.createdAt)}</td>
                        <td className="p-3 text-right">
                          {m.active ? (
                            <button type="button" onClick={() => setRemoveTarget(m)} className="rounded-lg border border-error/30 px-3 py-1 font-semibold text-error hover:bg-error-subtle">
                              {t("Remove")}
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden" aria-labelledby="invites-title">
            <h2 id="invites-title" className="p-5 pb-3 text-base font-bold text-foreground">{t("Pending invitations (")}{data?.invitations.length ?? 0})</h2>
            {data && data.invitations.length > 0 ? (
              <ul className="divide-y divide-border border-t border-border text-xs">
                {data.invitations.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                    <span>
                      <span className="font-semibold text-foreground">{i.email}</span>{" "}
                      <span className="text-foreground-muted">· {t(ROLE_INFO[i.role].label)} · {t("expires {date}", { date: formatDateTime(i.expiresAt) })}</span>
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act(() => api.team.revokeInvitation(i.id), t("Invitation to {email} withdrawn.", { email: i.email }))}
                      className="font-semibold text-error hover:underline disabled:opacity-50"
                    >
                      {t("Withdraw")}
                    </button>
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
        open={Boolean(removeTarget)}
        title={`Remove ${removeTarget?.name ?? "member"}?`}
        description={t("They are signed out everywhere immediately and can no longer see or change anything in your account. Their past actions stay in the audit log.")}
        confirmLabel={t("Remove access")}
        destructive
        isBusy={busy}
        onClose={() => !busy && setRemoveTarget(null)}
        onConfirm={async () => {
          if (!removeTarget) return;
          const target = removeTarget;
          await act(() => api.team.removeMember(target.id), t("{name} no longer has access.", { name: target.name }));
          setRemoveTarget(null);
        }}
      />
    </div>
  );
}
