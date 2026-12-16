"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Field, Input } from "@/components/ui/primitives";
import { downloadFileFromApi } from "@/lib/api";
import { formatDate, formatDateTime, getErrorMessage } from "@/utils/format";
import { CodeBadge } from "./codes";
import { useData, useFilters, useLabels, useStaff, type Page } from "./platform";
import { FilterDate, FilterSelect, PageHeader, SearchBox, Table, useActions, type Column } from "./ui";

export interface Merchant {
  id: string;
  company: string | null;
  cvr: string | null;
  owner?: string | null;
  email?: string | null;
  phone?: string | null;
  country: string | null;
  international: boolean;
  branches: number;
  devices: number;
  plan?: string | null;
  subscription?: string | null;
  trial_ends_at?: string | null;
  billing_interval?: string | null;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean | null;
  verification: string;
  cvr_verified_at: string | null;
  account_status: string;
  status_reason: string | null;
  status_since: string | null;
  reviewed: boolean;
  lifecycle: string;
  created_at: string;
  last_activity: string | null;
}

const LIFECYCLES = ["registered", "pending_verification", "onboarding", "training", "ready_for_review", "active", "suspended", "closed"];

export const merchantHref = (id: string) => `/admin/merchants/${encodeURIComponent(id)}`;
export const MerchantLink = ({ id, name }: { id: string; name: string | null | undefined }) => {
  const l = useLabels();
  return (
    <Link href={merchantHref(id)} className="font-semibold text-accent hover:underline">
      {name || l("No company yet", "Ingen virksomhed endnu")}
    </Link>
  );
};

/** Every merchant, with server-side search, filters, sorting and pages. */
export default function Merchants() {
  const l = useLabels();
  const { can } = useStaff();
  const { values, set, query } = useFilters();
  const { data, error, reload } = useData<Page<Merchant>>(`admin/merchants${query}`);
  const { ask, view, setToast } = useActions(reload);
  const [exporting, setExporting] = useState(false);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadFileFromApi(`/api/v1/admin/merchants/export${query}`, "starpay-merchants.csv");
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, l("The export failed.", "Eksporten mislykkedes.")) });
    } finally {
      setExporting(false);
    }
  };
  const invite = () =>
    ask({
      title: l("Invite a merchant", "Invitér en virksomhed"),
      description: l("They get an email with a link to the normal sign-up.", "De får en e-mail med et link til den almindelige oprettelse."),
      confirm: l("Send invitation", "Send invitation"),
      path: "admin/merchants/invite",
      body: (form) => ({ email: form.get("email"), company: form.get("company") }),
      fields: (
        <>
          <Field label={l("Email", "E-mail")} required>
            <Input name="email" type="email" required maxLength={254} />
          </Field>
          <Field label={l("Company (optional)", "Virksomhed (valgfrit)")}>
            <Input name="company" maxLength={120} />
          </Field>
        </>
      ),
      done: l("The invitation was sent.", "Invitationen er sendt."),
    });

  const columns: Column<Merchant>[] = [
    {
      key: "company",
      header: l("Business", "Virksomhed"),
      sort: "company",
      cell: (m) => (
        <>
          <MerchantLink id={m.id} name={m.company} />
          <span className="block font-mono text-[11px] text-foreground-muted">{m.cvr ? `CVR ${m.cvr}` : m.id}</span>
        </>
      ),
    },
    { key: "lifecycle", header: l("Status", "Status"), cell: (m) => <CodeBadge code={m.lifecycle} /> },
    ...(can("contacts")
      ? [
          {
            key: "owner",
            header: l("Owner", "Ejer"),
            cell: (m: Merchant) => (
              <>
                {m.owner ?? "—"}
                <span className="block max-w-52 truncate text-[11px] text-foreground-muted" title={m.email ?? undefined}>{m.email}</span>
                <span className="block whitespace-nowrap text-[11px] text-foreground-muted">{m.phone}</span>
              </>
            ),
          },
        ]
      : []),
    { key: "country", header: l("Country", "Land"), cell: (m) => m.country ?? "—" },
    { key: "branches", header: l("Branches", "Butikker"), sort: "branches", align: "right", cell: (m) => m.branches },
    { key: "devices", header: l("Registers", "Kasser"), sort: "devices", align: "right", cell: (m) => m.devices },
    ...(can("subscriptions")
      ? [
          {
            key: "subscription",
            header: l("Subscription", "Abonnement"),
            cell: (m: Merchant) => (
              <>
                <span className="block capitalize">{m.plan ?? "—"}</span>
                <CodeBadge code={m.subscription ?? "none"} />
              </>
            ),
          },
        ]
      : []),
    { key: "verification", header: "CVR", cell: (m) => <CodeBadge code={m.verification} /> },
    { key: "created", header: l("Registered", "Oprettet"), sort: "created_at", cell: (m) => <span className="whitespace-nowrap">{formatDate(m.created_at)}</span> },
    { key: "activity", header: l("Last activity", "Seneste aktivitet"), sort: "last_activity", cell: (m) => <span className="whitespace-nowrap">{formatDateTime(m.last_activity)}</span> },
  ];

  const filtered = Object.keys(values).some((key) => !["page", "limit", "sort", "dir"].includes(key));
  return (
    <>
      {view}
      <PageHeader title={l("Merchants", "Virksomheder")} description={l("Search by company, CVR or merchant ID.", "Søg på virksomhed, CVR eller virksomheds-ID.")}>
        {can("export") ? (
          <Button variant="secondary" busy={exporting} onClick={() => void exportCsv()}>
            {l("Export CSV", "Eksportér CSV")}
          </Button>
        ) : null}
        {can("invite") ? <Button onClick={invite}>{l("Invite merchant", "Invitér virksomhed")}</Button> : null}
      </PageHeader>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox placeholder={l("Search merchants", "Søg efter virksomheder")} />
        <FilterSelect name="lifecycle" label={l("Any status", "Alle statusser")} options={LIFECYCLES} />
        {can("subscriptions") ? <FilterSelect name="subscription" label={l("Any subscription", "Alle abonnementer")} options={["trialing", "active", "past_due", "canceled", "expired", "none"]} /> : null}
        <FilterSelect name="verification" label={l("Any verification", "Al verificering")} options={["verified", "pending", "missing"]} />
        <FilterSelect name="country" label={l("Any country", "Alle lande")} options={["DK", "SE", "NO", "DE", "FI", "NL", "GB"].map((c) => [c, c] as [string, string])} />
        <FilterDate name="from" label={l("From", "Fra")} />
        <FilterDate name="to" label={l("To", "Til")} />
        {filtered ? (
          <Button variant="ghost" size="sm" onClick={() => set(Object.fromEntries(Object.keys(values).map((key) => [key, null])))}>
            {l("Clear filters", "Ryd filtre")}
          </Button>
        ) : null}
      </div>
      <Table caption={l("Merchants", "Virksomheder")} columns={columns} rows={data?.items} rowKey={(m) => m.id} page={data} error={error} onRetry={reload} empty={l("No merchants match these filters.", "Ingen virksomheder passer til filtrene.")} />
    </>
  );
}
