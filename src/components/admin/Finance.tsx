"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge, Button, CardSkeleton, EmptyState, Field, Input, MoneyInput, Select, StatCard, inputClass } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { danishDay } from "@/utils/danishDate";
import { buildQueryString, formatDate, formatDateTime, getErrorMessage, parseMoneyInput } from "@/utils/format";
import { printHtml } from "@/utils/print";
import ColumnChart, { type Point } from "./ColumnChart";
import { CodeBadge, useCode } from "./codes";
import { PeriodPicker } from "./Dashboard";
import { MerchantLink, merchantHref } from "./Merchants";
import { ore, useData, useFilters, useLabels, useListQuery, useStaff, wholeKroner, type Page } from "./platform";
import { Facts, FilterSelect, LoadError, PageHeader, Panel, SearchBox, Table, Tabs, useActions, type ActionSpec } from "./ui";

/* ---------------------------------------------------------------- Revenue */

interface Summary {
  period: { from: string; to: string };
  mrrOre: number;
  arrOre: number;
  payingMerchants: number;
  arpuOre: number | null;
  byPlan: { plan: string; merchants: number; mrrOre: number }[];
  collectedNetOre: number;
  collectedGrossOre: number;
  outstandingOre: number;
  overdueOre: number;
  overdueCount: number;
  trialMerchants: number;
  churn: { atStart: number; canceled: number; pct: number | null };
  series: Point[];
}

