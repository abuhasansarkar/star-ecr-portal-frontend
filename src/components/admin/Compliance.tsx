"use client";

import Link from "next/link";
import { Button, CardSkeleton, StatCard } from "@/components/ui/primitives";
import { formatDate, formatDateTime } from "@/utils/format";
import { CodeBadge, useCode } from "./codes";
import { MerchantLink, merchantHref } from "./Merchants";
import { useData, useLabels, useListQuery, useStaff, type Label, type Page } from "./platform";
import { Facts, FilterSelect, LoadError, PageHeader, Panel, SearchBox, Table, useActions, type Column } from "./ui";

type Signing = { status: string; validTo: string | null; daysLeft: number | null };
/** Fields after `unclosed_since` are only sent to people who may see fiscal evidence. */
interface State {
  id: string;
  company: string | null;
  cvr: string | null;
  cvr_verified_at: string | null;
  live: boolean;
  trained: boolean;
  last_closing: string | null;
  unclosed_since: string | null;
  exported_at?: string | null;
  xml?: string;
  signatures?: string;
  reconciliation?: string;
  journal?: string;
  journal_checked_at?: string | null;
  certificate_valid_to?: string | null;
  certificates?: number | null;
  certificate_expiring?: boolean;
  cvr_mismatch?: boolean;
}

const LIMITED_ISSUES = ["missing_z_report", "cvr_pending"];
const ISSUES = ["signature_failed", "schema_failed", "journal_failed", "cvr_mismatch", "certificate_expiring", "missing_z_report", "reconciliation_open", "cvr_pending", "export_unverified"];

const check = (code: string | undefined) => (code === "none" ? "—" : <CodeBadge code={code} />);
const cvrState = (s: State) => <CodeBadge code={s.cvr_verified_at ? "verified" : s.cvr ? "pending" : "missing"} />;
const salesPhase = (s: State, l: Label) => (s.live ? l("Live", "Rigtige salg") : s.trained ? l("Training only", "Kun træning") : l("None", "Ingen"));

