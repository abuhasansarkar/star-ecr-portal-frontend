"use client";

import { useState } from "react";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { Button, CardSkeleton, Field, Input, Select } from "@/components/ui/primitives";
import { useAuth } from "@/hooks";
import { formatDateTime } from "@/utils/format";
import { CodeBadge, useCode } from "./codes";
import { MerchantLink } from "./Merchants";
import { useData, useFilters, useLabels, useListQuery, useStaff, type Page } from "./platform";
import { Facts, FilterDate, FilterSelect, LoadError, PageHeader, Panel, SearchBox, Table, useActions, type ActionSpec } from "./ui";

export const ROLES = ["super_admin", "admin", "support", "finance", "compliance"];

interface Person {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
  two_factor: boolean;
  last_login: string | null;
  created_at: string;
  invited_by: string | null;
  open_tickets: number;
}
interface AuditEntry {
  id: number;
  action: string;
  category: string;
  actor: string | null;
  actor_role: string;
  merchant_id: string | null;
  company: string | null;
  target: string | null;
  reason: string | null;
  details: unknown;
  previous_values: unknown;
  updated_values: unknown;
  request_id: string | null;
  result: string;
  created_at: string;
}

function RoleSelect({ defaultValue = "support" }: { defaultValue?: string }) {
  const l = useLabels();
  const code = useCode();
  return (
    <Field label={l("Role", "Rolle")} required>
      <Select name="role" defaultValue={defaultValue}>
        {ROLES.map((role) => (
          <option key={role} value={role}>
            {code(role)}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Opens the form that invites a colleague. */
function useInvite(ask: (spec: ActionSpec) => void) {
  const l = useLabels();
  return () =>
    ask({
      title: l("Invite a colleague", "Invitér en kollega"),
      description: l("They get a personal link that works once. They choose a password and can turn on two-factor sign-in afterwards.", "De får et personligt link, der virker én gang. De vælger en adgangskode og kan bagefter slå totrinslogin til."),
      confirm: l("Send invitation", "Send invitation"),
      path: "admin/platform-users/invite",
      body: (form) => ({ email: form.get("email"), role: form.get("role") }),
      fields: (
        <>
          <Field label={l("Email", "E-mail")} required>
            <Input name="email" type="email" required maxLength={254} />
          </Field>
          <RoleSelect />
        </>
      ),
      done: l("The invitation was sent.", "Invitationen er sendt."),
    });
}

export function PlatformUsers() {
  const l = useLabels();
  const { data, error, reload } = useData<Page<Person>>(`admin/platform-users${useListQuery()}`);
  const { ask, view } = useActions(reload);
  const invite = useInvite(ask);
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <>
      <PageHeader title={l("Platform users", "Platformbrugere")} description={l("People who work in this console. They have no access to the merchant portal.", "Personer, der arbejder i denne konsol. De har ikke adgang til virksomhedernes portal.")}>
        <Button onClick={invite}>{l("Invite colleague", "Invitér kollega")}</Button>
      </PageHeader>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox placeholder={l("Search name or email", "Søg på navn eller e-mail")} />
        <FilterSelect name="role" label={l("Any role", "Alle roller")} options={ROLES} />
        <FilterSelect name="status" label={l("Any status", "Alle statusser")} options={["active", "pending_setup", "suspended", "deactivated"]} />
      </div>
      <Table
        caption={l("Platform users", "Platformbrugere")}
        rows={data?.items}
        rowKey={(p) => p.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("Nobody matches these filters.", "Ingen passer til filtrene.")}
        columns={[
          {
            key: "name",
            header: l("Name", "Navn"),
            cell: (p) => (
              <>
                <button type="button" className="text-left font-semibold text-accent hover:underline" onClick={() => setSelected(p.id)}>
                  {p.name}
                </button>
                <span className="block break-all text-[11px] text-foreground-muted">{p.email}</span>
              </>
            ),
          },
          { key: "role", header: l("Role", "Rolle"), cell: (p) => <CodeBadge code={p.role} /> },
          { key: "status", header: l("Status", "Status"), cell: (p) => <CodeBadge code={p.status} /> },
          { key: "2fa", header: l("Two-factor", "Totrinslogin"), cell: (p) => (p.two_factor ? l("On", "Til") : l("Off", "Fra")) },
          { key: "login", header: l("Last sign-in", "Seneste login"), cell: (p) => formatDateTime(p.last_login) },
          { key: "tickets", header: l("Open tickets", "Åbne sager"), align: "right", cell: (p) => p.open_tickets },
        ]}
      />
      <PersonDrawer id={selected} onClose={() => setSelected(null)} onChanged={reload} />
      {view}
    </>
  );
}

function PersonDrawer({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const l = useLabels();
  const code = useCode();
  const { user } = useAuth();
  const base = `admin/platform-users/${encodeURIComponent(id ?? "")}`;
  const { data: person, error, reload } = useData<Person & { activity: AuditEntry[] }>(id && base);
  const { ask, view } = useActions(() => {
    reload();
    onChanged();
  });
  const signOut = l("The person is signed out everywhere, and running support access ends.", "Personen logges ud overalt, og igangværende supportadgang ophører.");
  const change = (action: string, title: string, description: string, confirm: string, danger = false) => ask({ title, description, confirm, danger, reason: true, path: `${base}/${action}`, done: l("The change was saved.", "Ændringen er gemt.") });
  return (
    <>
      <ModalDrawer open={id !== null} onClose={onClose} title={person?.name ?? l("Platform user", "Platformbruger")} subtitle={person?.email} size="xl">
        {error ? <LoadError message={error} onRetry={reload} /> : null}
        {!person && !error ? <CardSkeleton count={2} className="h-28" /> : null}
        {person ? (
          <div className="space-y-5">
            <Facts
              items={[
                [l("Role", "Rolle"), <CodeBadge key="r" code={person.role} />],
                [l("Status", "Status"), <CodeBadge key="s" code={person.status} />],
                [l("Two-factor", "Totrinslogin"), person.two_factor ? l("On", "Til") : l("Off", "Fra")],
                [l("Last sign-in", "Seneste login"), formatDateTime(person.last_login)],
                [l("Added", "Tilføjet"), formatDateTime(person.created_at)],
                [l("Invited by", "Inviteret af"), person.invited_by],
              ]}
            />
            {person.id === user?.id ? (
              <p className="px-5 text-xs text-foreground-muted">{l("Another Super Admin must change your own membership.", "En anden superadministrator skal ændre dit eget medlemskab.")}</p>
            ) : (
              <div className="flex flex-wrap gap-2 px-5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    ask({
                      title: l(`Change role for ${person.name}`, `Skift rolle for ${person.name}`),
                      description: signOut,
                      confirm: l("Change role", "Skift rolle"),
                      reason: true,
                      method: "PATCH",
                      path: `${base}/role`,
                      body: (form) => ({ role: form.get("role") }),
                      fields: <RoleSelect defaultValue={person.role} />,
                      done: l("The role was changed.", "Rollen er ændret."),
                    })
                  }
                >
                  {l("Change role", "Skift rolle")}
                </Button>
                {["active", "pending_setup"].includes(person.status) ? (
                  <Button size="sm" variant="danger" onClick={() => change("suspend", l(`Suspend ${person.name}?`, `Suspendér ${person.name}?`), signOut, l("Suspend", "Suspendér"), true)}>
                    {l("Suspend", "Suspendér")}
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => change("reactivate", l(`Give ${person.name} access again?`, `Giv ${person.name} adgang igen?`), l("They keep their role and sign in again.", "Personen beholder sin rolle og logger ind igen."), l("Reactivate", "Genaktivér"))}>
                    {l("Reactivate", "Genaktivér")}
                  </Button>
                )}
                {person.status !== "deactivated" ? (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => change("deactivate", l(`Deactivate ${person.name}?`, `Deaktivér ${person.name}?`), `${signOut} ${l("Their open tickets go back to the queue.", "Personens åbne sager går tilbage i køen.")}`, l("Deactivate", "Deaktivér"), true)}
                  >
                    {l("Deactivate", "Deaktivér")}
                  </Button>
                ) : null}
              </div>
            )}
            <h3 className="text-sm font-bold">{l("Recent activity", "Seneste aktivitet")}</h3>
            <Table
              caption={l("Recent activity", "Seneste aktivitet")}
              rows={person.activity}
              rowKey={(a) => a.id}
              empty={l("No activity yet.", "Ingen aktivitet endnu.")}
              columns={[
                { key: "at", header: l("Time", "Tidspunkt"), cell: (a) => formatDateTime(a.created_at) },
                { key: "action", header: l("Action", "Handling"), cell: (a) => code(a.action) },
                { key: "by", header: l("By", "Af"), cell: (a) => a.actor ?? "—" },
                { key: "result", header: l("Result", "Resultat"), cell: (a) => <CodeBadge code={a.result} /> },
              ]}
            />
          </div>
        ) : null}
      </ModalDrawer>
      {view}
    </>
  );
}

