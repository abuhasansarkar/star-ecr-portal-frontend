"use client";

import { Badge, Button, CardSkeleton, Field, Input } from "@/components/ui/primitives";
import { formatDateTime } from "@/utils/format";
import { CodeBadge, useCode } from "./codes";
import { useData, useLabels, useListQuery, type Page } from "./platform";
import { FilterSelect, LoadError, PageHeader, Panel, Table, useActions } from "./ui";

interface Component {
  key: string;
  status: string;
  detail: string | null;
  at: string | null;
  value: string | number | null;
}

export function SystemHealth() {
  const l = useLabels();
  const code = useCode();
  const { data, error, reload } = useData<{ checkedAt: string; components: Component[] }>("admin/system/health", 60_000);
  return (
    <>
      <PageHeader
        title={l("System health", "Systemstatus")}
        description={l("Healthy means a check really succeeded. Anything that cannot be checked is shown as unknown.", "I orden betyder, at en kontrol faktisk lykkedes. Det, der ikke kan kontrolleres, vises som ukendt.")}
      >
        {data ? (
          <span className="text-xs text-foreground-muted">
            {l("Checked", "Kontrolleret")} {formatDateTime(data.checkedAt)}
          </span>
        ) : null}
        <Button size="sm" variant="secondary" onClick={reload}>
          {l("Check again", "Kontrollér igen")}
        </Button>
      </PageHeader>
      {error ? <LoadError message={error} onRetry={reload} /> : null}
      {!data && !error ? <CardSkeleton count={6} className="h-24" /> : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {data?.components.map((component) => (
          <Panel key={component.key} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-sm font-bold">{code(component.key)}</h2>
              <CodeBadge code={component.status} />
            </div>
            <p className="mt-2 text-xs text-foreground-muted">
              {component.detail ? code(component.detail) : null}
              {component.at ? ` ${formatDateTime(component.at)}` : null}
              {component.value !== null && component.value !== undefined ? ` ${component.value}` : null}
            </p>
          </Panel>
        ))}
      </div>
    </>
  );
}

type Run = { id: number; job: string; status: string; completed_at: string; duration_ms: number | null; checked: number | null; failures: number | null; detail: string | null };

export function Jobs() {
  const l = useLabels();
  const code = useCode();
  const { data, error, reload } = useData<Page<Run>>(`admin/system/jobs${useListQuery()}`, 60_000);
  return (
    <>
      <PageHeader title={l("Background jobs", "Baggrundsjob")} description={l("Renewals, emails, announcements and clean-up that run by themselves. Kept for 90 days.", "Fornyelser, e-mails, meddelelser og oprydning, der kører af sig selv. Gemmes i 90 dage.")} />
      <FilterSelect name="status" label={l("Any result", "Alle resultater")} options={["completed", "partial", "failed"]} />
      <Table
        caption={l("Background jobs", "Baggrundsjob")}
        rows={data?.items}
        rowKey={(run) => run.id}
        page={data}
        error={error}
        onRetry={reload}
        empty={l("No job has run yet.", "Intet job har kørt endnu.")}
        columns={[
          { key: "at", header: l("Finished", "Afsluttet"), cell: (run) => <span className="whitespace-nowrap">{formatDateTime(run.completed_at)}</span> },
          { key: "job", header: l("Job", "Job"), cell: (run) => <span className="font-semibold">{code(run.job)}</span> },
          { key: "status", header: l("Result", "Resultat"), cell: (run) => <CodeBadge code={run.status} /> },
          { key: "checked", header: l("Handled", "Behandlet"), align: "right", cell: (run) => run.checked ?? "—" },
          { key: "failures", header: l("Errors", "Fejl"), align: "right", cell: (run) => run.failures ?? "—" },
          { key: "time", header: l("Duration", "Varighed"), align: "right", cell: (run) => (run.duration_ms === null ? "—" : `${run.duration_ms.toLocaleString("da-DK")} ms`) },
          { key: "detail", header: l("Detail", "Detalje"), cell: (run) => <span className="break-words">{run.detail ?? "—"}</span> },
        ]}
      />
    </>
  );
}

export function Integrations() {
  const l = useLabels();
  const code = useCode();
  const { data, error, reload } = useData<{ key: string; configured: boolean; provider: string | null }[]>("admin/system/integrations");
  return (
    <>
      <PageHeader
        title={l("Integrations", "Integrationer")}
        description={l("Keys and passwords are set on the server and are never shown here. System health shows whether a configured service also works.", "Nøgler og adgangskoder angives på serveren og vises aldrig her. Systemstatus viser, om en konfigureret tjeneste også virker.")}
      />
      <Table
        caption={l("Integrations", "Integrationer")}
        rows={data}
        rowKey={(item) => item.key}
        error={error}
        onRetry={reload}
        columns={[
          { key: "name", header: l("Integration", "Integration"), cell: (item) => <span className="font-semibold">{code(item.key)}</span> },
          { key: "provider", header: l("Provider", "Udbyder"), cell: (item) => item.provider ?? "—" },
          { key: "configured", header: l("Status", "Status"), cell: (item) => <Badge tone={item.configured ? "success" : "neutral"}>{item.configured ? l("Configured", "Konfigureret") : l("Not configured", "Ikke konfigureret")}</Badge> },
        ]}
      />
    </>
  );
}

interface Setting {
  key: string;
  value: number;
  default: number;
  min: number;
  max: number;
  updatedAt: string | null;
  updatedBy: string | null;
}
const SETTING_TEXT: Record<string, [en: string, da: string, unitEn: string, unitDa: string]> = {
  support_access_minutes: ["Length of approved support access", "Varighed af godkendt supportadgang", "minutes", "minutter"],
  support_request_hours: ["How long an access request waits for the owner", "Hvor længe en adgangsanmodning venter på ejeren", "hours", "timer"],
  device_offline_minutes: ["A register is offline without a heartbeat for", "En kasse er offline uden livstegn i", "minutes", "minutter"],
  certificate_warning_days: ["Warn before a certificate expires", "Advar, før et certifikat udløber", "days", "dage"],
  z_report_overdue_hours: ["A Z-report is missing after", "En Z-rapport mangler efter", "hours", "timer"],
  trial_expiring_days: ["A trial counts as ending soon", "En prøveperiode regnes for at slutte snart", "days before", "dage før"],
};

export function Settings() {
  const l = useLabels();
  const code = useCode();
  const { data, error, reload } = useData<Setting[]>("admin/settings");
  const { ask, view } = useActions(reload);
  const label = (setting: Setting) => {
    const text = SETTING_TEXT[setting.key];
    return text ? l(text[0], text[1]) : code(setting.key);
  };
  const unit = (setting: Setting) => {
    const text = SETTING_TEXT[setting.key];
    return text ? l(text[2], text[3]) : "";
  };
  return (
    <>
      {view}
      <PageHeader title={l("Platform settings", "Platformindstillinger")} description={l("They apply to the whole platform at once. Passwords and provider keys are set on the server.", "De gælder for hele platformen med det samme. Adgangskoder og udbydernøgler angives på serveren.")} />
      <Table
        caption={l("Platform settings", "Platformindstillinger")}
        rows={data}
        rowKey={(setting) => setting.key}
        error={error}
        onRetry={reload}
        columns={[
          { key: "name", header: l("Setting", "Indstilling"), cell: (setting) => <span className="font-semibold">{label(setting)}</span> },
          { key: "value", header: l("Value", "Værdi"), cell: (setting) => `${setting.value} ${unit(setting)}` },
          { key: "default", header: l("Standard", "Standard"), cell: (setting) => setting.default },
          { key: "changed", header: l("Last changed", "Sidst ændret"), cell: (setting) => (setting.updatedAt ? `${formatDateTime(setting.updatedAt)} · ${setting.updatedBy ?? "—"}` : "—") },
          {
            key: "edit",
            header: l("Actions", "Handlinger"),
            cell: (setting) => (
              <Button
                size="sm"
                variant="secondary"
                aria-label={l(`Change: ${label(setting)}`, `Ret: ${label(setting)}`)}
                onClick={() =>
                  ask({
                    title: label(setting),
                    confirm: l("Save", "Gem"),
                    reason: true,
                    method: "PATCH",
                    path: "admin/settings",
                    body: (form) => ({ settings: { [setting.key]: Number(form.get("value")) } }),
                    fields: (
                      <Field label={`${l("Value", "Værdi")} (${unit(setting)}, ${setting.min}–${setting.max})`} required>
                        <Input name="value" type="number" required min={setting.min} max={setting.max} step={1} defaultValue={setting.value} />
                      </Field>
                    ),
                    done: l("The setting was saved.", "Indstillingen er gemt."),
                  })
                }
              >
                {l("Change", "Ret")}
              </Button>
            ),
          },
        ]}
      />
    </>
  );
}