/** StarPay's own subscription revenue. Merchants' sales to their customers are never shown here. */
export function Revenue() {
  const l = useLabels();
  const { values } = useFilters();
  const { data, error, reload } = useData<Summary>(`admin/finance/summary${buildQueryString({ from: values.from, to: values.to })}`);
  const loading = !data;
  return (
    <>
      <PageHeader title={l("Revenue overview", "Omsætning")} description={l("StarPay's subscription income. Amounts are without VAT unless noted.", "StarPays indtægter fra abonnementer. Beløb er uden moms, medmindre andet er angivet.")}>
        <PeriodPicker period={data?.period} />
      </PageHeader>
      {error ? <LoadError message={error} onRetry={reload} /> : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard loading={loading} label={l("Monthly recurring revenue", "Månedlig tilbagevendende omsætning")} value={ore(data?.mrrOre)} />
        <StatCard loading={loading} label={l("Yearly recurring revenue", "Årlig tilbagevendende omsætning")} value={ore(data?.arrOre)} />
        <StatCard loading={loading} label={l("Paying merchants", "Betalende virksomheder")} value={data?.payingMerchants} hint={`${data?.trialMerchants ?? 0} ${l("on trial", "i prøveperiode")}`} />
        <StatCard loading={loading} label={l("Revenue per merchant", "Omsætning pr. virksomhed")} value={ore(data?.arpuOre)} hint={l("Per month", "Pr. måned")} />
        <StatCard loading={loading} label={l("Collected in the period", "Modtaget i perioden")} value={ore(data?.collectedNetOre)} hint={`${ore(data?.collectedGrossOre)} ${l("incl. VAT", "inkl. moms")}`} />
        <StatCard loading={loading} label={l("Outstanding incl. VAT", "Udestående inkl. moms")} value={ore(data?.outstandingOre)} />
        <StatCard loading={loading} label={l("Overdue incl. VAT", "Forfaldent inkl. moms")} value={ore(data?.overdueOre)} hint={`${data?.overdueCount ?? 0} ${l("invoices", "fakturaer")}`} tone={data?.overdueCount ? "error" : "default"} />
        <StatCard
          loading={loading}
          label={l("Churn in the period", "Kundeafgang i perioden")}
          value={!data || data.churn.pct === null ? "—" : `${data.churn.pct.toLocaleString("da-DK")} %`}
          hint={data ? l(`${data.churn.canceled} of ${data.churn.atStart} paying merchants`, `${data.churn.canceled} af ${data.churn.atStart} betalende virksomheder`) : undefined}
        />
      </div>
      {data ? <ColumnChart title={l("Collected without VAT", "Modtaget uden moms")} total={ore(data.collectedNetOre)} points={data.series} format={ore} axis={wholeKroner} /> : null}
      <Table
        caption={l("Recurring revenue by plan", "Tilbagevendende omsætning pr. plan")}
        rows={data?.byPlan}
        rowKey={(row) => row.plan}
        empty={l("No paying merchants yet.", "Ingen betalende virksomheder endnu.")}
        columns={[
          { key: "plan", header: l("Plan", "Plan"), cell: (row) => <span className="font-semibold capitalize">{row.plan}</span> },
          { key: "merchants", header: l("Merchants", "Virksomheder"), align: "right", cell: (row) => row.merchants },
          { key: "mrr", header: l("Per month", "Pr. måned"), align: "right", cell: (row) => ore(row.mrrOre) },
        ]}
      />
    </>
  );
}

/* ----------------------------------------------------------- Subscriptions */

interface Plan {
  code: string;
  name: string;
  priceOre: number;
  yearlyPriceOre: number | null;
  extraRegisterOre: number | null;
  trialDays: number | null;
  features: string[];
  limits: Record<string, number | null>;
  archived: boolean;
  merchants: number;
}
interface Subscription {
  id: string;
  company: string | null;
  plan: string;
  status: string;
  billing_interval: string;
  trial_ends_at: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  canceled_at: string | null;
  unpaid_ore: number;
}

/** Buttons that change one subscription; every change asks for a reason. */
function SubscriptionActions({ subscription, plans, ask }: { subscription: Subscription; plans: Plan[]; ask: (spec: ActionSpec) => void }) {
  const l = useLabels();
  const code = useCode();
  const common = { path: `admin/subscriptions/${encodeURIComponent(subscription.id)}`, method: "PATCH" as const, reason: true };
  const running = ["active", "past_due"].includes(subscription.status);
  const name = subscription.company ?? subscription.id;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        variant="secondary"
        onClick={() =>
          ask({
            ...common,
            title: l(`Change plan for ${name}`, `Skift plan for ${name}`),
            description: l("A new paid period starts and an invoice is issued, as when the merchant chooses the plan.", "En ny betalt periode starter, og der udstedes en faktura, som når virksomheden selv vælger planen."),
            confirm: l("Change plan", "Skift plan"),
            body: (form) => ({ action: "plan", plan: form.get("plan"), interval: form.get("interval") }),
            fields: (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={l("Plan", "Plan")} required>
                  <Select name="plan" defaultValue={subscription.plan}>
                    {plans
                      .filter((plan) => !plan.archived)
                      .map((plan) => (
                        <option key={plan.code} value={plan.code}>
                          {plan.name} – {ore(plan.priceOre)}
                        </option>
                      ))}
                  </Select>
                </Field>
                <Field label={l("Billing", "Betaling")} required>
                  <Select name="interval" defaultValue={subscription.billing_interval}>
                    <option value="month">{code("month")}</option>
                    <option value="year">{code("year")}</option>
                  </Select>
                </Field>
              </div>
            ),
            done: l("The plan was changed.", "Planen er skiftet."),
          })
        }
      >
        {l("Change plan", "Skift plan")}
      </Button>
      {["trialing", "expired"].includes(subscription.status) ? (
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            ask({
              ...common,
              title: l(`Extend the trial for ${name}`, `Forlæng prøveperioden for ${name}`),
              confirm: l("Extend trial", "Forlæng prøveperiode"),
              body: (form) => ({ action: "extend", days: Number(form.get("days")) }),
              fields: (
                <Field label={l("Extra days (1–90)", "Ekstra dage (1–90)")} required>
                  <Input name="days" type="number" min={1} max={90} step={1} defaultValue={14} required />
                </Field>
              ),
              done: l("The trial was extended.", "Prøveperioden er forlænget."),
            })
          }
        >
          {l("Extend trial", "Forlæng prøveperiode")}
        </Button>
      ) : null}
      {running && !subscription.cancel_at_period_end ? (
        <Button
          size="sm"
          variant="danger"
          onClick={() =>
            ask({
              ...common,
              title: l(`Cancel the subscription for ${name}?`, `Opsig abonnementet for ${name}?`),
              description: l("It runs until the end of the paid period. Open invoices stay open.", "Det løber til udgangen af den betalte periode. Åbne fakturaer forbliver åbne."),
              confirm: l("Cancel subscription", "Opsig abonnement"),
              danger: true,
              body: () => ({ action: "cancel" }),
              done: l("The subscription ends with the current period.", "Abonnementet slutter med den aktuelle periode."),
            })
          }
        >
          {l("Cancel subscription", "Opsig abonnement")}
        </Button>
      ) : null}
      {running && subscription.cancel_at_period_end ? (
        <Button
          size="sm"
          onClick={() =>
            ask({
              ...common,
              title: l(`Resume the subscription for ${name}?`, `Genoptag abonnementet for ${name}?`),
              confirm: l("Resume", "Genoptag"),
              body: () => ({ action: "resume" }),
              done: l("The subscription continues.", "Abonnementet fortsætter."),
            })
          }
        >
          {l("Resume", "Genoptag")}
        </Button>
      ) : null}
    </div>
  );
}

