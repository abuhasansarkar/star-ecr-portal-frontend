"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CodeBadge, useCode } from "@/components/admin/codes";
import { useData, useLabels, useStaff } from "@/components/admin/platform";
import { LoadError, Panel, useActions } from "@/components/admin/ui";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Button, CardSkeleton, Field, inputClass, Select } from "@/components/ui/primitives";
import { useAuth } from "@/hooks";
import { getApiBaseUrl, request } from "@/lib/api";
import { formatDateTime, getErrorMessage } from "@/utils/format";

export const TICKET_CATEGORIES = ["account", "device", "product", "payment", "receipt", "subscription", "compliance", "other"];
const STATUSES = ["open", "assigned", "in_progress", "waiting_for_merchant", "waiting_for_provider", "escalated", "resolved", "closed"];
export const PRIORITIES = ["low", "normal", "high", "urgent"];
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const REFRESH_MS = 10_000;

export const ticketNumber = (number: number | string) => `#${number}`;

export interface Grant {
  id: string;
  ticket_id: string;
  ticket_number: number;
  subject: string;
  merchant_id: string;
  company: string | null;
  agent_id: string;
  agent: string;
  agent_role: string | null;
  reason: string;
  requested_at: string;
  approved_at: string | null;
  first_viewed_at: string | null;
  expires_at: string;
  ended_at: string | null;
  status: string;
}
export interface Ticket {
  id: string;
  ticket_number: number;
  merchant_id: string;
  company: string | null;
  subject: string;
  category: string;
  priority: string;
  status: string;
  assigned_to: string | null;
  agent: string | null;
  escalated_to: string | null;
  last_reply_by: string | null;
  branch: string | null;
  register: string | null;
  receipt: string | null;
  created_at: string;
  updated_at: string;
}
interface TicketDetail extends Ticket {
  messages: { id: string; created_at: string; body: string; internal: boolean; name: string | null; staff: boolean }[];
  grants: Grant[];
  attachments: { id: string; mime: string; created_at: string; staff: boolean }[];
}

/** Seconds until `at`, counted down once a second; 0 when it has passed. */
export function useCountdown(at: string | null | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!at) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [at]);
  return at ? Math.max(0, Math.ceil((Date.parse(at) - now) / 1000)) : 0;
}
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** One ticket with its conversation. The merchant and StarPay staff use the same view; `staff` adds the agent's tools. */
export default function TicketView({ id, staff = false, onChanged }: { id: string; staff?: boolean; onChanged?: () => void }) {
  const l = useLabels();
  const code = useCode();
  const { user } = useAuth();
  const { can } = useStaff();
  const base = staff ? "admin/support" : "support";
  const path = `${base}/tickets/${id}`;
  const { data: ticket, error, reload } = useData<TicketDetail>(path, REFRESH_MS);
  const refresh = () => {
    reload();
    onChanged?.();
  };
  const { ask, view } = useActions(refresh);

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!ticket) return <CardSkeleton count={2} className="h-40" />;
  const done = ["resolved", "closed"].includes(ticket.status);
  const manages = staff && can("tickets_all");
  const facts = [
    code(ticket.category),
    ticket.branch,
    ticket.register,
    ticket.receipt && `${l("Receipt", "Kvittering")} ${ticket.receipt}`,
    ticket.agent ? `${l("Agent", "Medarbejder")}: ${ticket.agent}` : l("No agent yet", "Ingen medarbejder endnu"),
    ticket.escalated_to && `${l("With", "Hos")} ${code(ticket.escalated_to)}`,
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      {view}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="break-words text-lg font-extrabold tracking-tight text-foreground">
            {ticket.subject} <span className="font-mono text-xs font-semibold text-foreground-muted">{ticketNumber(ticket.ticket_number)}</span>
          </h1>
          <p className="mt-1 text-xs text-foreground-muted">{facts.join(" · ")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CodeBadge code={ticket.status} />
          {staff || ticket.priority !== "normal" ? <CodeBadge code={ticket.priority} /> : null}
          {staff ? null : (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                ask({
                  title: done ? l("Reopen this ticket?", "Genåbn denne sag?") : l("Close this ticket?", "Luk denne sag?"),
                  description: done ? l("StarPay support sees it again.", "StarPay support ser den igen.") : l("You can reopen it later. Any support access ends now.", "Du kan genåbne den senere. Eventuel supportadgang ophører nu."),
                  confirm: done ? l("Reopen", "Genåbn") : l("Close ticket", "Luk sag"),
                  path,
                  method: "PATCH",
                  body: () => ({ status: done ? "open" : "closed" }),
                  done: done ? l("The ticket is open again.", "Sagen er åben igen.") : l("The ticket is closed.", "Sagen er lukket."),
                })
              }
            >
              {done ? l("Reopen", "Genåbn") : l("Close ticket", "Luk sag")}
            </Button>
          )}
        </div>
      </header>

      {staff ? <StaffTools ticket={ticket} path={path} manages={manages} done={done} ask={ask} onChanged={refresh} /> : null}
      <AccessPanel grants={ticket.grants} staff={staff} userId={user?.id} mayRequest={staff && can("assist") && ticket.assigned_to === user?.id && !done} path={path} base={base} ask={ask} />

      <Panel>
        <ol className="divide-y divide-border">
          {ticket.messages.map((message) => (
            <li key={message.id} className={`p-4 ${message.internal ? "bg-warning-subtle" : ""}`}>
              <p className="text-[11px] text-foreground-muted">
                <strong className="text-foreground">{message.name ?? "StarPay"}</strong> {message.staff ? "· StarPay" : ""} · {formatDateTime(message.created_at)}
                {message.internal ? <strong className="text-warning-foreground"> · {l("Internal note, hidden from the merchant", "Intern note, skjult for virksomheden")}</strong> : null}
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">{message.body}</p>
            </li>
          ))}
        </ol>
        <Attachments ticket={ticket} path={path} locked={done} onChanged={refresh} />
      </Panel>
      {ticket.status === "closed" ? (
        <p className="text-xs text-foreground-muted">{l("Reopen the ticket to write again.", "Genåbn sagen for at skrive igen.")}</p>
      ) : (
        <ReplyForm path={path} staff={staff} onSent={refresh} />
      )}
    </div>
  );
}