export function ComplianceOverview() {
  const l = useLabels();
  const code = useCode();
  const { can } = useStaff();
  const { data, error, reload } = useData<{ counts: Record<string, number>; signing: Signing }>("admin/compliance/summary");
  const alerts = useData<{ type: string; severity: string; merchant: string | null; company: string | null; date: string | null }[]>("admin/compliance/alerts");
  const counts = data?.counts;
  return (
    <>
      <PageHeader
        title={l("SKAT overview", "SKAT-overblik")}
        description={l("What StarPay has checked itself. Something that was never checked is shown as not checked, never as passed.", "Det, som StarPay selv har kontrolleret. Det, der aldrig er kontrolleret, vises som ikke kontrolleret og aldrig som bestået.")}
      />
      {error ? <LoadError message={error} onRetry={reload} /> : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard loading={!data} label={l("CVR verified", "CVR verificeret")} value={counts?.cvr_verified} hint={`${l("of", "af")} ${counts?.merchants ?? 0}`} />
        <StatCard loading={!data} label={l("Z-report missing", "Z-rapport mangler")} value={counts?.missing_z_report} tone={counts?.missing_z_report ? "warning" : "default"} />
        {can("evidence") ? (
          <>
            <StatCard loading={!data} label={l("SAF-T file passed", "SAF-T-fil bestået")} value={counts?.xml_passed} hint={`${counts?.export_unverified ?? 0} ${l("not checked", "ikke kontrolleret")}`} />
            <StatCard loading={!data} label={l("Journal passed", "Journal bestået")} value={counts?.journal_passed} hint={`${counts?.journal_failed ?? 0} ${l("failed", "fejlet")}`} tone={counts?.journal_failed ? "error" : "default"} />
          </>
        ) : (
          <StatCard loading={!data} label={l("Training only", "Kun træning")} value={counts?.training_only} />
        )}
      </div>
      <SigningStatus signing={data?.signing} />
      <h2 className="text-sm font-bold">{l("Alerts", "Advarsler")}</h2>
      <Table
        caption={l("Compliance alerts", "Compliance-advarsler")}
        rows={alerts.data}
        rowKey={(a) => `${a.type}:${a.merchant}`}
        error={alerts.error}
        onRetry={alerts.reload}
        empty={l("No compliance alerts.", "Ingen compliance-advarsler.")}
        columns={[
          { key: "severity", header: l("Severity", "Alvor"), cell: (a) => <CodeBadge code={a.severity} /> },
          { key: "type", header: l("Alert", "Advarsel"), cell: (a) => code(a.type) },
          { key: "merchant", header: l("Merchant", "Virksomhed"), cell: (a) => (a.merchant ? <EvidenceLink id={a.merchant} text={a.company ?? a.merchant} /> : "StarPay") },
          { key: "date", header: l("Date", "Dato"), cell: (a) => formatDate(a.date) },
        ]}
      />
      <h2 className="text-sm font-bold">{l("All merchants", "Alle virksomheder")}</h2>
      <StateTable view="overview" />
    </>
  );
}

const EvidenceLink = ({ id, text }: { id: string; text: string }) => (
  <Link className="font-semibold text-accent hover:underline" href={`${merchantHref(id)}?tab=compliance`}>
    {text}
  </Link>
);

function SigningStatus({ signing }: { signing?: Signing }) {
  const l = useLabels();
  if (!signing) return null;
  return (
    <p className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-4 text-xs">
      {l("StarPay's SAF-T signing certificate", "StarPays SAF-T-signeringscertifikat")} <CodeBadge code={signing.status} />
      {signing.validTo ? (
        <span className="text-foreground-muted">
          {l("valid until", "gyldigt til")} {formatDate(signing.validTo)} ({signing.daysLeft} {l("days", "dage")})
        </span>
      ) : null}
    </p>
  );
}

type View = "overview" | "saft" | "certificates" | "journal";

/** The same merchants, with the columns and filters that belong to one subject. */
function StateTable({ view }: { view: View }) {
  const l = useLabels();
  const { can } = useStaff();
  const { data, error, reload } = useData<Page<State>>(`admin/compliance/merchants${useListQuery()}`);
  const issues: Record<View, string[]> = {
    overview: can("evidence") ? ISSUES : LIMITED_ISSUES,
    saft: ["schema_failed", "signature_failed", "reconciliation_open", "export_unverified"],
    certificates: ["certificate_expiring"],
    journal: ["journal_failed", "missing_z_report"],
  };
  const xml: Column<State> = { key: "xml", header: l("SAF-T schema", "SAF-T-skema"), cell: (s) => check(s.xml) };
  const closing: Column<State> = { key: "closing", header: l("Last Z-report", "Seneste Z-rapport"), cell: (s) => formatDateTime(s.last_closing) };
  const journal: Column<State> = { key: "journal", header: l("Journal", "Journal"), cell: (s) => check(s.journal) };
  const columns: Record<View, Column<State>[]> = {
    overview: [{ key: "cvr", header: "CVR", cell: cvrState }, { key: "phase", header: l("Sales", "Salg"), cell: (s) => salesPhase(s, l) }, closing, ...(can("evidence") ? [xml, journal] : [])],
    saft: [
      { key: "exported", header: l("Last export", "Seneste eksport"), cell: (s) => formatDateTime(s.exported_at) },
      xml,
      { key: "signatures", header: l("Signatures", "Signaturer"), cell: (s) => check(s.signatures) },
      { key: "reconciliation", header: l("Totals", "Totaler"), cell: (s) => check(s.reconciliation) },
    ],
    certificates: [
      { key: "registers", header: l("Registers with a certificate", "Kasser med certifikat"), align: "right", cell: (s) => s.certificates ?? 0 },
      { key: "until", header: l("First expiry", "Første udløb"), cell: (s) => formatDate(s.certificate_valid_to) },
      {
        key: "state",
        header: l("Status", "Status"),
        cell: (s) => (s.certificate_valid_to ? <CodeBadge code={new Date(s.certificate_valid_to) < new Date() ? "expired" : s.certificate_expiring ? "expiring" : "configured"} /> : "—"),
      },
    ],
    journal: [
      journal,
      { key: "checked", header: l("Last checked", "Sidst kontrolleret"), cell: (s) => formatDateTime(s.journal_checked_at) },
      closing,
      { key: "unclosed", header: l("Not closed since", "Ikke afsluttet siden"), cell: (s) => formatDateTime(s.unclosed_since) },
    ],
  };
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox placeholder={l("Search company or CVR", "Søg på virksomhed eller CVR")} />
        <FilterSelect name="issue" label={l("Any state", "Alle tilstande")} options={issues[view]} />
      </div>
      <Table
        caption={l("Compliance per merchant", "Compliance pr. virksomhed")}
        rows={data?.items}
        rowKey={(s) => s.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("No merchants match these filters.", "Ingen virksomheder passer til filtrene.")}
        columns={[
          {
            key: "merchant",
            header: l("Merchant", "Virksomhed"),
            cell: (s) => (
              <>
                <MerchantLink id={s.id} name={s.company} />
                <span className="block font-mono text-[11px] text-foreground-muted">{s.cvr ?? "—"}</span>
              </>
            ),
          },
          ...columns[view],
          { key: "open", header: l("Evidence", "Dokumentation"), cell: (s) => <EvidenceLink id={s.id} text={l("Open", "Åbn")} /> },
        ]}
      />
    </>
  );
}