export function Subscriptions() {
  const l = useLabels();
  const code = useCode();
  const { can } = useStaff();
  const plans = useData<Plan[]>("admin/plans");
  const { data, error, reload } = useData<Page<Subscription>>(`admin/subscriptions${useListQuery()}`);
  const { ask, view } = useActions(reload);
  return (
    <>
      {view}
      <PageHeader title={l("Subscriptions", "Abonnementer")} />
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox placeholder={l("Search merchants", "Søg efter virksomheder")} />
        <FilterSelect name="status" label={l("Any status", "Alle statusser")} options={["trialing", "active", "past_due", "canceled", "expired"]} />
        <FilterSelect name="plan" label={l("Any plan", "Alle planer")} options={(plans.data ?? []).map((plan) => [plan.code, plan.name])} />
      </div>
      <Table
        caption={l("Subscriptions", "Abonnementer")}
        rows={data?.items}
        rowKey={(s) => s.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("No subscriptions match these filters.", "Ingen abonnementer passer til filtrene.")}
        columns={[
          { key: "merchant", header: l("Merchant", "Virksomhed"), cell: (s) => <MerchantLink id={s.id} name={s.company} /> },
          {
            key: "plan",
            header: l("Plan", "Plan"),
            cell: (s) => (
              <span className="capitalize">
                {s.plan} · {code(s.billing_interval)}
              </span>
            ),
          },
          { key: "status", header: l("Status", "Status"), cell: (s) => <CodeBadge code={s.status} /> },
          {
            key: "end",
            header: l("Trial or period ends", "Prøve eller periode slutter"),
            cell: (s) => (
              <>
                {formatDate(s.status === "trialing" ? s.trial_ends_at : s.current_period_end)}
                {s.cancel_at_period_end ? <span className="block text-[11px] text-warning-foreground">{l("Does not renew", "Fornyes ikke")}</span> : null}
              </>
            ),
          },
          { key: "unpaid", header: l("Unpaid incl. VAT", "Ubetalt inkl. moms"), align: "right", cell: (s) => ore(s.unpaid_ore) },
          ...(can("billing") ? [{ key: "actions", header: l("Actions", "Handlinger"), cell: (s: Subscription) => <SubscriptionActions subscription={s} plans={plans.data ?? []} ask={ask} /> }] : []),
        ]}
      />
    </>
  );
}

/** One merchant's subscription, on the merchant page. */
export function SubscriptionCard({ merchant, onChanged }: { merchant: string; onChanged: () => void }) {
  const l = useLabels();
  const code = useCode();
  const { can } = useStaff();
  const plans = useData<Plan[]>("admin/plans");
  const { data, error, reload } = useData<{ subscription: Subscription | null }>(`admin/subscriptions/${encodeURIComponent(merchant)}`);
  const { ask, view } = useActions(() => {
    reload();
    onChanged();
  });
  if (error) return <LoadError message={error} onRetry={reload} />;
  if (!data) return <CardSkeleton count={1} className="h-40" />;
  const s = data.subscription;
  if (!s) return <EmptyState title={l("This merchant has no subscription yet.", "Virksomheden har endnu intet abonnement.")} />;
  return (
    <>
      {view}
      <Panel>
        <Facts
          items={[
            [l("Plan", "Plan"), <span key="p" className="capitalize">{s.plan}</span>],
            [l("Status", "Status"), <CodeBadge key="s" code={s.status} />],
            [l("Billing", "Betaling"), code(s.billing_interval)],
            [l("Trial ends", "Prøveperiode slutter"), formatDate(s.trial_ends_at)],
            [l("Current period", "Aktuel periode"), s.current_period_start ? `${formatDate(s.current_period_start)} – ${formatDate(s.current_period_end)}` : null],
            [l("Unpaid incl. VAT", "Ubetalt inkl. moms"), ore(s.unpaid_ore)],
            [l("Renews", "Fornyes"), s.cancel_at_period_end ? l("No, ends with the period", "Nej, slutter med perioden") : l("Yes", "Ja")],
          ]}
        />
        {can("billing") ? (
          <div className="border-t border-border p-5">
            <SubscriptionActions subscription={s} plans={plans.data ?? []} ask={ask} />
          </div>
        ) : null}
      </Panel>
    </>
  );
}

