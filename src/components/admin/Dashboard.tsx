"use client";

import Link from "next/link";
import { Button, StatCard } from "@/components/ui/primitives";
import { danishDay } from "@/utils/danishDate";
import { buildQueryString, formatDate, formatDateTime } from "@/utils/format";
import ColumnChart, { type Point } from "./ColumnChart";
import { CodeBadge, useCode } from "./codes";
import { ore, useData, useFilters, useLabels, useStaff, wholeKroner } from "./platform";
import { FilterDate, LoadError, PageHeader, Panel } from "./ui";

interface DashboardData {
  period: { from: string; to: string };
  generatedAt: string;
  merchants: { total: number; active: number; trial: number; pending_cvr: number; suspended: number; international: number; ready_for_review: number; new: number };
  growth: Point[];
  registrations: { id: string; company: string | null; country: string | null; lifecycle: string; created_at: string }[];
  devices?: { total: number; online: number; offline: number; never: number; sync_failed: number; sync_pending: number };
  tickets?: { open: number; mine: number; unassigned: number; urgent: number; awaiting_reply: number };
  invoices?: { overdue: number };
  revenue?: { mrrOre: number; arrOre: number; payingMerchants: number; outstandingOre: number; collectedNetOre: number; series: Point[] };
  paymentExceptions?: number;
  compliance?: Record<string, number>;
  activity?: { id: number; action: string; result: string; actor: string | null; company: string | null; created_at: string }[];
  alerts: { type: string; severity: string; count: number }[];
}

/** Where an alert is dealt with. */
const ALERT_LINKS: Record<string, string> = {
  ready_for_review: "/admin/merchants?lifecycle=ready_for_review",
  sync_failed: "/admin/devices?sync=failed",
  devices_offline: "/admin/devices?connection=offline",
  urgent_tickets: "/admin/support?priority=urgent",
  unassigned_tickets: "/admin/support?view=unassigned",
  overdue_invoices: "/admin/finance/overdue",
  payments_without_receipt: "/admin/finance/exceptions?kind=unreceipted",
  signing_unavailable: "/admin/compliance/certificates",
  signing_expiring: "/admin/compliance/certificates",
  jobs_failed: "/admin/jobs",
};
const REFRESH_MS = 60_000;

const daysAgo = (days: number) => danishDay(new Date(Date.now() - days * 86_400_000));

/** Today / 7 / 30 days or two dates, kept in the address bar. */
export function PeriodPicker({ period }: { period?: { from: string; to: string } }) {
  const l = useLabels();
  const { set } = useFilters();
  const today = daysAgo(0);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {[
        [0, l("Today", "I dag")],
        [6, l("7 days", "7 dage")],
        [29, l("30 days", "30 dage")],
      ].map(([days, text]) => {
        const from = daysAgo(Number(days));
        const active = period?.from === from && period.to === today;
        return (
          <Button key={days} size="sm" variant={active ? "primary" : "secondary"} aria-pressed={active} onClick={() => set({ from, to: today })}>
            {text}
          </Button>
        );
      })}
      <FilterDate name="from" label={l("From", "Fra")} />
      <FilterDate name="to" label={l("To", "Til")} />
    </div>
  );
}

const Stat = ({ href, ...card }: { href: string } & React.ComponentProps<typeof StatCard>) => (
  <Link href={href} className="grid rounded-2xl hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
    <StatCard {...card} />
  </Link>
);

