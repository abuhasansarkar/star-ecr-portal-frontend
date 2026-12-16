"use client";

import Link from "next/link";
import { Badge, Button, CardSkeleton, StatCard } from "@/components/ui/primitives";
import { formatDate, formatDateTime } from "@/utils/format";
import { CodeBadge, useCode } from "./codes";
import { ComplianceEvidence } from "./Compliance";
import { DeviceTable } from "./Devices";
import { ExceptionTable, InvoiceTable, SubscriptionCard } from "./Finance";
import { useT } from "@/i18n";
import { useData, useLabels, useStaff } from "./platform";
import type { Merchant } from "./Merchants";
import { TicketTable } from "./Support";
import { Facts, LoadError, PageHeader, Panel, Table, Tabs, useActions, type ActionSpec } from "./ui";

type TabProps = { merchant: Merchant; reload: () => void };
const url = (merchant: Merchant, part: string) => `admin/merchants/${encodeURIComponent(merchant.id)}/${part}`;

const TABS: { key: string; permission: string; en: string; da: string; view: React.ComponentType<TabProps> }[] = [
  { key: "overview", permission: "directory", en: "Overview", da: "Overblik", view: Overview },
  { key: "business", permission: "directory", en: "Business information", da: "Virksomhedsoplysninger", view: Business },
  { key: "team", permission: "team", en: "Owner & team", da: "Ejer og team", view: Team },
  { key: "branches", permission: "directory", en: "Branches", da: "Butikker", view: Branches },
  { key: "devices", permission: "devices", en: "ECR devices", da: "Kasser", view: ({ merchant }) => <DeviceTable merchant={merchant.id} /> },
  { key: "subscription", permission: "subscriptions", en: "Subscription", da: "Abonnement", view: ({ merchant, reload }) => <SubscriptionCard merchant={merchant.id} onChanged={reload} /> },
  { key: "invoices", permission: "invoices", en: "Invoices", da: "Fakturaer", view: ({ merchant }) => <InvoiceTable merchant={merchant.id} /> },
  { key: "payments", permission: "exceptions", en: "Payment status", da: "Betalingsstatus", view: ({ merchant }) => <ExceptionTable merchant={merchant.id} /> },
  { key: "compliance", permission: "compliance", en: "Compliance", da: "Compliance", view: ({ merchant }) => <ComplianceEvidence merchant={merchant.id} /> },
  { key: "tickets", permission: "tickets", en: "Support tickets", da: "Supportsager", view: ({ merchant }) => <TicketTable merchant={merchant.id} /> },
  { key: "notifications", permission: "tickets_all", en: "Notifications", da: "Meddelelser", view: Notifications },
  { key: "activity", permission: "directory", en: "Activity history", da: "Aktivitetshistorik", view: Activity },
];

/** Everything about one merchant on its own page. The chosen tab is part of the address. */
export default function MerchantDetail({ id }: { id: string }) {
  const l = useLabels();
  const { can } = useStaff();
  const { data: merchant, error, reload } = useData<Merchant>(`admin/merchants/${encodeURIComponent(id)}`);
  const { ask, view } = useActions(reload);
  const tabs = TABS.filter((tab) => can(tab.permission));

  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!merchant) return <CardSkeleton count={3} className="h-28" />;
  return (
    <>
      {view}
      <Link href="/admin/merchants" className="text-xs font-semibold text-foreground-muted hover:text-foreground">
        ← {l("All merchants", "Alle virksomheder")}
      </Link>
      <PageHeader
        title={merchant.company ?? l("No company yet", "Ingen virksomhed endnu")}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {merchant.cvr ? `CVR ${merchant.cvr}` : l("No CVR", "Intet CVR")} <CodeBadge code={merchant.lifecycle} />
            {merchant.international ? <Badge tone="info">{l("International", "International")}</Badge> : null}
          </span>
        }
      >
        <AccountActions merchant={merchant} ask={ask} />
      </PageHeader>
      {merchant.account_status !== "active" ? (
        <p role="status" className="rounded-2xl border border-warning/40 bg-warning-subtle p-4 text-xs text-warning-foreground">
          <strong>
            {merchant.account_status === "suspended" ? l("This account is suspended", "Kontoen er suspenderet") : l("This account is closed", "Kontoen er lukket")} ({formatDateTime(merchant.status_since)}).
          </strong>{" "}
          {merchant.status_reason}{" "}
          {l("New sales and pairing are blocked. Refunds, daily closing, pending payments and history stay available.", "Nye salg og parring er blokeret. Returneringer, dagsafslutning, afventende betalinger og historik er stadig tilgængelige.")}
        </p>
      ) : null}

      <Tabs label={l("Merchant sections", "Afsnit om virksomheden")} items={tabs.map((tab) => [tab.key, l(tab.en, tab.da)])}>
        {(key) => {
          const View = TABS.find((tab) => tab.key === key)!.view;
          return <View merchant={merchant} reload={reload} />;
        }}
      </Tabs>
    </>
  );
}