/* ------------------------------------------------------------------ Plans */

const LIMITS: [key: string, en: string, da: string][] = [
  ["registers", "Included registers", "Inkluderede kasser"],
  ["branches", "Branches", "Butikker"],
  ["staff", "Till staff", "Kassemedarbejdere"],
  ["teamMembers", "Portal users", "Portalbrugere"],
];
/** Whole øre as a plain editable amount: 14950 becomes "149,50". */
const amountText = (value: number | null | undefined) => (value === null || value === undefined ? "" : (value / 100).toFixed(2).replace(".", ","));

export function Plans() {
  const l = useLabels();
  const { can } = useStaff();
  const { data, error, reload } = useData<Plan[]>("admin/plans");
  const { ask, view } = useActions(reload);

  const money = (form: FormData, name: string, required: boolean) => {
    const raw = String(form.get(name) ?? "").trim();
    if (!raw && !required) return null;
    const kroner = parseMoneyInput(raw);
    if (kroner === null || kroner <= 0) throw new Error(l("Enter a valid price in kroner.", "Indtast en gyldig pris i kroner."));
    return Math.round(kroner * 100);
  };
  const number = (form: FormData, name: string) => (String(form.get(name) ?? "").trim() ? Number(form.get(name)) : null);
  const edit = (plan?: Plan) =>
    ask({
      title: plan ? l(`Change ${plan.name}`, `Ret ${plan.name}`) : l("New plan", "Ny plan"),
      description: l("Prices are without VAT. Issued invoices and running periods keep the price they were sold at.", "Priser er uden moms. Udstedte fakturaer og løbende perioder beholder den pris, de er solgt til."),
      confirm: l("Save plan", "Gem plan"),
      path: plan ? `admin/plans/${plan.code}` : "admin/plans",
      method: plan ? "PATCH" : "POST",
      reason: true,
      body: (form) => ({
        ...(plan ? {} : { code: form.get("code") }),
        name: form.get("name"),
        priceOre: money(form, "price", true),
        yearlyPriceOre: money(form, "yearly", false),
        extraRegisterOre: money(form, "extra", false),
        trialDays: number(form, "trialDays"),
        limits: Object.fromEntries(LIMITS.map(([key]) => [key, number(form, key)])),
        features: String(form.get("features") ?? "")
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
      }),
      fields: (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {plan ? null : (
              <Field label={l("Code", "Kode")} required hint={l("Lowercase letters and digits; cannot be changed later.", "Små bogstaver og tal; kan ikke ændres senere.")}>
                <Input name="code" required pattern="[a-z][a-z0-9_\-]{1,19}" maxLength={20} />
              </Field>
            )}
            <Field label={l("Name", "Navn")} required>
              <Input name="name" required maxLength={80} defaultValue={plan?.name} />
            </Field>
            <Field label={l("Price per month (kr.)", "Pris pr. måned (kr.)")} required>
              <MoneyInput name="price" required defaultValue={amountText(plan?.priceOre)} />
            </Field>
            <Field label={l("Price per year (kr.)", "Pris pr. år (kr.)")} hint={l("Empty: yearly billing is not offered.", "Tom: årlig betaling tilbydes ikke.")}>
              <MoneyInput name="yearly" defaultValue={amountText(plan?.yearlyPriceOre)} />
            </Field>
            <Field label={l("Extra register per month (kr.)", "Ekstra kasse pr. måned (kr.)")} hint={l("Empty: extra registers are not sold.", "Tom: ekstra kasser sælges ikke.")}>
              <MoneyInput name="extra" defaultValue={amountText(plan?.extraRegisterOre)} />
            </Field>
            <Field label={l("Trial days", "Prøvedage")}>
              <Input name="trialDays" type="number" min={0} max={365} defaultValue={plan?.trialDays ?? ""} />
            </Field>
            {LIMITS.map(([key, en, da]) => (
              <Field key={key} label={l(en, da)} hint={l("Empty: no limit.", "Tom: ingen grænse.")}>
                <Input name={key} type="number" min={0} max={1000000} defaultValue={plan?.limits[key] ?? ""} />
              </Field>
            ))}
          </div>
          <Field label={l("Features, one per line", "Funktioner, én pr. linje")} hint={l("Shown on the price list. They do not switch functions on or off.", "Vises på prislisten. De slår ikke funktioner til eller fra.")}>
            <textarea name="features" rows={4} className={inputClass} defaultValue={plan?.features.join("\n")} />
          </Field>
        </>
      ),
      done: l("The plan was saved.", "Planen er gemt."),
    });
  const archive = (plan: Plan) =>
    ask({
      title: plan.archived ? l(`Offer ${plan.name} again?`, `Tilbyd ${plan.name} igen?`) : l(`Archive ${plan.name}?`, `Arkivér ${plan.name}?`),
      description: plan.archived ? undefined : l("Merchants on the plan keep it. Nobody new can choose it.", "Virksomheder på planen beholder den. Ingen nye kan vælge den."),
      confirm: plan.archived ? l("Offer again", "Tilbyd igen") : l("Archive", "Arkivér"),
      path: `admin/plans/${plan.code}`,
      method: "PATCH",
      reason: true,
      danger: !plan.archived,
      body: () => ({ archived: !plan.archived }),
      done: l("The plan was saved.", "Planen er gemt."),
    });

  return (
    <>
      {view}
      <PageHeader title={l("Plans", "Planer")} description={l("Prices in kroner without VAT.", "Priser i kroner uden moms.")}>
        {can("billing") ? <Button onClick={() => edit()}>{l("New plan", "Ny plan")}</Button> : null}
      </PageHeader>
      {error ? <LoadError message={error} onRetry={reload} /> : null}
      {!data && !error ? <CardSkeleton count={3} className="h-64" /> : null}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data?.map((plan) => (
          <Panel key={plan.code} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-sm font-bold">{plan.name}</h2>
              {plan.archived ? <Badge tone="neutral">{l("Archived", "Arkiveret")}</Badge> : null}
            </div>
            <p className="mt-2 text-lg font-extrabold tabular-nums">
              {ore(plan.priceOre)} <span className="text-xs font-medium text-foreground-muted">{l("per month", "pr. måned")}</span>
            </p>
            <p className="text-xs text-foreground-muted">{plan.yearlyPriceOre ? `${ore(plan.yearlyPriceOre)} ${l("per year", "pr. år")}` : l("No yearly billing", "Ingen årlig betaling")}</p>
            <dl className="mt-4 grid grid-cols-2 gap-y-1 text-xs">
              {LIMITS.map(([key, en, da]) => (
                <div key={key} className="contents">
                  <dt className="text-foreground-muted">{l(en, da)}</dt>
                  <dd className="text-right tabular-nums">{plan.limits[key] ?? l("No limit", "Ingen grænse")}</dd>
                </div>
              ))}
              <div className="contents">
                <dt className="text-foreground-muted">{l("Extra register", "Ekstra kasse")}</dt>
                <dd className="text-right tabular-nums">{ore(plan.extraRegisterOre)}</dd>
              </div>
              <div className="contents">
                <dt className="text-foreground-muted">{l("Merchants", "Virksomheder")}</dt>
                <dd className="text-right tabular-nums">{plan.merchants}</dd>
              </div>
            </dl>
            <ul className="mt-3 flex-1 list-disc space-y-1 pl-4 text-xs text-foreground-muted">
              {plan.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
            {can("billing") ? (
              <div className="mt-4 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => edit(plan)}>
                  {l("Edit", "Redigér")}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => archive(plan)}>
                  {plan.archived ? l("Offer again", "Tilbyd igen") : l("Archive", "Arkivér")}
                </Button>
              </div>
            ) : null}
          </Panel>
        ))}
      </div>
    </>
  );
}