export function SaftValidation() {
  const l = useLabels();
  return (
    <>
      <PageHeader title={l("SAF-T validation", "SAF-T-kontrol")} description={l("Result of each merchant's latest SAF-T export.", "Resultat af hver virksomheds seneste SAF-T-eksport.")} />
      <StateTable view="saft" />
    </>
  );
}

export function Certificates() {
  const l = useLabels();
  const { data } = useData<{ signing: Signing }>("admin/compliance/summary");
  return (
    <>
      <PageHeader title={l("Certificate status", "Certifikater")} description={l("Signing certificates on the registers and on StarPay's server.", "Signeringscertifikater på kasserne og på StarPays server.")} />
      <SigningStatus signing={data?.signing} />
      <StateTable view="certificates" />
    </>
  );
}

export function JournalHealth() {
  const l = useLabels();
  return (
    <>
      <PageHeader title={l("Journal health", "Journalens tilstand")} description={l("The sales journal and the Z-reports are linked chains. A check recomputes every link.", "Salgsjournalen og Z-rapporterne er sammenkædede. En kontrol genberegner hvert led.")} />
      <StateTable view="journal" />
    </>
  );
}

interface Evidence {
  state: State;
  exports: { id: string; period_start: string; period_end: string; generated_at: string; file_hash: string; xml: string; signatures: string; reconciliation: string }[];
  certificates: { id: string; register: string | null; serial: string | null; valid_from: string | null; valid_to: string | null }[];
  checks: { id: number; kind: string; status: string; details: { checked?: number; brokenAt?: unknown } | null; checked_at: string }[];
  closings: { id: string; z_number: number; register: string | null; period_end: string; transaction_count: number }[];
}