/** Buttons for the changes this role may make in the account's current state. */
function AccountActions({ merchant, ask }: { merchant: Merchant; ask: (spec: ActionSpec) => void }) {
  const l = useLabels();
  const { can } = useStaff();
  const name = merchant.company ?? merchant.id;
  const spec = (action: string, title: string, description: string, confirm: string, done: string, danger = false) => () =>
    ask({ title, description, confirm, done, danger, reason: action !== "resend-verification", path: url(merchant, action) });
  const suspended = merchant.account_status === "suspended";
  return (
    <>
      {can("verify") && merchant.account_status !== "closed" && merchant.verification !== "verified" && merchant.verification !== "missing" ? (
        <Button variant="secondary" size="sm" onClick={spec("resend-verification", l("Send the verification again?", "Send verificeringen igen?"), l("The merchant gets a new code for the first step that is missing: their email, then the CVR ownership.", "Virksomheden får en ny kode til det første trin, der mangler: e-mailen og derefter CVR-ejerskabet."), l("Send", "Send"), l("The code was sent.", "Koden er sendt."))}>
          {l("Resend verification", "Send verificering igen")}
        </Button>
      ) : null}
      {can("activate") && !merchant.reviewed ? (
        <Button size="sm" onClick={spec("activate", l(`Activate ${name}?`, `Aktivér ${name}?`), l("The email and CVR must be verified, and a register must be paired to a branch.", "E-mail og CVR skal være verificeret, og en kasse skal være parret med en butik."), l("Activate", "Aktivér"), l("The merchant is active.", "Virksomheden er aktiv."))}>
          {l("Activate", "Aktivér")}
        </Button>
      ) : null}
      {can("activate") ? (
        <Button variant="secondary" size="sm" onClick={spec("recovery", l("Send a password reset to the owner?", "Send nulstilling af adgangskode til ejeren?"), l("The code goes to the owner's registered email. You never see it.", "Koden sendes til ejerens registrerede e-mail. Du ser den aldrig."), l("Send reset code", "Send nulstillingskode"), l("The reset code was sent.", "Nulstillingskoden er sendt."))}>
          {l("Account recovery", "Genopret adgang")}
        </Button>
      ) : null}
      {can("suspend") && merchant.account_status === "active" ? (
        <Button variant="danger" size="sm" onClick={spec("suspend", l(`Suspend ${name}?`, `Suspendér ${name}?`), l("New sales, new card payments and register pairing stop at once. Refunds, daily closing, pending payments and history stay available. The merchant sees your reason.", "Nye salg, nye kortbetalinger og parring af kasser stopper straks. Returneringer, dagsafslutning, afventende betalinger og historik er stadig tilgængelige. Virksomheden ser din årsag."), l("Suspend merchant", "Suspendér virksomhed"), l("The merchant is suspended.", "Virksomheden er suspenderet."), true)}>
          {l("Suspend", "Suspendér")}
        </Button>
      ) : null}
      {can("suspend") && suspended ? (
        <>
          <Button size="sm" onClick={spec("reactivate", l(`Reactivate ${name}?`, `Genaktivér ${name}?`), l("The merchant can sell and pair registers again.", "Virksomheden kan sælge og parre kasser igen."), l("Reactivate", "Genaktivér"), l("The merchant is active again.", "Virksomheden er aktiv igen."))}>
            {l("Reactivate", "Genaktivér")}
          </Button>
          <Button variant="danger" size="sm" onClick={spec("close", l(`Close ${name} for good?`, `Luk ${name} permanent?`), l("This cannot be undone here. Receipts, reports and invoices are kept.", "Det kan ikke fortrydes her. Kvitteringer, rapporter og fakturaer bevares."), l("Close account", "Luk konto"), l("The account is closed.", "Kontoen er lukket."), true)}>
            {l("Close account", "Luk konto")}
          </Button>
        </>
      ) : null}
    </>
  );
}

