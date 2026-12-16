"use client";

import Link from "next/link";
import TicketView, { clock, PRIORITIES, TICKET_CATEGORIES, ticketNumber, useCountdown, type Grant, type Ticket } from "@/components/support/TicketView";
import { Button, CardSkeleton, EmptyState } from "@/components/ui/primitives";
import { formatDateTime } from "@/utils/format";
import { CodeBadge, useCode } from "./codes";
import { MerchantLink } from "./Merchants";
import { ore, useData, useFilters, useLabels, useListQuery, type Label, type Page } from "./platform";
import { Facts, FilterSelect, LoadError, PageHeader, Panel, SearchBox, Table, Tabs, useActions, type Column } from "./ui";

/* ---------------------------------------------------------------- Tickets */

export function SupportTickets() {
  const l = useLabels();
  const { values } = useFilters();
  return (
    <>
      <PageHeader title={values.view === "mine" ? l("My tickets", "Mine sager") : l("Support tickets", "Supportsager")} description={l("Urgent tickets come first, finished ones last.", "Hastende sager står først, afsluttede sidst.")} />
      <TicketTable />
    </>
  );
}

/** Tickets of every merchant, or of one. */
export function TicketTable({ merchant }: { merchant?: string }) {
  const l = useLabels();
  const code = useCode();
  const { data, error, reload } = useData<Page<Ticket>>(`admin/support/tickets${useListQuery({ merchant })}`, 30_000);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox placeholder={l("Search number, subject or merchant", "Søg på nummer, emne eller virksomhed")} />
        <FilterSelect
          name="view"
          label={l("All tickets", "Alle sager")}
          options={[
            ["open", l("Open tickets", "Åbne sager")],
            ["mine", l("My tickets", "Mine sager")],
            ["unassigned", l("Without an agent", "Uden medarbejder")],
            ["done", l("Finished", "Afsluttede")],
          ]}
        />
        <FilterSelect name="status" label={l("Any status", "Alle statusser")} options={["open", "assigned", "in_progress", "waiting_for_merchant", "waiting_for_provider", "escalated", "resolved", "closed"]} />
        <FilterSelect name="priority" label={l("Any priority", "Alle prioriteter")} options={PRIORITIES} />
        <FilterSelect name="category" label={l("Any category", "Alle kategorier")} options={TICKET_CATEGORIES} />
      </div>
      <Table
        caption={l("Support tickets", "Supportsager")}
        rows={data?.items}
        rowKey={(t) => t.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("No tickets match these filters.", "Ingen sager passer til filtrene.")}
        columns={[
          {
            key: "subject",
            header: l("Ticket", "Sag"),
            cell: (t) => (
              <>
                <Link href={`/admin/support/tickets/${t.id}`} className="break-words font-semibold text-accent hover:underline">
                  {t.subject}
                </Link>
                <span className="block text-[11px] text-foreground-muted">
                  {ticketNumber(t.ticket_number)} · {code(t.category)}
                </span>
              </>
            ),
          },
          ...(merchant ? [] : [{ key: "merchant", header: l("Merchant", "Virksomhed"), cell: (t: Ticket) => <MerchantLink id={t.merchant_id} name={t.company} /> }]),
          { key: "priority", header: l("Priority", "Prioritet"), cell: (t) => <CodeBadge code={t.priority} /> },
          { key: "status", header: l("Status", "Status"), cell: (t) => <CodeBadge code={t.status} /> },
          { key: "agent", header: l("Agent", "Medarbejder"), cell: (t) => t.agent ?? "—" },
          {
            key: "updated",
            header: l("Updated", "Opdateret"),
            cell: (t) => (
              <span className="whitespace-nowrap">
                {formatDateTime(t.updated_at)}
                {t.last_reply_by === "merchant" && !["resolved", "closed"].includes(t.status) ? <span className="block text-[11px] font-semibold text-warning-foreground">{l("Waits for an answer", "Venter på svar")}</span> : null}
              </span>
            ),
          },
        ]}
      />
    </>
  );
}

export function StaffTicket({ id }: { id: string }) {
  const l = useLabels();
  return (
    <>
      <Link href="/admin/support" className="text-xs font-semibold text-foreground-muted hover:text-foreground">
        ← {l("All tickets", "Alle sager")}
      </Link>
      <TicketView id={id} staff />
    </>
  );
}

