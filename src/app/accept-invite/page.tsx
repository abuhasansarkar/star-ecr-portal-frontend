"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks";
import { getErrorMessage } from "@/utils/format";
import PasswordInput from "@/components/ui/PasswordInput";
import type { InvitationLookup } from "@/types/api";

import { useT } from "@/i18n";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
const ROLE_LABEL = { administrator: "Administrator", manager: "Manager", supervisor: "Supervisor", accountant: "Accountant" } as const;

function AcceptInvite() {
  const { t } = useT();
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const { signIn } = useAuth();
  const [invite, setInvite] = useState<InvitationLookup | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(token ? null : t("This invitation link is incomplete."));
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    api.team
      .lookupInvitation(token)
      .then((res) => {
        if (active) {
          setInvite(res.data);
          // The owner typed the name when inviting; the person can still correct it.
          setName((current) => current || res.data.name || "");
        }
      })
      .catch((err: unknown) => active && setLookupError(getErrorMessage(err, t("This invitation link is not valid."))));
    return () => {
      active = false;
    };
  }, [token, t]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite) return;
    if (name.trim().length < 2) return setError(t("Enter your name."));
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return setError(t("Use at least 10 characters with letters and numbers."));
    }
    if (password !== confirm) return setError(t("The passwords do not match."));
    setBusy(true);
    setError(null);
    try {
      await api.team.acceptInvitation({ token, name: name.trim(), password });
      const { twoFactorRequired } = await signIn(invite.email, password);
      router.push(twoFactorRequired ? "/login" : "/dashboard");
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("Could not create your account.")));
    } finally {
      setBusy(false);
    }
  };

  if (lookupError) {
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-xl font-extrabold text-foreground">{t("Invitation unavailable")}</h1>
        <p role="alert" className="text-sm text-foreground-muted">{lookupError}</p>
        <Link href="/login" className="text-sm font-semibold text-accent hover:underline">{t("Go to sign in")}</Link>
      </div>
    );
  }
  if (!invite) return <p className="text-center text-sm text-foreground-muted">{t("Checking your invitation…")}</p>;

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{t("Join")} {invite.companyName ?? t("the team")}</h1>
        <p className="text-sm text-foreground-muted">
          {t("You are invited as")} <strong>{t(ROLE_LABEL[invite.role])}</strong>{t(". Create your own login for")} <strong>{invite.email}</strong>.
        </p>
      </div>
      {error ? (
        <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs font-medium text-error-foreground">{error}</p>
      ) : null}
      <div>
        <label htmlFor="invite-name" className="block text-xs font-bold text-foreground mb-1.5">{t("Your name")}</label>
        <input
          id="invite-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm"
        />
      </div>
      <PasswordInput id="invite-password" label={t("Password")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      <PasswordInput id="invite-confirm" label={t("Repeat password")} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
      <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center rounded-xl bg-accent px-6 text-sm font-bold text-white hover:bg-accent/90 disabled:opacity-50">
        {busy ? t("Creating your login...") : t("Create login and continue →")}
      </button>
    </form>
  );
}

export default function AcceptInvitePage() {
  const { t } = useT();
  useDocumentTitle(t("Accept invitation"));
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
        <Suspense fallback={<p className="text-center text-sm text-foreground-muted">{t("Loading…")}</p>}>
          <AcceptInvite />
        </Suspense>
      </div>
    </div>
  );
}