function ReplyForm({ path, staff, onSent }: { path: string; staff: boolean; onSent: () => void }) {
  const l = useLabels();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const target = e.currentTarget;
    const form = new FormData(target);
    setBusy(true);
    setError(null);
    try {
      await request(`/api/v1/${path}/messages`, { method: "POST", body: JSON.stringify({ message: form.get("message"), internal: form.has("internal") }) });
      target.reset();
      onSent();
    } catch (err: unknown) {
      setError(getErrorMessage(err, l("The message was not sent.", "Beskeden blev ikke sendt.")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label={l("Reply", "Svar")} required error={error ?? undefined}>
        <textarea name="message" required maxLength={4000} rows={4} className={inputClass} />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {staff ? (
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" name="internal" /> {l("Internal note (the merchant cannot see it)", "Intern note (virksomheden kan ikke se den)")}
          </label>
        ) : (
          <p className="text-[11px] text-foreground-muted">{l("Never write passwords, PIN codes or card numbers.", "Skriv aldrig adgangskoder, pinkoder eller kortnumre.")}</p>
        )}
        <Button type="submit" busy={busy}>
          {l("Send", "Send")}
        </Button>
      </div>
    </form>
  );
}

function Attachments({ ticket, path, locked, onChanged }: { ticket: TicketDetail; path: string; locked: boolean; onChanged: () => void }) {
  const l = useLabels();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choose = (chosen: File | undefined) => {
    if (!chosen) return;
    if (!IMAGE_TYPES.includes(chosen.type)) setError(l("Choose a PNG, JPEG or WebP image.", "Vælg et PNG-, JPEG- eller WebP-billede."));
    else if (chosen.size > MAX_IMAGE_BYTES) setError(l("The image may be up to 10 MB.", "Billedet må højst fylde 10 MB."));
    else {
      setError(null);
      setFile(chosen);
    }
  };
  const upload = async () => {
    if (!file) return;
    setBusy(true);
    try {
      await request(`/api/v1/${path}/attachments`, { method: "POST", headers: { "Content-Type": file.type }, body: file });
      onChanged();
    } catch (err: unknown) {
      setError(getErrorMessage(err, l("The screenshot was not uploaded.", "Skærmbilledet blev ikke uploadet.")));
    } finally {
      setBusy(false);
      setFile(null);
    }
  };
  if (locked && ticket.attachments.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-border p-4 text-xs">
      {ticket.attachments.map((item, index) => (
        <a key={item.id} className="font-semibold text-accent hover:underline" href={`${getApiBaseUrl()}/api/v1/${path}/attachments/${item.id}`}>
          {l("Screenshot", "Skærmbillede")} {index + 1}
        </a>
      ))}
      {locked ? null : (
        <>
          <Button size="sm" variant="secondary" onClick={() => input.current?.click()}>
            {l("Add screenshot", "Tilføj skærmbillede")}
          </Button>
          <span className="text-foreground-muted">{l("PNG, JPEG or WebP, up to 10 MB", "PNG, JPEG eller WebP, op til 10 MB")}</span>
          <input
            ref={input}
            type="file"
            aria-label={l("Screenshot file", "Skærmbilledfil")}
            accept={IMAGE_TYPES.join(",")}
            className="hidden"
            onChange={(e) => {
              choose(e.currentTarget.files?.[0]);
              e.currentTarget.value = "";
            }}
          />
        </>
      )}
      {error ? (
        <p role="alert" className="w-full font-medium text-error">
          {error}
        </p>
      ) : null}
      <ConfirmDialog
        open={file !== null}
        title={l("Upload this screenshot?", "Upload dette skærmbillede?")}
        description={l(`${file?.name ?? ""} can be seen by the merchant and by StarPay support. Check that it shows no passwords or card numbers.`, `${file?.name ?? ""} kan ses af virksomheden og StarPay support. Kontrollér, at det ikke viser adgangskoder eller kortnumre.`)}
        confirmLabel={l("Upload", "Upload")}
        isBusy={busy}
        onClose={() => setFile(null)}
        onConfirm={() => void upload()}
      />
    </div>
  );
}

type Ask = ReturnType<typeof useActions>["ask"];

function StaffTools({ ticket, path, manages, done, ask, onChanged }: { ticket: TicketDetail; path: string; manages: boolean; done: boolean; ask: Ask; onChanged: () => void }) {
  const l = useLabels();
  const code = useCode();
  const { data: agents } = useData<{ id: string; name: string; role: string }[]>(manages ? "admin/support/agents" : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = async (to: string, body: object, method: string) => {
    setBusy(true);
    setError(null);
    try {
      await request(`/api/v1/${to}`, { method, body: JSON.stringify(body) });
      onChanged();
    } catch (err: unknown) {
      setError(getErrorMessage(err, l("The change could not be saved.", "Ændringen kunne ikke gemmes.")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel className="p-4">
      <div className="flex flex-wrap items-end gap-3">
        <Link href={`/admin/merchants/${encodeURIComponent(ticket.merchant_id)}`} className="mr-auto self-center text-sm font-semibold text-accent hover:underline">
          {ticket.company ?? l("Merchant", "Virksomhed")}
        </Link>
        {manages ? (
          <Field label={l("Agent", "Medarbejder")}>
            <Select value={ticket.assigned_to ?? ""} disabled={busy || done || !agents} onChange={(e) => void change(`${path}/assign`, { agent: e.target.value }, "POST")}>
              <option value="" disabled>
                {l("Not assigned", "Ikke tildelt")}
              </option>
              {/* Someone who has left the team is still shown as the current agent. */}
              {ticket.assigned_to && agents && !agents.some((agent) => agent.id === ticket.assigned_to) ? <option value={ticket.assigned_to}>{ticket.agent}</option> : null}
              {agents?.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name} · {code(agent.role)}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field label={l("Priority", "Prioritet")}>
          <Select value={ticket.priority} disabled={busy} onChange={(e) => void change(path, { priority: e.target.value }, "PATCH")}>
            {PRIORITIES.map((value) => (
              <option key={value} value={value}>
                {code(value)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={l("Status", "Status")}>
          <Select value={ticket.status} disabled={busy} onChange={(e) => void change(path, { status: e.target.value }, "PATCH")}>
            {STATUSES.filter((value) => value !== "escalated" || ticket.status === "escalated").map((value) => (
              <option key={value} value={value}>
                {code(value)}
              </option>
            ))}
          </Select>
        </Field>
        {manages && !done ? (
          <Button
            variant="secondary"
            onClick={() =>
              ask({
                title: l("Escalate the ticket", "Eskalér sagen"),
                description: l("The team sees the ticket and your note. The agent stays the same.", "Teamet ser sagen og din note. Medarbejderen er den samme."),
                confirm: l("Escalate", "Eskalér"),
                path: `${path}/escalate`,
                body: (form) => ({ team: form.get("team"), note: form.get("note") }),
                fields: (
                  <>
                    <Field label={l("Team", "Team")} required>
                      <Select name="team" defaultValue="finance">
                        <option value="finance">{code("finance")}</option>
                        <option value="compliance">{code("compliance")}</option>
                      </Select>
                    </Field>
                    <Field label={l("Internal note", "Intern note")} required>
                      <textarea name="note" required maxLength={4000} rows={4} className={inputClass} />
                    </Field>
                  </>
                ),
                done: l("The ticket was escalated.", "Sagen er eskaleret."),
              })
            }
          >
            {l("Escalate", "Eskalér")}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-xs font-medium text-error">
          {error}
        </p>
      ) : null}
    </Panel>
  );
}

/** The access request on this ticket: asked for by the agent, decided by the merchant. */
function AccessPanel({ grants, staff, userId, mayRequest, path, base, ask }: { grants: Grant[]; staff: boolean; userId?: string; mayRequest: boolean; path: string; base: string; ask: Ask }) {
  const l = useLabels();
  const grant = grants[0] as Grant | undefined;
  const live = grant && ["pending", "approved"].includes(grant.status) ? grant : null;
  const left = useCountdown(live?.expires_at);
  const running = live !== null && left > 0;
  if (!running && !mayRequest && grants.length === 0) return null;
  return (
    <Panel className="space-y-3 p-4 text-xs">
      {running ? (
        <GrantDecision grant={live} left={left} staff={staff} own={live.agent_id === userId} base={base} ask={ask} />
      ) : mayRequest ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-foreground-muted">{l("The merchant's data is closed until the owner approves.", "Virksomhedens data er lukket, indtil ejeren godkender.")}</p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              ask({
                title: l("Ask for read-only access?", "Anmod om læseadgang?"),
                description: l("The owner sees your name and your reason, and decides. Access ends by itself after the time limit.", "Ejeren ser dit navn og din årsag og træffer beslutningen. Adgangen ophører automatisk efter tidsfristen."),
                confirm: l("Send request", "Send anmodning"),
                reason: true,
                path: `${path}/access-request`,
                done: l("The owner was asked for access.", "Ejeren er spurgt om adgang."),
              })
            }
          >
            {l("Ask for support access", "Anmod om supportadgang")}
          </Button>
        </div>
      ) : null}
      {grants.length > (running ? 1 : 0) ? (
        <details>
          <summary className="font-semibold text-foreground-muted">{l("Access history", "Adgangshistorik")}</summary>
          <ul className="mt-2 space-y-2">
            {grants.slice(running ? 1 : 0).map((item) => (
              <li key={item.id}>
                <CodeBadge code={item.status} /> {item.agent} · {formatDateTime(item.requested_at)} · {item.reason}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Panel>
  );
}

/** A request that waits for an answer, or access that is running now, with the buttons for this person. */
export function GrantDecision({ grant, left, staff, own, base, ask }: { grant: Grant; left: number; staff: boolean; own: boolean; base: string; ask: Ask }) {
  const l = useLabels();
  const code = useCode();
  const pending = grant.status === "pending";
  const end = () =>
    ask({
      title: l("End support access now?", "Afslut supportadgang nu?"),
      confirm: l("End access", "Afslut adgang"),
      path: `${base}/access-sessions/${grant.id}/${staff ? "end" : "revoke"}`,
      done: l("Support access has ended.", "Supportadgangen er afsluttet."),
    });
  return (
    <div className="space-y-3">
      <p>
        <strong className="text-sm">{grant.agent}</strong> {grant.agent_role ? `(${code(grant.agent_role)}, StarPay)` : null} <CodeBadge code={grant.status} />
      </p>
      <p className="whitespace-pre-wrap break-words">{grant.reason}</p>
      {pending && !staff ? (
        <>
          <p className="text-foreground-muted">
            {l(
              "Approving lets this person see your company details, products, stock, registers, receipts and settings for a short time. They cannot change anything. Customer names are masked, and passwords and PIN codes are never shown.",
              "Hvis du godkender, kan personen i kort tid se dine virksomhedsoplysninger, varer, lager, kasser, kvitteringer og indstillinger. Personen kan ikke ændre noget. Kundenavne er maskeret, og adgangskoder og pinkoder vises aldrig."
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() =>
                ask({
                  title: l(`Let ${grant.agent} see your data?`, `Må ${grant.agent} se dine data?`),
                  description: l("The time starts now. You can end the access at any moment.", "Tiden starter nu. Du kan afslutte adgangen når som helst."),
                  confirm: l("Approve access", "Godkend adgang"),
                  path: `${base}/access-requests/${grant.id}/approve`,
                  done: l("Access is open. You can end it at any time.", "Adgangen er åben. Du kan afslutte den når som helst."),
                })
              }
            >
              {l("Approve", "Godkend")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                ask({
                  title: l("Reject the request?", "Afvis anmodningen?"),
                  confirm: l("Reject", "Afvis"),
                  path: `${base}/access-requests/${grant.id}/reject`,
                  done: l("The request was rejected.", "Anmodningen er afvist."),
                })
              }
            >
              {l("Reject", "Afvis")}
            </Button>
          </div>
        </>
      ) : null}
      {pending && staff ? <p className="text-foreground-muted">{l("Waiting for the owner to decide.", "Venter på ejerens beslutning.")}</p> : null}
      {pending ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <span role="timer" className="font-semibold">
            {l("Read only", "Kun læsning")} · <span className="tabular-nums">{clock(left)}</span> {l("left", "tilbage")}
          </span>
          {staff && own ? (
            <Link href={`/admin/support/sessions/${grant.id}`} className="font-semibold text-accent hover:underline">
              {l("Open support view", "Åbn supportvisning")}
            </Link>
          ) : null}
          {!staff || own ? (
            <Button size="sm" variant="danger" onClick={end}>
              {l("End access", "Afslut adgang")}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}