/* ---------------------------------------------------------- Access history */

export function AccessList() {
  const l = useLabels();
  const { data, error, reload } = useData<Grant[]>(`admin/support/access-sessions${useListQuery()}`, 15_000);
  return (
    <>
      <PageHeader title={l("Support access", "Supportadgang")} description={l("Requests and sessions. The merchant's owner approves each one; it is read-only and ends by itself.", "Anmodninger og sessioner. Virksomhedens ejer godkender hver enkelt; den er skrivebeskyttet og ophører automatisk.")} />
      <FilterSelect
        name="status"
        label={l("Any status", "Alle statusser")}
        options={[["pending", l("Waiting for the owner", "Venter på ejeren")], ["approved", l("Running now", "Kører nu")], "ended", "expired", "rejected", "revoked"]}
      />
      <Table
        caption={l("Support access", "Supportadgang")}
        rows={data}
        rowKey={(g) => g.id}
        error={error}
        onRetry={reload}
        empty={l("No support access matches this filter.", "Ingen supportadgang passer til filteret.")}
        columns={[
          { key: "merchant", header: l("Merchant", "Virksomhed"), cell: (g) => <MerchantLink id={g.merchant_id} name={g.company} /> },
          {
            key: "ticket",
            header: l("Ticket", "Sag"),
            cell: (g) => (
              <Link href={`/admin/support/tickets/${g.ticket_id}`} className="text-accent hover:underline">
                {ticketNumber(g.ticket_number)} {g.subject}
              </Link>
            ),
          },
          { key: "agent", header: l("Agent", "Medarbejder"), cell: (g) => g.agent },
          { key: "reason", header: l("Reason", "Årsag"), cell: (g) => <span className="break-words">{g.reason}</span> },
          { key: "status", header: l("Status", "Status"), cell: (g) => <CodeBadge code={g.status} /> },
          { key: "requested", header: l("Requested", "Anmodet"), cell: (g) => formatDateTime(g.requested_at) },
          { key: "approved", header: l("Approved", "Godkendt"), cell: (g) => formatDateTime(g.approved_at) },
          { key: "ended", header: l("Ended", "Afsluttet"), cell: (g) => formatDateTime(g.ended_at ?? (g.status === "expired" ? g.expires_at : null)) },
        ]}
      />
    </>
  );
}

/* ----------------------------------------------------------- Support view */

type Row = Record<string, string | number | boolean | null>;
const formatNumber = (value: number) => value.toLocaleString("da-DK", { maximumFractionDigits: 3 });
type ViewPart = { key: string; en: string; da: string; columns?: (l: Label) => Column<Row>[] };

const text = (key: string, header: string): Column<Row> => ({ key, header, cell: (row) => row[key] ?? "—" });
const when = (key: string, header: string): Column<Row> => ({ key, header, cell: (row) => formatDateTime(row[key] as string | null) });
const badge = (key: string, header: string): Column<Row> => ({ key, header, cell: (row) => <CodeBadge code={row[key] as string | null} /> });
const quantity = (key: string, header: string): Column<Row> => ({ key, header, align: "right", cell: (row) => (row[key] === null ? "—" : formatNumber(Number(row[key]) / 1000)) });