/* --------------------------------------------------------------- Invoices */

interface Invoice {
  id: string;
  number: string;
  merchant_id: string;
  company: string | null;
  description: string;
  period_start: string;
  period_end: string;
  net_ore: number;
  vat_ore: number;
  gross_ore: number;
  status: string;
  reference: string | null;
  issued_at: string;
  due_at: string;
  paid_at: string | null;
  overdue: boolean;
}

export function Invoices() {
  const l = useLabels();
  return (
    <>
      <PageHeader
        title={l("Subscription invoices", "Abonnementsfakturaer")}
        description={l("Record a payment when the bank transfer has arrived. The subscription becomes active again at once.", "Registrér en betaling, når bankoverførslen er modtaget. Abonnementet bliver aktivt igen med det samme.")}
      />
      <InvoiceTable />
    </>
  );
}

/** Invoices of every merchant, or of one. */
export function InvoiceTable({ merchant }: { merchant?: string }) {
  const l = useLabels();
  const { can } = useStaff();
  const { data, error, reload } = useData<Page<Invoice>>(`admin/invoices${useListQuery({ merchant })}`);
  const { ask, view, setToast } = useActions(reload);
  const [opening, setOpening] = useState<string | null>(null);
  const open = async (invoice: Invoice) => {
    setOpening(invoice.id);
    try {
      await printHtml(await api.billing.adminInvoiceHtml(invoice.id), `Faktura ${invoice.number}`);
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, l("Could not open the invoice.", "Fakturaen kunne ikke åbnes.")) });
    } finally {
      setOpening(null);
    }
  };
  const markPaid = (invoice: Invoice) =>
    ask({
      title: l(`Record payment of ${invoice.number}`, `Registrér betaling af ${invoice.number}`),
      description: l(
        `Only do this when ${ore(invoice.gross_ore)} from ${invoice.company ?? "the merchant"} has arrived in the bank account. It is written to the audit log with your name.`,
        `Gør kun dette, når ${ore(invoice.gross_ore)} fra ${invoice.company ?? "virksomheden"} er modtaget på bankkontoen. Det skrives i revisionsloggen med dit navn.`
      ),
      confirm: l("Record payment", "Registrér betaling"),
      path: `billing/admin/invoices/${invoice.id}/mark-paid`,
      body: (form) => ({ paidAt: form.get("paidAt"), reference: form.get("reference") || undefined }),
      fields: (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={l("Date received", "Modtaget dato")} required>
            <Input name="paidAt" type="date" required defaultValue={danishDay()} max={danishDay()} />
          </Field>
          <Field label={l("Bank reference", "Bankreference")}>
            <Input name="reference" maxLength={100} />
          </Field>
        </div>
      ),
      done: l(`Invoice ${invoice.number} is paid.`, `Faktura ${invoice.number} er betalt.`),
    });
  return (
    <>
      {view}
      <FilterSelect name="status" label={l("Any status", "Alle statusser")} options={["open", "overdue", "paid", "void"]} />
      <Table
        caption={l("Subscription invoices", "Abonnementsfakturaer")}
        rows={data?.items}
        rowKey={(i) => i.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("No invoices match these filters.", "Ingen fakturaer passer til filtrene.")}
        columns={[
          { key: "number", header: l("Invoice", "Faktura"), cell: (i) => <span className="whitespace-nowrap font-mono font-semibold">{i.number}</span> },
          ...(merchant ? [] : [{ key: "merchant", header: l("Merchant", "Virksomhed"), cell: (i: Invoice) => <MerchantLink id={i.merchant_id} name={i.company} /> }]),
          { key: "text", header: l("Description", "Beskrivelse"), cell: (i) => i.description },
          {
            key: "period",
            header: l("Period", "Periode"),
            cell: (i) => (
              <span className="whitespace-nowrap">
                {formatDate(i.period_start)} – {formatDate(i.period_end)}
              </span>
            ),
          },
          { key: "gross", header: l("Amount incl. VAT", "Beløb inkl. moms"), align: "right", cell: (i) => ore(i.gross_ore) },
          {
            key: "due",
            header: l("Due / paid", "Forfald / betalt"),
            cell: (i) => (
              <>
                {formatDate(i.paid_at ?? i.due_at)}
                {i.reference ? <span className="block break-all text-[11px] text-foreground-muted">{i.reference}</span> : null}
              </>
            ),
          },
          { key: "status", header: l("Status", "Status"), cell: (i) => <CodeBadge code={i.overdue ? "overdue" : i.status} /> },
          {
            key: "actions",
            header: l("Actions", "Handlinger"),
            cell: (i) => (
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" busy={opening === i.id} aria-label={l(`Open invoice ${i.number}`, `Åbn faktura ${i.number}`)} onClick={() => void open(i)}>
                  {l("View", "Vis")}
                </Button>
                {can("invoice") && i.status === "open" ? (
                  <Button size="sm" onClick={() => markPaid(i)}>
                    {l("Record payment", "Registrér betaling")}
                  </Button>
                ) : null}
              </div>
            ),
          },
        ]}
      />
    </>
  );
}