/* ------------------------------------------------------------------ Roles */

const PERMISSION_GROUPS: { en: string; da: string; items: [permission: string, en: string, da: string][] }[] = [
  {
    en: "Merchants",
    da: "Virksomheder",
    items: [
      ["directory", "See the merchant list and details", "Se virksomhedsliste og detaljer"],
      ["contacts", "See the owner's contact details", "Se ejerens kontaktoplysninger"],
      ["team", "See the merchant's team", "Se virksomhedens team"],
      ["export", "Export the merchant list", "Eksportér virksomhedslisten"],
      ["invite", "Invite merchants", "Invitér virksomheder"],
      ["activate", "Activate, and send account recovery", "Aktivér, og send genoprettelse af adgang"],
      ["verify", "Verify CVR ownership", "Verificér CVR-ejerskab"],
      ["whitelist", "Approve foreign businesses", "Godkend udenlandske virksomheder"],
      ["suspend", "Suspend, reactivate and close", "Suspendér, genaktivér og luk"],
    ],
  },
  {
    en: "Registers",
    da: "Kasser",
    items: [
      ["devices", "See registers", "Se kasser"],
      ["sync", "Request a full sync", "Bestil fuld synkronisering"],
      ["revoke", "Disconnect and replace registers", "Frakobl og udskift kasser"],
    ],
  },
  {
    en: "Finance",
    da: "Økonomi",
    items: [
      ["revenue", "See StarPay's revenue", "Se StarPays omsætning"],
      ["subscriptions", "See subscriptions and plans", "Se abonnementer og planer"],
      ["billing", "Change plans and subscriptions", "Ændr planer og abonnementer"],
      ["invoices", "See invoices", "Se fakturaer"],
      ["invoice", "Record payments", "Registrér betalinger"],
      ["exceptions", "See payment exceptions", "Se betalingsafvigelser"],
      ["payments", "See amounts and provider answers", "Se beløb og udbyderens svar"],
    ],
  },
  {
    en: "Compliance",
    da: "Compliance",
    items: [
      ["compliance", "See compliance status", "Se compliance-status"],
      ["evidence", "See SAF-T, certificate and journal evidence", "Se dokumentation for SAF-T, certifikater og journal"],
    ],
  },
  {
    en: "Support",
    da: "Support",
    items: [
      ["tickets", "Work on own or escalated tickets", "Arbejd med egne eller eskalerede sager"],
      ["tickets_all", "See, assign and escalate every ticket", "Se, tildel og eskalér alle sager"],
      ["assist", "Ask the owner for support access", "Anmod ejeren om supportadgang"],
    ],
  },
  {
    en: "Platform",
    da: "Platform",
    items: [
      ["overview", "Open the overview dashboard", "Åbn overbliksdashboardet"],
      ["announce", "Send announcements to chosen recipients", "Send meddelelser til valgte modtagere"],
      ["broadcast", "Send announcements to everyone", "Send meddelelser til alle"],
      ["audit", "See the audit log within own area", "Se revisionsloggen inden for eget område"],
      ["audit_all", "See the whole audit log", "Se hele revisionsloggen"],
      ["staff", "Manage platform users", "Administrér platformbrugere"],
      ["settings", "Change platform settings", "Ændr platformindstillinger"],
      ["system", "See system health and jobs", "Se systemstatus og job"],
    ],
  },
];

