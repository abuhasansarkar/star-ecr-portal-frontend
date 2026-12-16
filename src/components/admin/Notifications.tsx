"use client";

import { useState } from "react";
import Link from "next/link";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { Button, CardSkeleton, Field, Input, inputClass, Select, StatCard } from "@/components/ui/primitives";
import { formatDateTime, getErrorMessage } from "@/utils/format";
import { CodeBadge, useCode } from "./codes";
import { MerchantLink, type Merchant } from "./Merchants";
import { platform, useData, useLabels, useListQuery, type Page } from "./platform";
import { Facts, FilterSelect, LoadError, PageHeader, Panel, Table, useActions } from "./ui";

interface Audience {
  type: string;
  ids?: string[];
  version?: string;
}
interface Campaign {
  id: string;
  title: string;
  body: string;
  audience: Audience;
  send_email: boolean;
  send_device: boolean;
  created_at: string;
  scheduled_at: string | null;
  sent_at: string | null;
  cancelled_at: string | null;
  recipient_count: number | null;
  author: string | null;
  status: string;
}
interface Options {
  audiences: string[];
  channels: { email: boolean; webPush: boolean; androidPush: boolean };
  versions: string[];
}
type Target = { id: string; label: string };

const PICKED = ["merchants", "branches", "devices"];
const path = (id: string, action = "") => `admin/notifications/campaigns/${id}${action}`;

export function Announcements() {
  const l = useLabels();
  const code = useCode();
  const { data, error, reload } = useData<Page<Campaign>>(`admin/notifications/campaigns${useListQuery()}`, 30_000);
  const options = useData<Options>("admin/notifications/options");
  const { ask, view, setToast } = useActions(reload);
  // `key` starts every composer empty or with the chosen draft.
  const [composer, setComposer] = useState<{ key: number; open: boolean; draft?: Campaign }>({ key: 0, open: false });
  const compose = (draft?: Campaign) => setComposer((previous) => ({ key: previous.key + 1, open: true, draft }));

  return (
    <>
      {view}
      <PageHeader title={l("Announcements", "Meddelelser")} description={l("Messages from StarPay to merchants and their registers.", "Beskeder fra StarPay til virksomheder og deres kasser.")}>
        <Button disabled={!options.data} onClick={() => compose()}>
          {l("New announcement", "Ny meddelelse")}
        </Button>
      </PageHeader>
      <FilterSelect name="status" label={l("Any status", "Alle statusser")} options={["draft", "scheduled", "sent", "cancelled"]} />
      <Table
        caption={l("Announcements", "Meddelelser")}
        rows={data?.items}
        rowKey={(c) => c.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("No announcements yet.", "Ingen meddelelser endnu.")}
        columns={[
          {
            key: "title",
            header: l("Announcement", "Meddelelse"),
            cell: (c) => (
              <>
                <Link href={`/admin/notifications/campaigns/${c.id}`} className="font-semibold text-accent hover:underline">
                  {c.title}
                </Link>
                <span className="block text-[11px] text-foreground-muted">{c.author}</span>
              </>
            ),
          },
          { key: "audience", header: l("Audience", "Målgruppe"), cell: (c) => code(`audience_${c.audience.type}`) },
          { key: "status", header: l("Status", "Status"), cell: (c) => <CodeBadge code={c.status} /> },
          { key: "when", header: l("Sent or planned", "Sendt eller planlagt"), cell: (c) => formatDateTime(c.sent_at ?? c.scheduled_at) },
          { key: "count", header: l("Recipients", "Modtagere"), align: "right", cell: (c) => c.recipient_count ?? "—" },
          {
            key: "actions",
            header: l("Actions", "Handlinger"),
            cell: (c) =>
              ["draft", "scheduled"].includes(c.status) ? (
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => compose(c)}>
                    {l("Edit", "Redigér")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      ask({
                        title: l(`Cancel "${c.title}"?`, `Annullér "${c.title}"?`),
                        description: l("It will not be sent.", "Den bliver ikke sendt."),
                        confirm: l("Cancel announcement", "Annullér meddelelse"),
                        danger: true,
                        path: path(c.id, "/cancel"),
                        done: l("The announcement was cancelled.", "Meddelelsen er annulleret."),
                      })
                    }
                  >
                    {l("Cancel", "Annullér")}
                  </Button>
                </div>
              ) : null,
          },
        ]}
      />
      {options.data ? (
        <Composer
          key={composer.key}
          open={composer.open}
          draft={composer.draft}
          options={options.data}
          onClose={() => setComposer((previous) => ({ ...previous, open: false }))}
          onDone={(message) => {
            setComposer((previous) => ({ ...previous, open: false }));
            setToast({ type: "success", message });
            reload();
          }}
        />
      ) : null}
    </>
  );
}