/** One merchant's records: results and metadata, never the fiscal documents themselves. */
export function ComplianceEvidence({ merchant }: { merchant: string }) {
  const l = useLabels();
  const code = useCode();
  const { can } = useStaff();
  const path = `admin/compliance/merchants/${encodeURIComponent(merchant)}`;
  const { data, error, reload } = useData<Evidence>(path);
  const { ask, view } = useActions(reload);
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <CardSkeleton count={2} className="h-32" />;
  const s = data.state;
  const facts: [string, React.ReactNode][] = [
    ["CVR", cvrState(s)],
    [l("Sales", "Salg"), salesPhase(s, l)],
    [l("Last Z-report", "Seneste Z-rapport"), formatDateTime(s.last_closing)],
    [l("Not closed since", "Ikke afsluttet siden"), formatDateTime(s.unclosed_since)],
  ];
  if (can("evidence")) {
    facts.push(
      [l("Journal", "Journal"), check(s.journal)],
      [l("SAF-T schema", "SAF-T-skema"), check(s.xml)],
      [l("CVR on receipts", "CVR på kvitteringer"), s.cvr_mismatch ? <CodeBadge code="cvr_mismatch" /> : l("No difference found", "Ingen forskel fundet")]
    );
  }
  return (
    <>
      {view}
      <Panel>
        <Facts items={facts} />
        {can("evidence") ? (
          <div className="border-t border-border p-5">
            <Button
              size="sm"
              onClick={() =>
                ask({
                  title: l("Check the journal now?", "Kontrollér journalen nu?"),
                  description: l("Every link in the sales journal and the Z-reports is recomputed. Nothing is changed; the result is stored as evidence.", "Hvert led i salgsjournalen og Z-rapporterne genberegnes. Intet ændres; resultatet gemmes som dokumentation."),
                  confirm: l("Check now", "Kontrollér nu"),
                  path: `${path}/verify`,
                  done: l("The check is done. See the result below.", "Kontrollen er udført. Se resultatet nedenfor."),
                })
              }
            >
              {l("Check journal now", "Kontrollér journal nu")}
            </Button>
          </div>
        ) : null}
      </Panel>
      {can("evidence") ? (
        <>
          <h2 className="text-sm font-bold">{l("Checks", "Kontroller")}</h2>
          <Table
            caption={l("Checks", "Kontroller")}
            rows={data.checks}
            rowKey={(c) => c.id}
            empty={l("No check has been made.", "Der er ikke foretaget en kontrol.")}
            columns={[
              { key: "at", header: l("Time", "Tidspunkt"), cell: (c) => formatDateTime(c.checked_at) },
              { key: "kind", header: l("Checked", "Kontrolleret"), cell: (c) => code(c.kind) },
              { key: "status", header: l("Result", "Resultat"), cell: (c) => <CodeBadge code={c.status} /> },
              { key: "count", header: l("Records", "Poster"), align: "right", cell: (c) => c.details?.checked ?? "—" },
              { key: "broken", header: l("Broken at", "Brudt ved"), cell: (c) => <span className="break-all font-mono text-[11px]">{c.details?.brokenAt ? JSON.stringify(c.details.brokenAt) : "—"}</span> },
            ]}
          />
          <h2 className="text-sm font-bold">{l("SAF-T exports", "SAF-T-eksporter")}</h2>
          <Table
            caption={l("SAF-T exports", "SAF-T-eksporter")}
            rows={data.exports}
            rowKey={(e) => e.id}
            empty={l("No SAF-T export yet.", "Ingen SAF-T-eksport endnu.")}
            columns={[
              { key: "at", header: l("Created", "Oprettet"), cell: (e) => formatDateTime(e.generated_at) },
              { key: "period", header: l("Period", "Periode"), cell: (e) => `${formatDate(e.period_start)} – ${formatDate(e.period_end)}` },
              { key: "xml", header: l("Schema", "Skema"), cell: (e) => <CodeBadge code={e.xml} /> },
              { key: "signatures", header: l("Signatures", "Signaturer"), cell: (e) => <CodeBadge code={e.signatures} /> },
              { key: "totals", header: l("Totals", "Totaler"), cell: (e) => <CodeBadge code={e.reconciliation} /> },
              { key: "hash", header: l("File hash", "Filens hash"), cell: (e) => <span className="font-mono text-[11px]">{e.file_hash}…</span> },
            ]}
          />
          <h2 className="text-sm font-bold">{l("Register certificates", "Kassernes certifikater")}</h2>
          <Table
            caption={l("Register certificates", "Kassernes certifikater")}
            rows={data.certificates}
            rowKey={(c) => c.id}
            empty={l("No register certificate is recorded.", "Intet kassecertifikat er registreret.")}
            columns={[
              { key: "register", header: l("Register", "Kasse"), cell: (c) => c.register ?? "—" },
              { key: "serial", header: l("Serial number", "Serienummer"), cell: (c) => <span className="break-all font-mono text-[11px]">{c.serial}</span> },
              { key: "from", header: l("Valid from", "Gyldigt fra"), cell: (c) => formatDate(c.valid_from) },
              { key: "to", header: l("Valid until", "Gyldigt til"), cell: (c) => formatDate(c.valid_to) },
            ]}
          />
          <h2 className="text-sm font-bold">{l("Z-reports", "Z-rapporter")}</h2>
          <Table
            caption={l("Z-reports", "Z-rapporter")}
            rows={data.closings}
            rowKey={(z) => z.id}
            empty={l("No Z-report yet.", "Ingen Z-rapport endnu.")}
            columns={[
              { key: "number", header: l("Number", "Nummer"), cell: (z) => z.z_number },
              { key: "register", header: l("Register", "Kasse"), cell: (z) => z.register ?? "—" },
              { key: "end", header: l("Closed", "Afsluttet"), cell: (z) => formatDateTime(z.period_end) },
              { key: "count", header: l("Transactions", "Transaktioner"), align: "right", cell: (z) => z.transaction_count },
            ]}
          />
        </>
      ) : null}
    </>
  );
}