type OverdueAccount = { id: string; company: string | null; email: string; invoices: number; gross_ore: number; oldest_due: string; subscription: string | null };

export function Overdue() {
  const l = useLabels();
  const { data, error, reload } = useData<Page<OverdueAccount>>(`admin/finance/overdue${useListQuery()}`);
  return (
    <>
      <PageHeader title={l("Overdue accounts", "Forfaldne konti")} description={l("Merchants with at least one invoice past its due date, oldest first.", "Virksomheder med mindst én faktura over forfaldsdatoen, ældste først.")} />
      <SearchBox placeholder={l("Search merchants", "Søg efter virksomheder")} />
      <Table
        caption={l("Overdue accounts", "Forfaldne konti")}
        rows={data?.items}
        rowKey={(a) => a.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("Nobody is overdue.", "Ingen er i restance.")}
        columns={[
          { key: "merchant", header: l("Merchant", "Virksomhed"), cell: (a) => <MerchantLink id={a.id} name={a.company} /> },
          { key: "email", header: l("Email", "E-mail"), cell: (a) => <span className="break-all">{a.email}</span> },
          { key: "invoices", header: l("Invoices", "Fakturaer"), align: "right", cell: (a) => a.invoices },
          { key: "gross", header: l("Owed incl. VAT", "Skyldigt inkl. moms"), align: "right", cell: (a) => ore(a.gross_ore) },
          { key: "due", header: l("Oldest due date", "Ældste forfaldsdato"), cell: (a) => formatDate(a.oldest_due) },
          { key: "subscription", header: l("Subscription", "Abonnement"), cell: (a) => <CodeBadge code={a.subscription} /> },
          {
            key: "open",
            header: l("Actions", "Handlinger"),
            cell: (a) => (
              <Link href={`${merchantHref(a.id)}?tab=invoices&status=overdue`} className="font-semibold text-accent hover:underline">
                {l("See invoices", "Se fakturaer")}
              </Link>
            ),
          },
        ]}
      />
    </>
  );
}

