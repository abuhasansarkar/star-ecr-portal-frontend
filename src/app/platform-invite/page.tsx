"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCode } from "@/components/admin/codes";
import { platform, useLabels } from "@/components/admin/platform";
import PasswordInput from "@/components/ui/PasswordInput";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useAuth } from "@/hooks";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { getErrorMessage } from "@/utils/format";
import { startPage } from "@/utils/startPage";

type Invitation = { email: string; role: string; expiresAt: string; hasAccount: boolean };

/** A StarPay colleague opens the link from their invitation email here. */
function StaffInvite() {
  const l = useLabels();
  const code = useCode();
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const complete = token.length >= 20;
  const { user, isLoading, signIn, signOut } = useAuth();
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");

  useEffect(() => {
    if (!complete) return;
    let active = true;
    platform<Invitation>(`admin/invitations/lookup?token=${encodeURIComponent(token)}`)
      .then((found) => active && setInvitation(found))
      .catch((err: unknown) => active && setProblem(getErrorMessage(err)));
    return () => {
      active = false;
    };
  }, [token, complete]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err: unknown) {
      setError(getErrorMessage(err, l("The invitation could not be accepted.", "Invitationen kunne ikke accepteres.")));
    } finally {
      setBusy(false);
    }
  };
  const create = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return setError(l("Use at least 10 characters with letters and numbers.", "Brug mindst 10 tegn med både bogstaver og tal."));
    if (password !== repeat) return setError(l("The passwords do not match.", "Adgangskoderne er ikke ens."));
    void run(async () => {
      await platform("admin/invitations/accept", { token, name, password });
      const { user: signedIn } = await signIn(invitation!.email, password);
      router.replace(startPage(signedIn));
    });
  };
  /** Accepting ends every older session, so the new access starts with a fresh sign-in. */
  const accept = () =>
    run(async () => {
      await platform("admin/accept-invitation", { token });
      await signOut();
      router.replace("/login");
    });

  if (!complete || problem) {
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-xl font-extrabold text-foreground">{l("Invitation unavailable", "Invitationen kan ikke bruges")}</h1>
        <p role="alert" className="text-sm text-foreground-muted">
          {problem ?? l("This invitation link is incomplete.", "Invitationslinket er ufuldstændigt.")}
        </p>
        <Link href="/login" className="text-sm font-semibold text-accent hover:underline">
          {l("Go to sign in", "Gå til login")}
        </Link>
      </div>
    );
  }
  if (!invitation || isLoading) {
    return (
      <p role="status" className="text-center text-sm text-foreground-muted">
        {l("Checking your invitation…", "Kontrollerer din invitation…")}
      </p>
    );
  }
  const sameAccount = user?.email.toLowerCase() === invitation.email.toLowerCase();
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground">{l("Join the StarPay team", "Bliv en del af StarPay-teamet")}</h1>
        <p className="text-sm text-foreground-muted">
          {l("You are invited as", "Du er inviteret som")} <strong>{code(invitation.role)}</strong> {l("with", "med")} <strong className="break-all">{invitation.email}</strong>.{" "}
          {l("You can turn on two-factor sign-in afterwards under Security.", "Du kan slå totrinslogin til bagefter under Sikkerhed.")}
        </p>
      </div>
      {error ? (
        <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs font-medium text-error-foreground">
          {error}
        </p>
      ) : null}
      {user && !sameAccount ? (
        <>
          <p className="text-sm">{l(`You are signed in as ${user.email}. Sign out first.`, `Du er logget ind som ${user.email}. Log ud først.`)}</p>
          <Button onClick={() => void signOut()}>{l("Sign out", "Log ud")}</Button>
        </>
      ) : user ? (
        <Button busy={busy} onClick={() => void accept()}>
          {l("Accept invitation", "Acceptér invitation")}
        </Button>
      ) : invitation.hasAccount ? (
        <p className="text-sm">
          {l("This email already has an account.", "Denne e-mail har allerede en konto.")}{" "}
          <Link href="/login" className="font-semibold text-accent hover:underline">
            {l("Sign in", "Log ind")}
          </Link>
          {l(", then open the link in your email again.", ", og åbn derefter linket i din e-mail igen.")}
        </p>
      ) : (
        <form onSubmit={create} className="space-y-4">
          <Field label={l("Your name", "Dit navn")} required>
            <Input name="name" required minLength={2} maxLength={120} autoComplete="name" />
          </Field>
          <PasswordInput id="staff-password" label={l("Password", "Adgangskode")} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
          <PasswordInput id="staff-repeat" label={l("Repeat password", "Gentag adgangskode")} value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" required />
          <Button type="submit" busy={busy} className="w-full">
            {l("Create login", "Opret login")}
          </Button>
        </form>
      )}
    </div>
  );
}

export default function StaffInvitePage() {
  const l = useLabels();
  useDocumentTitle(l("Staff invitation", "Medarbejderinvitation"));
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <Suspense>
          <StaffInvite />
        </Suspense>
      </div>
    </main>
  );
}