function Overview({ merchant }: TabProps) {
  const l = useLabels();
  const code = useCode();
  const { can } = useStaff();
  const { data } = useData<{ checks: { key: string; done: boolean; required: boolean }[] }>(can("activate") ? url(merchant, "readiness") : null);
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label={l("Branches", "Butikker")} value={merchant.branches} />
        <StatCard label={l("Paired registers", "Parrede kasser")} value={merchant.devices} />
        {merchant.subscription !== undefined ? <StatCard label={l("Subscription", "Abonnement")} value={<CodeBadge code={merchant.subscription ?? "none"} />} hint={merchant.plan} /> : null}
        <StatCard label="CVR" value={<CodeBadge code={merchant.verification} />} hint={merchant.cvr_verified_at ? formatDate(merchant.cvr_verified_at) : undefined} />
      </div>
      <Panel>
        <Facts
          items={[
            ...(can("contacts") ? ([[l("Owner", "Ejer"), merchant.owner], [l("Email", "E-mail"), merchant.email], [l("Phone", "Telefon"), merchant.phone]] as [string, React.ReactNode][]) : []),
            [l("Country", "Land"), merchant.country],
            [l("Registered", "Oprettet"), formatDateTime(merchant.created_at)],
            [l("Last activity", "Seneste aktivitet"), formatDateTime(merchant.last_activity)],
            [l("Merchant ID", "Virksomheds-ID"), <span key="id" className="font-mono text-xs">{merchant.id}</span>],
          ]}
        />
      </Panel>
      {data ? (
        <Panel>
          <h2 className="p-5 pb-1 text-sm font-bold">{l("Ready to go live", "Klar til drift")}</h2>
          <ul className="grid gap-2 p-5 pt-3 text-xs sm:grid-cols-2">
            {data.checks.map((check) => (
              <li key={check.key} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
                <span>
                  {code(check.key)} {check.required ? <span className="text-foreground-subtle">({l("required", "påkrævet")})</span> : null}
                </span>
                <Badge tone={check.done ? "success" : check.required ? "error" : "warning"}>{check.done ? l("Done", "Udført") : l("Missing", "Mangler")}</Badge>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
    </>
  );
}

function Business({ merchant }: TabProps) {
  const l = useLabels();
  const { data, error, reload } = useData<Record<string, string | boolean | null>>(url(merchant, "business"));
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <CardSkeleton count={1} className="h-40" />;
  const text = (key: string) => (data[key] as string | null) ?? null;
  return (
    <Panel>
      <Facts
        items={[
          [l("Company", "Virksomhed"), text("company")],
          ["CVR", text("cvr")],
          [l("Address", "Adresse"), [text("street"), text("number")].filter(Boolean).join(" ")],
          [l("City", "By"), [text("postcode"), text("city")].filter(Boolean).join(" ")],
          [l("Country", "Land"), text("country")],
          [l("CVR verified", "CVR verificeret"), formatDateTime(text("cvr_verified_at"))],
          [l("Verification method", "Verificeringsmetode"), text("cvr_method")],
          [l("Terms accepted", "Vilkår accepteret"), `${formatDateTime(text("terms_accepted_at"))}${text("terms_version") ? ` (${text("terms_version")})` : ""}`],
        ]}
      />
      <p className="border-t border-border p-5 text-xs text-foreground-muted">
        {l("A change of owner or owner email needs the written approval process in the platform guide. It cannot be done from this page.", "Skift af ejer eller ejerens e-mail kræver den skriftlige godkendelsesproces i platformvejledningen. Det kan ikke gøres fra denne side.")}
      </p>
    </Panel>
  );
}

type Member = { id: string; name: string; role: string; two_factor: boolean; last_login: string | null; suspended_at: string | null; access_expires_at: string | null };
function Team({ merchant }: TabProps) {
  const l = useLabels();
  const code = useCode();
  const { data, error, reload } = useData<Member[]>(url(merchant, "team"));
  return (
    <>
      <Panel>
        <Facts items={[[l("Owner", "Ejer"), merchant.owner], [l("Email", "E-mail"), merchant.email], [l("Phone", "Telefon"), merchant.phone]]} />
      </Panel>
      <Table
        caption={l("Team members", "Teammedlemmer")}
        rows={data}
        rowKey={(m) => m.id}
        error={error}
        onRetry={reload}
        empty={l("No team members besides the owner.", "Ingen teammedlemmer ud over ejeren.")}
        columns={[
          { key: "name", header: l("Name", "Navn"), cell: (m) => m.name },
          { key: "role", header: l("Role", "Rolle"), cell: (m) => code(m.role) },
          { key: "2fa", header: l("Two-factor", "Totrinslogin"), cell: (m) => (m.two_factor ? l("On", "Til") : l("Off", "Fra")) },
          { key: "login", header: l("Last sign-in", "Seneste login"), cell: (m) => formatDateTime(m.last_login) },
          { key: "status", header: l("Status", "Status"), cell: (m) => <CodeBadge code={m.suspended_at ? "suspended" : m.access_expires_at && new Date(m.access_expires_at) <= new Date() ? "expired" : "active"} /> },
        ]}
      />
    </>
  );
}

type Branch = { id: string; name: string; address_street: string | null; address_postal: string | null; address_city: string | null; active: boolean; devices: number };
function Branches({ merchant }: TabProps) {
  const l = useLabels();
  const { data, error, reload } = useData<Branch[]>(url(merchant, "branches"));
  return (
    <Table
      caption={l("Branches", "Butikker")}
      rows={data}
      rowKey={(b) => b.id}
      error={error}
      onRetry={reload}
      empty={l("No branches yet.", "Ingen butikker endnu.")}
      columns={[
        { key: "name", header: l("Branch", "Butik"), cell: (b) => <span className="font-semibold">{b.name}</span> },
        { key: "address", header: l("Address", "Adresse"), cell: (b) => [b.address_street, b.address_postal, b.address_city].filter(Boolean).join(", ") || "—" },
        { key: "devices", header: l("Paired registers", "Parrede kasser"), align: "right", cell: (b) => b.devices },
        { key: "status", header: l("Status", "Status"), cell: (b) => <CodeBadge code={b.active ? "active" : "closed"} /> },
      ]}
    />
  );
}

type Notice = { id: string; title: string; severity: string; read_at: string | null; emailed_at: string | null; created_at: string };
function Notifications({ merchant }: TabProps) {
  const l = useLabels();
  const { t } = useT();
  const { data, error, reload } = useData<Notice[]>(url(merchant, "notifications"));
  return (
    <Table
      caption={l("Messages from StarPay", "Beskeder fra StarPay")}
      rows={data}
      rowKey={(n) => n.id}
      error={error}
      onRetry={reload}
      empty={l("StarPay has not sent this merchant any messages.", "StarPay har ikke sendt beskeder til virksomheden.")}
      columns={[
        { key: "title", header: l("Message", "Besked"), cell: (n) => t(n.title) },
        { key: "created", header: l("Created", "Oprettet"), cell: (n) => formatDateTime(n.created_at) },
        { key: "read", header: l("Read", "Læst"), cell: (n) => formatDateTime(n.read_at) },
      ]}
    />
  );
}

type History = {
  statuses: { id: number; previous_status: string | null; status: string; reason: string; actor_role: string; created_at: string }[];
  activity: { id: number; action: string; actor: string | null; actor_role: string; reason: string | null; result: string; created_at: string }[];
};
function Activity({ merchant }: TabProps) {
  const l = useLabels();
  const code = useCode();
  const { can } = useStaff();
  const { data, error, reload } = useData<History>(url(merchant, "history"));
  return (
    <>
      <h2 className="text-sm font-bold">{l("Account status", "Kontostatus")}</h2>
      <Table
        caption={l("Account status history", "Historik for kontostatus")}
        rows={data?.statuses}
        rowKey={(s) => s.id}
        error={error}
        onRetry={reload}
        empty={l("The account status has not been changed.", "Kontostatus er ikke ændret.")}
        columns={[
          { key: "at", header: l("Time", "Tidspunkt"), cell: (s) => formatDateTime(s.created_at) },
          { key: "status", header: l("Status", "Status"), cell: (s) => <CodeBadge code={s.status} /> },
          { key: "reason", header: l("Reason", "Årsag"), cell: (s) => s.reason },
          { key: "by", header: l("By", "Af"), cell: (s) => code(s.actor_role) },
        ]}
      />
      {can("activate") ? (
        <>
          <h2 className="text-sm font-bold">{l("Platform activity", "Platformaktivitet")}</h2>
          <Table
            caption={l("Platform activity", "Platformaktivitet")}
            rows={data?.activity}
            rowKey={(a) => a.id}
            columns={[
              { key: "at", header: l("Time", "Tidspunkt"), cell: (a) => formatDateTime(a.created_at) },
              { key: "action", header: l("Action", "Handling"), cell: (a) => code(a.action) },
              { key: "by", header: l("By", "Af"), cell: (a) => `${a.actor ?? "—"} (${code(a.actor_role)})` },
              { key: "reason", header: l("Reason", "Årsag"), cell: (a) => a.reason ?? "—" },
              { key: "result", header: l("Result", "Resultat"), cell: (a) => <CodeBadge code={a.result} /> },
            ]}
          />
        </>
      ) : null}
    </>
  );
}