/* --------------------------------------------------------------- Payments */

type Provider = { provider: string; connection: string; settlement: string };
interface PaymentException {
  id: string;
  merchant_id: string;
  company: string | null;
  register: string | null;
  kind: string;
  issue: string;
  created_at: string;
  amount_ore?: number;
  failure_reason?: string | null;
  provider_reference?: string | null;
}
type Health = { id: string; company: string | null; payments: number; approved: number; failed: number; pending: number; unreceipted: number; refund: number };

/** Says plainly what is not connected, so no figure here reads as real money movement. */
function ProviderStatus({ status }: { status?: Provider }) {
  const l = useLabels();
  if (!status) return null;
  return (
    <p className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-4 text-xs text-foreground-muted">
      {l("Card provider", "Kortudbyder")}: <strong className="text-foreground">{status.provider}</strong> <CodeBadge code={status.connection} /> · {l("Settlement", "Afregning")}: <CodeBadge code={status.settlement} />
    </p>
  );
}

export function PaymentMonitoring() {
  const l = useLabels();
  return (
    <>
      <PageHeader title={l("Payment exceptions", "Betalingsafvigelser")} description={l("Card payments from the registers that need attention. Merchants' customers are never shown.", "Kortbetalinger fra kasserne, der kræver opmærksomhed. Virksomhedernes kunder vises aldrig.")} />
      <Tabs
        label={l("Payment monitoring", "Betalingsovervågning")}
        items={[
          ["exceptions", l("Exceptions", "Afvigelser")],
          ["health", l("Health per merchant", "Tilstand pr. virksomhed")],
        ]}
      >
        {(key) => (key === "health" ? <PaymentHealth /> : <ExceptionTable />)}
      </Tabs>
    </>
  );
}