const MODULES: ViewPart[] = [
  { key: "overview", en: "Overview", da: "Overblik" },
  {
    key: "products",
    en: "Products",
    da: "Varer",
    columns: (l) => [
      text("name", l("Product", "Vare")),
      text("product_code", l("Code", "Kode")),
      text("barcode", l("Barcode", "Stregkode")),
      { key: "price", header: l("Price", "Pris"), align: "right", cell: (row) => ore(Number(row.sale_price_ore)) },
      { key: "tax", header: l("VAT", "Moms"), align: "right", cell: (row) => `${formatNumber(Number(row.tax_rate_bps) / 100)} %` },
      { key: "active", header: l("Status", "Status"), cell: (row) => <CodeBadge code={row.is_active ? "active" : "closed"} /> },
    ],
  },
  {
    key: "inventory",
    en: "Stock",
    da: "Lager",
    columns: (l) => [text("name", l("Product", "Vare")), text("product_code", l("Code", "Kode")), quantity("stock_quantity_milli", l("In stock", "På lager")), quantity("low_stock_threshold_milli", l("Low limit", "Lav grænse")), when("stock_updated_at", l("Updated", "Opdateret"))],
  },
  {
    key: "devices",
    en: "Registers",
    da: "Kasser",
    columns: (l) => [text("name", l("Register", "Kasse")), text("branch", l("Branch", "Butik")), text("terminal_id", l("Terminal ID", "Terminal-ID")), text("app_version", l("App version", "App-version")), badge("connection", l("Connection", "Forbindelse")), badge("sync", l("Sync", "Synkronisering")), when("last_heartbeat_at", l("Last heartbeat", "Seneste livstegn"))],
  },
  {
    key: "transactions",
    en: "Receipts",
    da: "Kvitteringer",
    columns: (l) => [
      text("receipt_number", l("Receipt", "Kvittering")),
      when("transaction_datetime", l("Time", "Tidspunkt")),
      text("register", l("Register", "Kasse")),
      { key: "status", header: l("Status", "Status"), cell: (row) => <Codes value={row.status} /> },
      { key: "card", header: l("Card payment", "Kortbetaling"), cell: (row) => <Codes value={row.card_status} /> },
      { key: "training", header: l("Training", "Træning"), cell: (row) => (row.is_training ? l("Yes", "Ja") : l("No", "Nej")) },
    ],
  },
  {
    key: "customers",
    en: "Customers (masked)",
    da: "Kunder (maskeret)",
    columns: (l) => [text("customer_number", l("Number", "Nummer")), text("name", l("Name", "Navn")), text("email", l("Email", "E-mail")), text("phone", l("Phone", "Telefon")), text("points_balance", l("Points", "Point")), text("visit_count", l("Visits", "Besøg"))],
  },
  { key: "settings", en: "Settings", da: "Indstillinger" },
];

/** One or more codes separated by commas. */
function Codes({ value }: { value: Row[string] }) {
  const code = useCode();
  return value ? String(value).split(", ").map((item) => code(item.toLowerCase())).join(", ") : "—";
}

/** What the owner agreed to show, read-only, until the time is up or somebody ends it. */
export function SupportSession({ id }: { id: string }) {
  const l = useLabels();
  // Asked again and again, so the page closes soon after the owner withdraws the access.
  const { data: sessions, error, reload } = useData<Grant[]>("admin/support/access-sessions?status=approved", 10_000);
  const { ask, view } = useActions(reload);
  const session = sessions?.find((item) => item.id === id);
  const left = useCountdown(session?.expires_at);
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!sessions) return <CardSkeleton count={2} className="h-28" />;
  if (!session || left <= 0) {
    return (
      <EmptyState
        title={l("Support access has ended", "Supportadgangen er afsluttet")}
        description={l("The time ran out, or the access was withdrawn. Ask the owner again from the ticket if you still need it.", "Tiden er udløbet, eller adgangen er trukket tilbage. Spørg ejeren igen fra sagen, hvis du stadig har brug for den.")}
        action={
          <Link href={session ? `/admin/support/tickets/${session.ticket_id}` : "/admin/support?view=mine"} className="text-xs font-semibold text-accent hover:underline">
            {l("Back to the tickets", "Tilbage til sagerne")}
          </Link>
        }
      />
    );
  }
  return (
    <>
      {view}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning bg-warning-subtle p-4 text-xs text-warning-foreground shadow-sm">
        <p>
          <strong className="block text-sm">
            {l("Support view of", "Supportvisning af")} {session.company}
          </strong>
          {l("Read only. Everything you open is logged.", "Kun læsning. Alt, hvad du åbner, logges.")}
        </p>
        <div className="flex items-center gap-3">
          <span role="timer" aria-label={l("Time left", "Tid tilbage")} className="font-mono text-lg font-extrabold tabular-nums">
            {clock(left)}
          </span>
          <Link href={`/admin/support/tickets/${session.ticket_id}`} className="font-semibold underline">
            {l("Ticket", "Sag")} {ticketNumber(session.ticket_number)}
          </Link>
          <Button
            size="sm"
            variant="danger"
            onClick={() => ask({ title: l("End support access now?", "Afslut supportadgang nu?"), confirm: l("End access", "Afslut adgang"), path: `admin/support/access-sessions/${id}/end`, done: l("Support access has ended.", "Supportadgangen er afsluttet.") })}
          >
            {l("End access", "Afslut adgang")}
          </Button>
        </div>
      </div>
      <Tabs label={l("Merchant data", "Virksomhedens data")} items={MODULES.map((part) => [part.key, l(part.en, part.da)])}>
        {(key) => <ModuleView session={id} part={MODULES.find((part) => part.key === key)!} />}
      </Tabs>
    </>
  );
}

