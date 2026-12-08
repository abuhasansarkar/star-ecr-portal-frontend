"use client";

import React, { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/utils/format";
import { useT } from "@/i18n";
import type { MerchantSettings, NotificationGroup } from "@/types/api";

export const MAX_NOTIFICATION_EMAILS = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const GROUPS: { key: NotificationGroup; label: string; hint: string }[] = [
  { key: "stock", label: "Stock alerts", hint: "Low stock and out of stock." },
  { key: "cash", label: "Cash differences", hint: "A shift closed with a cash difference." },
  { key: "registers", label: "Registers offline", hint: "A register stopped syncing." },
  { key: "billing", label: "Subscription and invoices", hint: "Trial ending, new invoice, overdue invoice." },
];

type Status = { tone: "success" | "error" | "info"; text: string } | null;

/** Who gets alert emails and which alert groups are emailed. The bell in the portal always shows every alert. */
export default function NotificationSettings() {
  const { t } = useT();
  const [settings, setSettings] = useState<MerchantSettings | null>(null);
  const [emails, setEmails] = useState<string[]>([]);
  const [groups, setGroups] = useState<Record<NotificationGroup, boolean> | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const apply = (s: MerchantSettings) => {
    setSettings(s);
    setEmails(s.notificationEmails);
    setGroups(s.emailGroups);
  };

  useEffect(() => {
    let active = true;
    api.settings
      .get()
      .then((res) => active && apply(res.data))
      .catch((err: unknown) => active && setLoadError(getErrorMessage(err, t("Could not load the notification settings."))));
    return () => {
      active = false;
    };
  }, [t]);

  const dirty =
    !!settings &&
    !!groups &&
    (emails.join(",") !== settings.notificationEmails.join(",") || GROUPS.some((g) => groups[g.key] !== settings.emailGroups[g.key]));

  const addEmail = () => {
    const value = draft.trim().toLowerCase();
    if (!value) return;
    if (!EMAIL_RE.test(value)) {
      setStatus({ tone: "error", text: t("Enter a valid email address.") });
      return;
    }
    if (emails.includes(value)) {
      setStatus({ tone: "error", text: t("This address is already on the list.") });
      return;
    }
    if (emails.length >= MAX_NOTIFICATION_EMAILS) {
      setStatus({ tone: "error", text: t("At most {max} email addresses.", { max: MAX_NOTIFICATION_EMAILS }) });
      return;
    }
    setEmails([...emails, value]);
    setDraft("");
    setStatus(null);
  };

  const save = async () => {
    if (!groups) return;
    setSaving(true);
    setStatus(null);
    try {
      const res = await api.settings.update({ notificationEmails: emails, emailGroups: groups });
      apply(res.data);
      setStatus({ tone: "success", text: t("Notification settings saved.") });
    } catch (err: unknown) {
      setStatus({ tone: "error", text: getErrorMessage(err, t("Could not save the notification settings.")) });
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    setStatus(null);
    try {
      const res = await api.settings.testEmail();
      setStatus(
        res.data.delivered
          ? { tone: "success", text: t("Test email sent to {recipients}.", { recipients: res.data.recipients.join(", ") }) }
          : { tone: "info", text: t("Email is not set up on the server yet, so no test email was sent.") }
      );
    } catch (err: unknown) {
      setStatus({ tone: "error", text: getErrorMessage(err, t("Could not send the test email.")) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4" aria-labelledby="notification-settings-title">
      <div>
        <h2 id="notification-settings-title" className="text-base font-bold text-foreground">
          {t("Notifications")}
        </h2>
        <p className="text-xs text-foreground-muted mt-0.5">
          {t("Choose who gets alert emails and which alerts are emailed. The bell in the portal always shows every alert.")}
        </p>
      </div>

      {loadError ? (
        <p role="alert" className="text-xs text-error">
          {loadError}
        </p>
      ) : !settings || !groups ? (
        <p className="text-xs text-foreground-muted">{t("Loading...")}</p>
      ) : (
        <>
          <div className="space-y-2 border-t border-border pt-4">
            <div className="text-sm font-semibold text-foreground">{t("Email recipients")}</div>
            <ul className="space-y-1.5" aria-label={t("Email recipients")}>
              {emails.map((e) => (
                <li key={e} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-1.5 text-xs">
                  <span className="truncate font-mono text-foreground">{e}</span>
                  <button type="button" onClick={() => setEmails(emails.filter((x) => x !== e))} aria-label={t("Remove {email}", { email: e })} className="text-foreground-muted hover:text-error">
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            {emails.length === 0 ? <p className="text-[11px] text-foreground-muted">{t("No addresses: alerts go to your login email.")}</p> : null}
            {settings.usesOwnerEmail && emails.length > 0 ? (
              <p className="text-[11px] text-foreground-muted">{t("Your login email is used until you change the list.")}</p>
            ) : null}
            {emails.length < MAX_NOTIFICATION_EMAILS ? (
              <form
                noValidate
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  addEmail();
                }}
              >
                <label htmlFor="notification-email-add" className="sr-only">
                  {t("Add email address")}
                </label>
                <input
                  id="notification-email-add"
                  type="email"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={t("name@company.dk")}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:border-accent focus:outline-none"
                />
                <button type="submit" className="shrink-0 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover">
                  {t("Add")}
                </button>
              </form>
            ) : (
              <p className="text-[11px] text-foreground-muted">{t("At most {max} email addresses.", { max: MAX_NOTIFICATION_EMAILS })}</p>
            )}
          </div>

          <div className="border-t border-border pt-4">
            <div className="mb-2 text-sm font-semibold text-foreground">{t("Send emails for")}</div>
            <div className="divide-y divide-border">
              {GROUPS.map((g) => (
                <div key={g.key} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <div className="text-xs font-semibold text-foreground">{t(g.label)}</div>
                    <div className="text-[11px] text-foreground-muted">{t(g.hint)}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={groups[g.key]}
                    aria-label={t("Email {group}", { group: t(g.label) })}
                    onClick={() => setGroups({ ...groups, [g.key]: !groups[g.key] })}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${groups[g.key] ? "bg-accent" : "bg-border"}`}
                  >
                    <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${groups[g.key] ? "translate-x-5" : "translate-x-0.5"}`} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <button
              type="button"
              onClick={() => void save()}
              disabled={!dirty || saving}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-foreground hover:opacity-90 disabled:opacity-50"
            >
              {saving ? t("Saving...") : t("Save")}
            </button>
            <button
              type="button"
              onClick={() => void sendTest()}
              disabled={dirty || testing}
              title={dirty ? t("Save your changes first") : undefined}
              className="rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
            >
              {testing ? t("Sending...") : t("Send test email")}
            </button>
            {status ? (
              <p role="status" className={`text-xs ${status.tone === "error" ? "text-error" : status.tone === "success" ? "text-success" : "text-foreground-muted"}`}>
                {status.text}
              </p>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