interface Message {
  title: string;
  body: string;
  audience: Audience;
  email: boolean;
  device: boolean;
}
type Preview = { merchants: number; devices: number; sample: string[] };

/** Write, then see exactly who gets it, then choose to send, schedule or keep a draft. */
function Composer({ open, draft, options, onClose, onDone }: { open: boolean; draft?: Campaign; options: Options; onClose: () => void; onDone: (message: string) => void }) {
  const l = useLabels();
  const code = useCode();
  const [type, setType] = useState(draft && options.audiences.includes(draft.audience.type) ? draft.audience.type : options.audiences[0]);
  const [targets, setTargets] = useState<Target[]>(() => (draft?.audience.ids ?? []).map((id) => ({ id, label: id })));
  const [message, setMessage] = useState<Message | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [saved, setSaved] = useState(draft?.id);
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err: unknown) {
      setError(getErrorMessage(err, l("The announcement could not be saved.", "Meddelelsen kunne ikke gemmes.")));
    } finally {
      setBusy(false);
    }
  };
  const showPreview = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const audience: Audience = PICKED.includes(type) ? { type, ids: targets.map((target) => target.id) } : type === "app_version" ? { type, version: String(form.get("version") ?? "") } : { type };
    const next = { title: String(form.get("title")), body: String(form.get("body")), audience, email: form.has("email"), device: form.has("device") };
    void run(async () => {
      setPreview(await platform<Preview>("admin/notifications/preview", { audience }));
      setMessage(next);
    });
  };
  /** Saves the text first, so a refused sending leaves a draft behind and never a second copy. */
  const finish = (action: "" | "/send" | "/schedule", done: string) =>
    run(async () => {
      let id = saved;
      if (id) await platform(path(id), message!, "PATCH");
      else {
        id = (await platform<{ id: string }>("admin/notifications/campaigns", message!)).id;
        setSaved(id);
      }
      if (action) await platform(path(id, action), action === "/schedule" ? { when: new Date(when).toISOString() } : {});
      onDone(done);
    });

  const channel = (name: "email" | "device", text: string, available: boolean, checked: boolean | undefined) => (
    <label className={`flex items-center gap-2 text-xs ${available ? "" : "text-foreground-muted"}`}>
      <input type="checkbox" name={name} defaultChecked={available && checked} disabled={!available} /> {text}
      {available ? null : ` (${l("not set up", "ikke konfigureret")})`}
    </label>
  );
  const previewing = message !== null && preview !== null;
  return (
    <ModalDrawer open={open} onClose={() => !busy && onClose()} title={draft ? l("Edit announcement", "Redigér meddelelse") : l("New announcement", "Ny meddelelse")} size="lg" guardUnsaved>
      <form onSubmit={showPreview} className={previewing ? "hidden" : "space-y-4"}>
        <Field label={l("Title", "Titel")} required>
          <Input name="title" required maxLength={120} defaultValue={draft?.title} />
        </Field>
        <Field label={l("Message", "Besked")} required>
          <textarea name="body" required maxLength={2000} rows={6} className={inputClass} defaultValue={draft?.body} />
        </Field>
        <Field label={l("Who gets it", "Hvem får den")} required>
          <Select
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setTargets([]);
            }}
          >
            {options.audiences.map((audience) => (
              <option key={audience} value={audience}>
                {code(`audience_${audience}`)}
              </option>
            ))}
          </Select>
        </Field>
        {PICKED.includes(type) ? <TargetPicker type={type} targets={targets} onChange={setTargets} /> : null}
        {type === "app_version" ? (
          <Field label={l("App version", "App-version")} required>
            <Select name="version" required defaultValue={draft?.audience.version}>
              {options.versions.map((version) => (
                <option key={version} value={version}>
                  {version}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}
        <fieldset className="space-y-2">
          <legend className="mb-1 text-xs font-semibold">{l("Send through", "Send via")}</legend>
          <p className="text-xs text-foreground-muted">{l("It always appears in the merchant's portal.", "Den vises altid i virksomhedens portal.")}</p>
          {channel("email", l("Email to the owner", "E-mail til ejeren"), options.channels.email, draft?.send_email)}
          {/* Registers also fetch announcements by themselves, so this works without Android push. */}
          {channel("device", l("Registers (shown on the ECR)", "Kasser (vises på kasseapparatet)"), true, draft?.send_device)}
        </fieldset>
        {error ? <ErrorText text={error} /> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {l("Close", "Luk")}
          </Button>
          <Button type="submit" busy={busy} disabled={PICKED.includes(type) && targets.length === 0}>
            {l("Preview", "Forhåndsvis")}
          </Button>
        </div>
      </form>
      {previewing ? (
        <div className="space-y-4">
          <Panel className="p-5">
            <p className="text-sm font-bold">{message.title}</p>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm">{message.body}</p>
          </Panel>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label={l("Merchants", "Virksomheder")} value={preview.merchants} hint={code(`audience_${message.audience.type}`)} />
            <StatCard label={l("Registers", "Kasser")} value={message.device ? preview.devices : 0} hint={message.device ? undefined : l("Not chosen", "Ikke valgt")} />
          </div>
          <p className="text-xs text-foreground-muted">
            {preview.sample.length ? `${preview.sample.map((company) => company ?? "—").join(", ")}${preview.merchants > preview.sample.length ? ` ${l("and", "og")} ${preview.merchants - preview.sample.length} ${l("more", "flere")}` : ""}` : l("Nobody matches this audience right now.", "Ingen passer til denne målgruppe lige nu.")}
          </p>
          <p className="text-xs text-foreground-muted">
            {l("Channels", "Kanaler")}: {[l("portal", "portal"), message.email && l("email", "e-mail"), message.device && l("registers", "kasser")].filter(Boolean).join(", ")}
          </p>
          <Field label={l("Send later", "Send senere")} hint={l("Your local time. Recipients are found again when it is sent.", "Din lokale tid. Modtagerne findes igen, når den sendes.")}>
            <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </Field>
          {error ? <ErrorText text={error} /> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => setPreview(null)}>
              {l("Back", "Tilbage")}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => void finish("", l("The draft was saved.", "Kladden er gemt."))}>
              {l("Save draft", "Gem kladde")}
            </Button>
            {when ? (
              <Button busy={busy} onClick={() => void finish("/schedule", l("The announcement is scheduled.", "Meddelelsen er planlagt."))}>
                {l("Schedule", "Planlæg")}
              </Button>
            ) : (
              <Button busy={busy} disabled={preview.merchants === 0} onClick={() => void finish("/send", l("The announcement was sent.", "Meddelelsen er sendt."))}>
                {l(`Send to ${preview.merchants} now`, `Send til ${preview.merchants} nu`)}
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </ModalDrawer>
  );
}

const ErrorText = ({ text }: { text: string }) => (
  <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs font-medium text-error-foreground">
    {text}
  </p>
);

/** Up to 50 merchants, or branches/registers of merchants, found by searching. */
function TargetPicker({ type, targets, onChange }: { type: string; targets: Target[]; onChange: (targets: Target[]) => void }) {
  const l = useLabels();
  const [search, setSearch] = useState("");
  const [merchant, setMerchant] = useState<Target | null>(null);
  const merchants = useData<Page<Merchant>>(`admin/merchants?limit=10&q=${encodeURIComponent(search.trim())}`);
  const parts = useData<{ id: string; name: string }[]>(merchant ? `admin/notifications/targets?type=${type}&merchant=${encodeURIComponent(merchant.id)}` : null);
  const choices: Target[] = type === "merchants" ? (merchants.data?.items ?? []).map((m) => ({ id: m.id, label: m.company ?? m.id })) : (parts.data ?? []).map((part) => ({ id: part.id, label: `${part.name} (${merchant?.label})` }));
  const toggle = (target: Target) => onChange(targets.some((item) => item.id === target.id) ? targets.filter((item) => item.id !== target.id) : [...targets, target]);
  return (
    <div className="space-y-3 rounded-xl border border-border p-3">
      <Field label={l("Find a merchant", "Find en virksomhed")}>
        <Input
          type="search"
          value={search}
          placeholder={l("Company, CVR or ID", "Virksomhed, CVR eller ID")}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        />
      </Field>
      {type === "merchants" ? null : (
        <div className="flex flex-wrap gap-2">
          {merchants.data?.items.map((m) => (
            <Button key={m.id} size="sm" variant={merchant?.id === m.id ? "primary" : "secondary"} aria-pressed={merchant?.id === m.id} onClick={() => setMerchant({ id: m.id, label: m.company ?? m.id })}>
              {m.company ?? m.id}
            </Button>
          ))}
        </div>
      )}
      <div className="max-h-48 space-y-1 overflow-y-auto">
        {choices.map((choice) => {
          const chosen = targets.some((item) => item.id === choice.id);
          return (
            <label key={choice.id} className="flex items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-background-subtle">
              <input type="checkbox" checked={chosen} disabled={!chosen && targets.length >= 50} onChange={() => toggle(choice)} /> {choice.label}
            </label>
          );
        })}
        {choices.length === 0 && (type === "merchants" ? merchants.data : parts.data) ? <p className="p-2 text-xs text-foreground-muted">{l("Nothing found.", "Intet fundet.")}</p> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <strong>
          {l("Chosen", "Valgt")}: {targets.length} / 50
        </strong>
        {targets.map((target) => (
          <button key={target.id} type="button" aria-label={l(`Remove ${target.label}`, `Fjern ${target.label}`)} className="rounded-full bg-accent-subtle px-2 py-0.5 font-semibold text-accent" onClick={() => toggle(target)}>
            {target.label} ×
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Deliveries */

type Recipient = { merchant_id: string; company: string | null; read_at: string | null; email: string; devices: number; devices_shown: number };

/** One announcement with who received it, who read it and on how many registers it was shown. */
export function CampaignDetail({ id }: { id: string }) {
  const l = useLabels();
  const code = useCode();
  const { data, error, reload } = useData<Page<Recipient> & { campaign: Campaign; totals: Record<"recipients" | "read" | "emailed" | "email_failed" | "devices" | "devices_shown", number> }>(`${path(id, "/recipients")}${useListQuery()}`, 30_000);
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <CardSkeleton count={2} className="h-32" />;
  const { campaign, totals } = data;
  return (
    <>
      <Link href="/admin/notifications" className="text-xs font-semibold text-foreground-muted hover:text-foreground">
        ← {l("All announcements", "Alle meddelelser")}
      </Link>
      <PageHeader title={campaign.title} description={<CodeBadge code={campaign.status} />} />
      <Panel>
        <p className="whitespace-pre-wrap break-words p-5 text-sm">{campaign.body}</p>
        <div className="border-t border-border">
          <Facts
            items={[
              [l("Audience", "Målgruppe"), code(`audience_${campaign.audience.type}`)],
              [l("Written by", "Skrevet af"), campaign.author],
              [l("Sent", "Sendt"), formatDateTime(campaign.sent_at)],
              [l("Scheduled", "Planlagt"), formatDateTime(campaign.scheduled_at)],
            ]}
          />
        </div>
      </Panel>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={l("Merchants", "Virksomheder")} value={totals.recipients} />
        <StatCard label={l("Read in the portal", "Læst i portalen")} value={totals.read} />
        <StatCard label={l("Emails accepted", "E-mails accepteret")} value={campaign.send_email ? totals.emailed : "—"} hint={campaign.send_email ? `${totals.email_failed} ${l("failed", "fejlet")}` : l("Not used", "Ikke brugt")} tone={totals.email_failed ? "warning" : "default"} />
        <StatCard label={l("Shown on registers", "Vist på kasser")} value={campaign.send_device ? `${totals.devices_shown} / ${totals.devices}` : "—"} hint={campaign.send_device ? undefined : l("Not used", "Ikke brugt")} />
      </div>
      <Table
        caption={l("Recipients", "Modtagere")}
        rows={data.items}
        rowKey={(r) => r.merchant_id}
        page={data}
        empty={l("Nobody has received it yet.", "Ingen har modtaget den endnu.")}
        columns={[
          { key: "merchant", header: l("Merchant", "Virksomhed"), cell: (r) => <MerchantLink id={r.merchant_id} name={r.company} /> },
          { key: "read", header: l("Read", "Læst"), cell: (r) => formatDateTime(r.read_at) },
          { key: "email", header: l("Email", "E-mail"), cell: (r) => <CodeBadge code={r.email} /> },
          { key: "devices", header: l("Shown on registers", "Vist på kasser"), align: "right", cell: (r) => `${r.devices_shown} / ${r.devices}` },
        ]}
      />
    </>
  );
}

interface Delivery {
  id: string;
  channel: string;
  subject: string;
  merchant_id: string;
  company: string | null;
  register: string | null;
  created_at: string;
  attempts: number | null;
  error: string | null;
  status: string;
}

export function Deliveries() {
  const l = useLabels();
  const code = useCode();
  const { data, error, reload } = useData<Page<Delivery>>(`admin/notifications/deliveries${useListQuery()}`, 30_000);
  const { ask, view } = useActions(reload);
  return (
    <>
      {view}
      <PageHeader
        title={l("Delivery history", "Leveringshistorik")}
        description={l("Accepted: the mail or push service took it. Delivered: the register or browser confirmed it.", "Accepteret: mail- eller beskedtjenesten modtog den. Leveret: kassen eller browseren har bekræftet den.")}
      />
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect name="status" label={l("Any status", "Alle statusser")} options={["failed", "pending", "accepted", "delivered"]} />
        <FilterSelect name="channel" label={l("Any channel", "Alle kanaler")} options={["device", "browser", "email"]} />
      </div>
      <Table
        caption={l("Delivery history", "Leveringshistorik")}
        rows={data?.items}
        rowKey={(d) => `${d.channel}:${d.id}`}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("No deliveries match these filters.", "Ingen leveringer passer til filtrene.")}
        columns={[
          { key: "at", header: l("Created", "Oprettet"), cell: (d) => <span className="whitespace-nowrap">{formatDateTime(d.created_at)}</span> },
          { key: "merchant", header: l("Merchant", "Virksomhed"), cell: (d) => <MerchantLink id={d.merchant_id} name={d.company} /> },
          { key: "channel", header: l("Channel", "Kanal"), cell: (d) => [code(d.channel), d.register].filter(Boolean).join(" · ") },
          { key: "subject", header: l("Message", "Besked"), cell: (d) => (d.channel === "email" ? d.subject : code(d.subject)) },
          { key: "status", header: l("Status", "Status"), cell: (d) => <CodeBadge code={d.status} /> },
          {
            key: "error",
            header: l("Error", "Fejl"),
            cell: (d) => (d.error ? `${code(d.error)}${d.attempts ? ` (${d.attempts} ${l("attempts", "forsøg")})` : ""}` : "—"),
          },
          {
            key: "retry",
            header: l("Actions", "Handlinger"),
            cell: (d) =>
              d.status === "failed" ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    ask({
                      title: l("Try this delivery again?", "Prøv leveringen igen?"),
                      confirm: l("Try again", "Prøv igen"),
                      path: `admin/notifications/deliveries/${d.id}/retry`,
                      done: l("The delivery is in the queue again.", "Leveringen er sat i kø igen."),
                    })
                  }
                >
                  {l("Retry", "Prøv igen")}
                </Button>
              ) : null,
          },
        ]}
      />
    </>
  );
}