export function Roles() {
  const l = useLabels();
  const code = useCode();
  const { data, error, reload } = useData<{ roles: Record<string, string[]> }>("admin/permissions");
  if (error) return <LoadError message={error} onRetry={reload} />;
  const known = new Set(PERMISSION_GROUPS.flatMap((group) => group.items.map(([permission]) => permission)));
  // A permission added later still shows, under its own name.
  const unknown = data ? [...new Set(Object.values(data.roles).flat())].filter((permission) => !known.has(permission)) : [];
  const groups = [...PERMISSION_GROUPS, ...(unknown.length ? [{ en: "Other", da: "Andet", items: unknown.map((permission): [string, string, string] => [permission, code(permission), code(permission)]) }] : [])];
  return (
    <>
      <PageHeader title={l("Roles and permissions", "Roller og rettigheder")} description={l("What each platform role may do. The roles are fixed and enforced by the server. Merchant team roles are separate and are managed by each merchant.", "Hvad hver platformrolle må. Rollerne er faste og håndhæves af serveren. Virksomhedernes teamroller er adskilt og styres af den enkelte virksomhed.")} />
      {!data ? (
        <CardSkeleton count={2} className="h-40" />
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">{l("Permissions per role", "Rettigheder pr. rolle")}</caption>
              <thead>
                <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
                  <th scope="col" className="p-3.5">
                    {l("Permission", "Rettighed")}
                  </th>
                  {ROLES.map((role) => (
                    <th key={role} scope="col" className="p-3.5 text-center">
                      {code(role)}
                    </th>
                  ))}
                </tr>
              </thead>
              {groups.map((group) => (
                <tbody key={group.en} className="divide-y divide-border border-b border-border">
                  <tr>
                    <th scope="rowgroup" colSpan={ROLES.length + 1} className="bg-background-subtle px-3.5 py-2 text-xs font-bold">
                      {l(group.en, group.da)}
                    </th>
                  </tr>
                  {group.items.map(([permission, en, da]) => (
                    <tr key={permission}>
                      <th scope="row" className="p-3.5 font-medium">
                        {l(en, da)}
                      </th>
                      {ROLES.map((role) => (
                        <td key={role} className="p-3.5 text-center">
                          {data.roles[role]?.includes(permission) ? <span className="font-bold text-success">✓<span className="sr-only">{l("Yes", "Ja")}</span></span> : <span className="text-foreground-subtle">–<span className="sr-only">{l("No", "Nej")}</span></span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}

/* ------------------------------------------------------------ Invitations */

type Invitation = { id: string; email: string; role: string; created_at: string; expires_at: string; accepted_at: string | null; invited_by: string | null; status: string };

export function Invitations() {
  const l = useLabels();
  const { data, error, reload } = useData<Page<Invitation>>(`admin/invitations${useListQuery()}`);
  const { ask, view } = useActions(reload);
  const invite = useInvite(ask);
  return (
    <>
      {view}
      <PageHeader title={l("Invitations", "Invitationer")} description={l("Invite the same address again to send a new link; the old one stops working.", "Invitér samme adresse igen for at sende et nyt link; det gamle holder op med at virke.")}>
        <Button onClick={invite}>{l("Invite colleague", "Invitér kollega")}</Button>
      </PageHeader>
      <FilterSelect name="status" label={l("Any status", "Alle statusser")} options={["invited", "accepted", "expired", "revoked"]} />
      <Table
        caption={l("Invitations", "Invitationer")}
        rows={data?.items}
        rowKey={(i) => i.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("No invitations match this filter.", "Ingen invitationer passer til filteret.")}
        columns={[
          { key: "email", header: l("Email", "E-mail"), cell: (i) => <span className="break-all font-semibold">{i.email}</span> },
          { key: "role", header: l("Role", "Rolle"), cell: (i) => <CodeBadge code={i.role} /> },
          { key: "status", header: l("Status", "Status"), cell: (i) => <CodeBadge code={i.status} /> },
          { key: "by", header: l("Invited by", "Inviteret af"), cell: (i) => i.invited_by ?? "—" },
          { key: "sent", header: l("Sent", "Sendt"), cell: (i) => formatDateTime(i.created_at) },
          { key: "expires", header: l("Expires", "Udløber"), cell: (i) => formatDateTime(i.expires_at) },
          {
            key: "actions",
            header: l("Actions", "Handlinger"),
            cell: (i) =>
              i.status === "invited" ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    ask({
                      title: l(`Withdraw the invitation to ${i.email}?`, `Træk invitationen til ${i.email} tilbage?`),
                      confirm: l("Withdraw", "Træk tilbage"),
                      danger: true,
                      path: `admin/invitations/${i.id}/revoke`,
                      done: l("The link no longer works.", "Linket virker ikke længere."),
                    })
                  }
                >
                  {l("Withdraw", "Træk tilbage")}
                </Button>
              ) : null,
          },
        ]}
      />
    </>
  );
}

/* -------------------------------------------------------------- Audit log */

export function AuditLogs() {
  const l = useLabels();
  const code = useCode();
  const { can, role } = useStaff();
  const { values, set } = useFilters();
  const { data, error, reload } = useData<Page<AuditEntry>>(`admin/audit-logs${useListQuery()}`);
  const [selected, setSelected] = useState<AuditEntry | null>(null);
  const filtered = Object.keys(values).some((key) => !["page", "limit"].includes(key));
  return (
    <>
      <PageHeader
        title={l("Audit log", "Revisionslog")}
        description={can("audit_all") ? l("Every change made in this console. Entries cannot be edited or deleted.", "Alle ændringer foretaget i denne konsol. Poster kan ikke ændres eller slettes.") : role === "support" ? l("What you have done yourself.", "Det, du selv har gjort.") : l("Changes within your area.", "Ændringer inden for dit område.")}
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox placeholder={l("Search person, merchant, reason or request ID", "Søg på person, virksomhed, årsag eller anmodnings-ID")} />
        {can("audit_all") ? <FilterSelect name="category" label={l("Any area", "Alle områder")} options={["operations", "support", "finance", "compliance", "administration"]} /> : null}
        <FilterSelect name="result" label={l("Any result", "Alle resultater")} options={["success", "denied", "failed"]} />
        <FilterDate name="from" label={l("From", "Fra")} />
        <FilterDate name="to" label={l("To", "Til")} />
        {filtered ? (
          <Button size="sm" variant="ghost" onClick={() => set(Object.fromEntries(Object.keys(values).map((key) => [key, null])))}>
            {l("Clear filters", "Ryd filtre")}
          </Button>
        ) : null}
      </div>
      <Table
        caption={l("Audit log", "Revisionslog")}
        rows={data?.items}
        rowKey={(a) => a.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("No entries match these filters.", "Ingen poster passer til filtrene.")}
        columns={[
          { key: "at", header: l("Time", "Tidspunkt"), cell: (a) => <span className="whitespace-nowrap">{formatDateTime(a.created_at)}</span> },
          {
            key: "action",
            header: l("Action", "Handling"),
            cell: (a) => (
              <button type="button" className="text-left font-semibold text-accent hover:underline" onClick={() => setSelected(a)}>
                {code(a.action)}
              </button>
            ),
          },
          {
            key: "actor",
            header: l("By", "Af"),
            cell: (a) => (
              <>
                {a.actor ?? "—"}
                <span className="block text-[11px] text-foreground-muted">{code(a.actor_role)}</span>
              </>
            ),
          },
          { key: "merchant", header: l("Merchant", "Virksomhed"), cell: (a) => (a.merchant_id ? <MerchantLink id={a.merchant_id} name={a.company ?? a.merchant_id} /> : "—") },
          { key: "reason", header: l("Reason", "Årsag"), cell: (a) => <span className="break-words">{a.reason ?? "—"}</span> },
          { key: "result", header: l("Result", "Resultat"), cell: (a) => <CodeBadge code={a.result} /> },
        ]}
      />
      <ModalDrawer open={selected !== null} onClose={() => setSelected(null)} title={code(selected?.action)} subtitle={formatDateTime(selected?.created_at)} size="lg">
        {selected ? (
          <div className="space-y-4">
            <Facts
              items={[
                [l("By", "Af"), `${selected.actor ?? "—"} (${code(selected.actor_role)})`],
                [l("Area", "Område"), code(selected.category)],
                [l("Merchant", "Virksomhed"), selected.company ?? selected.merchant_id],
                [l("Target", "Mål"), <span key="t" className="break-all font-mono text-xs">{selected.target}</span>],
                [l("Reason", "Årsag"), selected.reason],
                [l("Request ID", "Anmodnings-ID"), <span key="r" className="break-all font-mono text-xs">{selected.request_id}</span>],
              ]}
            />
            <Values title={l("Before", "Før")} value={selected.previous_values} />
            <Values title={l("After", "Efter")} value={selected.updated_values} />
            <Values title={l("Details", "Detaljer")} value={selected.details} />
          </div>
        ) : null}
      </ModalDrawer>
    </>
  );
}

function Values({ title, value }: { title: string; value: unknown }) {
  if (!value || (typeof value === "object" && Object.keys(value).length === 0)) return null;
  return (
    <section>
      <h3 className="mb-1 text-xs font-bold">{title}</h3>
      <pre className="overflow-x-auto rounded-xl border border-border bg-background-subtle p-3 text-[11px]">{JSON.stringify(value, null, 2)}</pre>
    </section>
  );
}