export default function Dashboard() {
  const l = useLabels();
  const code = useCode();
  const { can } = useStaff();
  const { values } = useFilters();
  const { data, error, reload } = useData<DashboardData>(`admin/dashboard${buildQueryString({ from: values.from, to: values.to })}`, REFRESH_MS);
  const loading = !data;
  const m = data?.merchants;
  const complianceIssues = data?.compliance ? Object.values(data.compliance).reduce((sum, n) => sum + n, 0) : 0;
  return (
    <>
      <PageHeader title={l("Dashboard", "Dashboard")} description={data ? `${l("Updated", "Opdateret")} ${formatDateTime(data.generatedAt)}` : undefined}>
        <PeriodPicker period={data?.period} />
        <Button size="sm" variant="ghost" onClick={reload}>
          {l("Refresh", "Opdater")}
        </Button>
      </PageHeader>
      {error ? <LoadError message={error} onRetry={reload} /> : null}

      {data && data.alerts.length > 0 ? (
        <section aria-label={l("Alerts", "Advarsler")} className="grid gap-2 md:grid-cols-2">
          {data.alerts.map((alert) => (
            <Link
              key={alert.type}
              href={ALERT_LINKS[alert.type] ?? `/admin/compliance?issue=${alert.type}`}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs hover:bg-card-hover"
            >
              <span className="flex min-w-0 items-center gap-2 font-semibold text-foreground">
                <CodeBadge code={alert.severity} /> {code(alert.type)}
              </span>
              <span className="font-mono font-bold tabular-nums">{alert.count}</span>
            </Link>
          ))}
        </section>
      ) : null}

      {!error ? (
        <section aria-label={l("Key figures", "Nøgletal")} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat href="/admin/merchants" label={l("Merchants", "Virksomheder")} value={m?.total} hint={l(`${m?.new ?? 0} new in the period`, `${m?.new ?? 0} nye i perioden`)} loading={loading} />
          <Stat href="/admin/merchants?lifecycle=active" label={l("Active", "Aktive")} value={m?.active} loading={loading} />
          {can("subscriptions") ? <Stat href="/admin/merchants?subscription=trialing" label={l("On trial", "I prøveperiode")} value={m?.trial} loading={loading} /> : null}
          <Stat href="/admin/merchants?verification=pending" label={l("Pending CVR", "Afventer CVR")} value={m?.pending_cvr} loading={loading} tone={m?.pending_cvr ? "warning" : "default"} />
          <Stat href="/admin/merchants?status=suspended" label={l("Suspended", "Suspenderede")} value={m?.suspended} loading={loading} />
          {can("devices") ? (
            <>
              <Stat href="/admin/devices?connection=online" label={l("Registers online", "Kasser online")} value={data?.devices ? `${data.devices.online} / ${data.devices.total}` : ""} hint={l(`${data?.devices?.offline ?? 0} offline`, `${data?.devices?.offline ?? 0} offline`)} loading={loading} />
              <Stat href="/admin/devices?sync=failed" label={l("Failed syncs", "Fejlede synkroniseringer")} value={data?.devices?.sync_failed} loading={loading} tone={data?.devices?.sync_failed ? "error" : "default"} />
            </>
          ) : null}
          {can("tickets") ? <Stat href="/admin/support" label={l("Open tickets", "Åbne sager")} value={data?.tickets?.open} hint={l(`${data?.tickets?.awaiting_reply ?? 0} waiting for our reply`, `${data?.tickets?.awaiting_reply ?? 0} venter på vores svar`)} loading={loading} /> : null}
          {can("revenue") ? (
            <>
              <Stat href="/admin/finance" label={l("Monthly recurring revenue", "Månedlig omsætning (MRR)")} value={ore(data?.revenue?.mrrOre)} hint={l("excl. VAT", "ekskl. moms")} loading={loading} />
              <Stat href="/admin/invoices" label={l("Outstanding", "Udestående")} value={ore(data?.revenue?.outstandingOre)} hint={l("incl. VAT", "inkl. moms")} loading={loading} />
            </>
          ) : null}
          {can("invoices") ? <Stat href="/admin/finance/overdue" label={l("Overdue invoices", "Forfaldne fakturaer")} value={data?.invoices?.overdue} loading={loading} tone={data?.invoices?.overdue ? "error" : "default"} /> : null}
          {can("exceptions") ? <Stat href="/admin/finance/exceptions" label={l("Payment exceptions", "Betalingsafvigelser")} value={data?.paymentExceptions} loading={loading} tone={data?.paymentExceptions ? "warning" : "default"} /> : null}
          {can("evidence") ? <Stat href="/admin/compliance" label={l("Compliance warnings", "Compliance-advarsler")} value={complianceIssues} loading={loading} tone={complianceIssues ? "warning" : "default"} /> : null}
        </section>
      ) : null}

      {data ? (
        <section aria-label={l("Development", "Udvikling")} className="grid gap-4 lg:grid-cols-2">
          <ColumnChart title={l("New merchants", "Nye virksomheder")} total={String(data.merchants.new)} points={data.growth} format={(value) => String(Math.round(value))} />
          {data.revenue ? <ColumnChart title={l("Paid subscription revenue excl. VAT", "Betalt abonnementsomsætning ekskl. moms")} total={ore(data.revenue.collectedNetOre)} points={data.revenue.series} format={ore} axis={wholeKroner} /> : null}
        </section>
      ) : null}

      {data ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel>
            <h2 className="p-5 pb-3 text-sm font-bold">{l("Latest registrations", "Seneste oprettelser")}</h2>
            <ul className="divide-y divide-border border-t border-border text-xs">
              {data.registrations.map((merchant) => (
                <li key={merchant.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <Link href={`/admin/merchants/${encodeURIComponent(merchant.id)}`} className="min-w-0 truncate font-semibold text-accent hover:underline">
                    {merchant.company ?? l("No company yet", "Ingen virksomhed endnu")}
                  </Link>
                  <span className="flex shrink-0 items-center gap-3 text-foreground-muted">
                    <CodeBadge code={merchant.lifecycle} /> {formatDate(merchant.created_at)}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
          {data.activity ? (
            <Panel>
              <h2 className="p-5 pb-3 text-sm font-bold">{l("Latest activity", "Seneste aktivitet")}</h2>
              <ul className="divide-y divide-border border-t border-border text-xs">
                {data.activity.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <span className="min-w-0">
                      <span className="font-semibold text-foreground">{code(entry.action)}</span>
                      {entry.result === "success" ? null : <> <CodeBadge code={entry.result} /></>}
                      <span className="block truncate text-foreground-muted">{[entry.actor, entry.company].filter(Boolean).join(" · ")}</span>
                    </span>
                    <time className="shrink-0 text-foreground-muted">{formatDateTime(entry.created_at)}</time>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
