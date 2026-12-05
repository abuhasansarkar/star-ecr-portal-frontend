"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/hooks";
import { getErrorMessage } from "@/utils/format";
import PasswordInput from "@/components/ui/PasswordInput";
import type { InvitationLookup } from "@/types/api";

const ROLE_LABEL = { manager: "manager", accountant: "accountant" } as const;

function AcceptInvite() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const { signIn } = useAuth();
  const [invite, setInvite] = useState<InvitationLookup | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(token ? null : "This invitation link is incomplete.");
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
      .then((res) => active && setInvite(res.data))
      .catch((err: unknown) => active && setLookupError(getErrorMessage(err, "This invitation link is not valid.")));
    return () => {
      active = false;
    };
  }, [token]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite) return;
    if (name.trim().length < 2) return setError("Enter your name.");
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return setError("Use at least 10 characters with letters and numbers.");
    }
    if (password !== confirm) return setError("The passwords do not match.");
    setBusy(true);
    setError(null);
    try {
      await api.team.acceptInvitation({ token, name: name.trim(), password });
      const { twoFactorRequired } = await signIn(invite.email, password);
      router.push(twoFactorRequired ? "/login" : "/dashboard");
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Could not create your account."));
    } finally {
      setBusy(false);
    }
  };

  if (lookupError) {
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-xl font-extrabold text-foreground">Invitation unavailable</h1>
        <p role="alert" className="text-sm text-foreground-muted">{lookupError}</p>
        <Link href="/login" className="text-sm font-semibold text-accent hover:underline">Go to sign in</Link>
      </div>
    );
  }
  if (!invite) return <p className="text-center text-sm text-foreground-muted">Checking your invitation…</p>;

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">Join {invite.companyName ?? "the team"}</h1>
        <p className="text-sm text-foreground-muted">
          You are invited as <strong>{ROLE_LABEL[invite.role]}</strong>. Create your own login for <strong>{invite.email}</strong>.
        </p>
      </div>
      {error ? (
        <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs font-medium text-error-foreground">{error}</p>
      ) : null}
      <div>
        <label htmlFor="invite-name" className="block text-xs font-bold text-foreground mb-1.5">Your name</label>
        <input
          id="invite-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          className="w-full px-4 py-2.5 rounded-xl border border-border bg-background text-sm"
        />
      </div>
      <PasswordInput id="invite-password" label="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      <PasswordInput id="invite-confirm" label="Repeat password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />
      <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center rounded-xl bg-accent px-6 text-sm font-bold text-white hover:bg-accent/90 disabled:opacity-50">
        {busy ? "Creating your login..." : "Create login and continue →"}
      </button>
    </form>
  );
}

export default function AcceptInvitePage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
        <Suspense fallback={<p className="text-center text-sm text-foreground-muted">Loading…</p>}>
          <AcceptInvite />
        </Suspense>
      </div>
    </div>
  );
}