export function ExceptionTable({ merchant }: { merchant?: string }) {
  const l = useLabels();
  const code = useCode();
  const { can } = useStaff();
  const { data, error, reload } = useData<Page<PaymentException> & Provider>(`admin/payment-exceptions${useListQuery({ merchant })}`);
  return (
    <>
      <ProviderStatus status={data} />
      <FilterSelect name="kind" label={l("Any exception", "Alle afvigelser")} options={["failed", "pending", "unreceipted", "refund"]} />
      <Table
        caption={l("Payment exceptions", "Betalingsafvigelser")}
        rows={data?.items}
        rowKey={(p) => p.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("No payment exceptions.", "Ingen betalingsafvigelser.")}
        columns={[
          { key: "at", header: l("Time", "Tidspunkt"), cell: (p) => <span className="whitespace-nowrap">{formatDateTime(p.created_at)}</span> },
          ...(merchant ? [] : [{ key: "merchant", header: l("Merchant", "Virksomhed"), cell: (p: PaymentException) => <MerchantLink id={p.merchant_id} name={p.company} /> }]),
          { key: "register", header: l("Register", "Kasse"), cell: (p) => p.register ?? "—" },
          { key: "kind", header: l("Type", "Type"), cell: (p) => (p.kind === "refund" ? l("Refund", "Returnering") : code(p.kind)) },
          { key: "issue", header: l("Issue", "Problem"), cell: (p) => <CodeBadge code={p.issue} /> },
          ...(can("payments")
            ? [
                { key: "amount", header: l("Amount", "Beløb"), align: "right" as const, cell: (p: PaymentException) => ore(p.amount_ore) },
                {
                  key: "detail",
                  header: l("Provider answer", "Udbyderens svar"),
                  cell: (p: PaymentException) => (
                    <>
                      {p.failure_reason ?? "—"}
                      {p.provider_reference ? <span className="block break-all font-mono text-[11px] text-foreground-muted">{p.provider_reference}</span> : null}
                    </>
                  ),
                },
              ]
            : []),
        ]}
      />
    </>
  );
}

function PaymentHealth() {
  const l = useLabels();
  const { data, error, reload } = useData<Page<Health> & Provider>(`admin/payments/health${useListQuery()}`);
  const count = (key: "payments" | "approved" | "failed" | "pending" | "unreceipted" | "refund", header: string) => ({ key, header, align: "right" as const, cell: (h: Health) => h[key] });
  return (
    <>
      <ProviderStatus status={data} />
      <Table
        caption={l("Payment health, last 30 days", "Betalingernes tilstand, seneste 30 dage")}
        rows={data?.items}
        rowKey={(h) => h.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("No card payments in the last 30 days.", "Ingen kortbetalinger de seneste 30 dage.")}
        columns={[
          { key: "merchant", header: l("Merchant", "Virksomhed"), cell: (h) => <MerchantLink id={h.id} name={h.company} /> },
          count("payments", l("Payments, 30 days", "Betalinger, 30 dage")),
          count("approved", l("Approved", "Godkendt")),
          count("failed", l("Failed", "Fejlet")),
          count("pending", l("Pending", "Afventer")),
          count("unreceipted", l("Without receipt", "Uden kvittering")),
          count("refund", l("Refunds open", "Åbne returneringer")),
        ]}
      />
    </>
  );
}