function ModuleView({ session, part }: { session: string; part: ViewPart }) {
  const l = useLabels();
  const { data, error, reload } = useData<{ data: unknown }>(`admin/support/access-sessions/${session}/${part.key}`);
  if (part.columns) {
    const rows = data?.data as Row[] | undefined;
    return (
      <>
        <Table caption={l(part.en, part.da)} rows={rows} columns={part.columns(l)} rowKey={(row) => JSON.stringify(row)} error={error} onRetry={reload} />
        {rows && rows.length >= 100 ? <p className="text-[11px] text-foreground-muted">{l(`Only the first ${rows.length} are shown.`, `Kun de første ${rows.length} vises.`)}</p> : null}
      </>
    );
  }
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <CardSkeleton count={1} className="h-40" />;
  return part.key === "overview" ? <SessionOverview data={data.data as Row} /> : <SessionSettings data={data.data as Row & { payment_methods: Row[]; taxes: Row[] }} />;
}

function SessionOverview({ data }: { data: Row }) {
  const l = useLabels();
  return (
    <Panel>
      <Facts
        items={[
          [l("Company", "Virksomhed"), data.company],
          ["CVR", data.cvr],
          [l("Country", "Land"), data.country],
          [l("Status", "Status"), <CodeBadge key="l" code={data.lifecycle as string} />],
          [l("CVR check", "CVR-kontrol"), <CodeBadge key="v" code={data.verification as string} />],
          [l("Subscription", "Abonnement"), <CodeBadge key="s" code={(data.subscription as string) ?? "none"} />],
          [l("Branches", "Butikker"), data.branches],
          [l("Registers", "Kasser"), data.devices],
          [l("Last activity", "Seneste aktivitet"), formatDateTime(data.last_activity as string | null)],
        ]}
      />
    </Panel>
  );
}

function SessionSettings({ data }: { data: Row & { payment_methods: Row[]; taxes: Row[] } }) {
  const l = useLabels();
  const yesNo = (value: unknown) => (value === undefined || value === null ? l("Standard", "Standard") : value ? l("Yes", "Ja") : l("No", "Nej"));
  return (
    <>
      <Panel>
        <Facts
          items={[
            [l("Low margin warning", "Advarsel om lav avance"), data.low_margin_pct === null || data.low_margin_pct === undefined ? l("Standard", "Standard") : `${data.low_margin_pct} %`],
            [l("Team must use two-factor sign-in", "Teamet skal bruge totrinslogin"), yesNo(data.require_team_2fa)],
            [l("Staff may only sign in at their own branch", "Medarbejdere må kun logge ind i egen butik"), yesNo(data.block_other_branch_login)],
          ]}
        />
      </Panel>
      <Table
        caption={l("Payment methods", "Betalingsmetoder")}
        rows={data.payment_methods}
        rowKey={(row) => String(row.code)}
        columns={[text("name", l("Payment method", "Betalingsmetode")), text("code", l("Code", "Kode")), { key: "active", header: l("Status", "Status"), cell: (row) => <CodeBadge code={row.is_active ? "active" : "closed"} /> }]}
      />
      <Table
        caption={l("VAT rates", "Momssatser")}
        rows={data.taxes}
        rowKey={(row) => `${row.name}:${row.rate_bps}`}
        columns={[text("name", l("VAT rate", "Momssats")), { key: "rate", header: l("Rate", "Sats"), align: "right", cell: (row) => `${formatNumber(Number(row.rate_bps) / 100)} %` }, { key: "active", header: l("Status", "Status"), cell: (row) => <CodeBadge code={row.is_active ? "active" : "closed"} /> }]}
      />
    </>
  );
}
