"use client";

import { useState } from "react";
import { Button, CardSkeleton } from "@/components/ui/primitives";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { formatDateTime } from "@/utils/format";
import { CodeBadge, useCode } from "./codes";
import { MerchantLink } from "./Merchants";
import { useData, useLabels, useListQuery, useStaff, type Page } from "./platform";
import { Facts, FilterSelect, LoadError, PageHeader, SearchBox, Table, useActions, type Column } from "./ui";

interface Device {
  id: string;
  merchant_id: string;
  company: string;
  branch: string | null;
  name: string;
  terminal_id: string;
  serial_number: string | null;
  model: string | null;
  app_version: string | null;
  last_heartbeat_at: string | null;
  last_synced_version: string | number | null;
  pending_queue_count: number | null;
  device_token: string | null;
  paired_at: string | null;
  pending: number;
  failed: number;
  last_sync: string | null;
  last_z_report: string | null;
  connection: string;
  sync: string;
}

export default function Devices() {
  const l = useLabels();
  return (
    <>
      <PageHeader title={l("ECR devices", "Kasseapparater")} description={l("Connection, sync and app version of every register.", "Forbindelse, synkronisering og app-version for alle kasser.")} />
      <DeviceTable />
    </>
  );
}

/** Registers of every merchant, or of one. */
export function DeviceTable({ merchant }: { merchant?: string }) {
  const l = useLabels();
  const query = useListQuery({ merchant });
  const { data, error, reload } = useData<Page<Device> & { offlineAfterMinutes: number; versions: string[] }>(`admin/devices${query}`, 60_000);
  const [selected, setSelected] = useState<string | null>(null);
  const columns: Column<Device>[] = [
    {
      key: "register",
      header: l("Register", "Kasse"),
      cell: (d) => (
        <>
          <button type="button" className="text-left font-semibold text-accent hover:underline" onClick={() => setSelected(d.id)}>
            {d.name}
          </button>
          <span className="block font-mono text-[11px] text-foreground-muted">{d.terminal_id}</span>
        </>
      ),
    },
    ...(merchant ? [] : [{ key: "merchant", header: l("Merchant", "Virksomhed"), cell: (d: Device) => <MerchantLink id={d.merchant_id} name={d.company} /> }]),
    { key: "branch", header: l("Branch", "Butik"), cell: (d) => d.branch ?? "—" },
    { key: "connection", header: l("Connection", "Forbindelse"), cell: (d) => <CodeBadge code={d.connection} /> },
    { key: "sync", header: l("Sync", "Synkronisering"), cell: (d) => <CodeBadge code={d.sync} /> },
    { key: "version", header: l("App version", "App-version"), cell: (d) => d.app_version ?? "—" },
    { key: "seen", header: l("Last heartbeat", "Seneste livstegn"), cell: (d) => <span className="whitespace-nowrap">{formatDateTime(d.last_heartbeat_at)}</span> },
  ];
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox placeholder={l("Search name, terminal or serial number", "Søg på navn, terminal eller serienummer")} />
        <FilterSelect name="connection" label={l("Any connection", "Alle forbindelser")} options={["online", "offline", "never", "unpaired"]} />
        <FilterSelect name="sync" label={l("Any sync state", "Al synkronisering")} options={["synced", "pending", "failed", "unknown"]} />
        <FilterSelect name="version" label={l("Any app version", "Alle app-versioner")} options={(data?.versions ?? []).map((v) => [v, v])} />
      </div>
      <Table caption={l("Registers", "Kasser")} columns={columns} rows={data?.items} rowKey={(d) => d.id} page={data} error={error} onRetry={reload} empty={l("No registers match these filters.", "Ingen kasser passer til filtrene.")} />
      {data ? (
        <p className="text-[11px] text-foreground-muted">
          {l(`A register counts as offline after ${data.offlineAfterMinutes} minutes without a heartbeat.`, `En kasse regnes som offline efter ${data.offlineAfterMinutes} minutter uden livstegn.`)}
        </p>
      ) : null}
      <DeviceDrawer id={selected} onClose={() => setSelected(null)} onChanged={reload} />
    </>
  );
}

type Delivery = { id: string; topic: string; created_at: string; attempts: number; last_error: string | null; provider_accepted_at: string | null; acknowledged_at: string | null };
type Pairing = { id: string; register_id: string; name: string; terminal_id: string; serial_number: string | null; company: string; branch: string | null; merchant_id?: string; paired_at: string; revoked_at: string | null; last_used_at: string | null };

function DeviceDrawer({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const l = useLabels();
  const code = useCode();
  const { can } = useStaff();
  const base = `admin/devices/${id}`;
  const device = useData<Device & { payment_provider: string }>(id && base, 15_000);
  const sync = useData<{ deliveries: Delivery[] }>(id && `${base}/sync-status`, 15_000);
  const history = useData<{ pairings: Pairing[] }>(id && `${base}/history`);
  const { ask, view } = useActions(() => {
    device.reload();
    sync.reload();
    history.reload();
    onChanged();
  });
  const d = device.data;
  return (
    <>
      <ModalDrawer open={id !== null} onClose={onClose} title={d?.name ?? l("Register", "Kasse")} subtitle={d?.company} size="xl">
        {device.error ? <LoadError message={device.error} onRetry={device.reload} /> : null}
        {!d && !device.error ? <CardSkeleton count={2} className="h-32" /> : null}
        {d ? (
          <div className="space-y-5">
            <Facts
              items={[
                [l("Connection", "Forbindelse"), <CodeBadge key="c" code={d.connection} />],
                [l("Sync", "Synkronisering"), <CodeBadge key="s" code={d.sync} />],
                [l("Card payments", "Kortbetaling"), <CodeBadge key="p" code={d.payment_provider} />],
                [l("Branch", "Butik"), d.branch],
                [l("Terminal ID", "Terminal-ID"), d.terminal_id],
                [l("Serial number", "Serienummer"), d.serial_number],
                [l("Model", "Model"), d.model],
                [l("App version", "App-version"), d.app_version],
                [l("Paired", "Parret"), formatDateTime(d.paired_at)],
                [l("Last heartbeat", "Seneste livstegn"), formatDateTime(d.last_heartbeat_at)],
                [l("Last confirmed sync", "Seneste bekræftede synkronisering"), formatDateTime(d.last_sync)],
                [l("Last Z-report", "Seneste Z-rapport"), formatDateTime(d.last_z_report)],
                [l("Receipts waiting on the register", "Kvitteringer, der venter på kassen"), d.pending_queue_count ?? l("Not reported", "Ikke rapporteret")],
              ]}
            />
            <div className="flex flex-wrap gap-2 px-5">
              {can("sync") ? (
                <Button
                  size="sm"
                  disabled={!d.device_token}
                  onClick={() =>
                    ask({
                      title: l("Request a full sync?", "Bestil fuld synkronisering?"),
                      description: l("The register fetches products, stock, staff and settings again the next time it is online.", "Kassen henter varer, lager, medarbejdere og indstillinger igen, næste gang den er online."),
                      confirm: l("Request sync", "Bestil synkronisering"),
                      path: `${base}/sync`,
                      done: l("Full sync requested.", "Fuld synkronisering er bestilt."),
                    })
                  }
                >
                  {l("Full sync", "Fuld synkronisering")}
                </Button>
              ) : null}
              {can("revoke") && d.device_token ? (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      ask({
                        title: l("Replace this register?", "Udskift denne kasse?"),
                        description: l("The pairing ends and the owner is asked to pair the new hardware. Old receipts and reports stay with this register.", "Parringen ophører, og ejeren bliver bedt om at parre den nye enhed. Gamle kvitteringer og rapporter bliver på denne kasse."),
                        confirm: l("Start replacement", "Start udskiftning"),
                        danger: true,
                        reason: true,
                        path: `${base}/replace`,
                        done: l("The owner was asked to pair the new register.", "Ejeren er bedt om at parre den nye kasse."),
                      })
                    }
                  >
                    {l("Replace", "Udskift")}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() =>
                      ask({
                        title: l("Disconnect this register?", "Frakobl denne kasse?"),
                        description: l("It is signed out at once and must be paired again before it can sell. Receipts waiting on the register are not uploaded until then.", "Den logges ud med det samme og skal parres igen, før den kan sælge. Kvitteringer, der venter på kassen, uploades ikke før da."),
                        confirm: l("Disconnect register", "Frakobl kasse"),
                        danger: true,
                        reason: true,
                        path: `${base}/revoke`,
                        done: l("The register is disconnected.", "Kassen er frakoblet."),
                      })
                    }
                  >
                    {l("Disconnect", "Frakobl")}
                  </Button>
                </>
              ) : null}
            </div>
            <h3 className="text-sm font-bold">{l("Sync history", "Synkroniseringshistorik")}</h3>
            <Table
              caption={l("Sync history", "Synkroniseringshistorik")}
              rows={sync.data?.deliveries}
              rowKey={(item) => item.id}
              error={sync.error}
              onRetry={sync.reload}
              empty={l("Nothing has been sent to this register.", "Intet er sendt til denne kasse.")}
              columns={[
                { key: "topic", header: l("Content", "Indhold"), cell: (item) => code(item.topic) },
                { key: "at", header: l("Created", "Oprettet"), cell: (item) => formatDateTime(item.created_at) },
                { key: "ack", header: l("Confirmed", "Bekræftet"), cell: (item) => formatDateTime(item.acknowledged_at) },
                { key: "tries", header: l("Attempts", "Forsøg"), align: "right", cell: (item) => item.attempts },
                { key: "error", header: l("Error", "Fejl"), cell: (item) => (item.last_error ? <span className="text-error">{code(item.last_error)}</span> : "—") },
              ]}
            />
            <h3 className="text-sm font-bold">{l("Pairing history", "Parringshistorik")}</h3>
            <PairingTable rows={history.data?.pairings} error={history.error} onRetry={history.reload} />
          </div>
        ) : null}
      </ModalDrawer>
      {view}
    </>
  );
}

function PairingTable({ rows, error, onRetry, page, linked }: { rows: Pairing[] | undefined; error: string | null; onRetry: () => void; page?: Page<Pairing>; linked?: boolean }) {
  const l = useLabels();
  return (
    <Table
      caption={l("Pairing history", "Parringshistorik")}
      rows={rows}
      rowKey={(p) => p.id}
      page={page}
      error={error}
      onRetry={onRetry}
      empty={l("This register has never been paired.", "Kassen har aldrig været parret.")}
      columns={[
        { key: "register", header: l("Register", "Kasse"), cell: (p) => `${p.name} (${p.terminal_id})` },
        { key: "merchant", header: l("Merchant", "Virksomhed"), cell: (p) => (linked && p.merchant_id ? <MerchantLink id={p.merchant_id} name={p.company} /> : p.company) },
        { key: "branch", header: l("Branch", "Butik"), cell: (p) => p.branch ?? "—" },
        { key: "from", header: l("Paired", "Parret"), cell: (p) => formatDateTime(p.paired_at) },
        { key: "to", header: l("Disconnected", "Frakoblet"), cell: (p) => (p.revoked_at ? formatDateTime(p.revoked_at) : <CodeBadge code="active" />) },
        { key: "used", header: l("Last used", "Sidst brugt"), cell: (p) => formatDateTime(p.last_used_at) },
      ]}
    />
  );
}

/** Every pairing there has been, across merchants. */
export function DeviceHistory() {
  const l = useLabels();
  const { data, error, reload } = useData<Page<Pairing>>(`admin/devices/pairings${useListQuery()}`);
  return (
    <>
      <PageHeader title={l("Device history", "Kassehistorik")} description={l("Which register was paired where, and when it was disconnected.", "Hvilken kasse der var parret hvor, og hvornår den blev frakoblet.")} />
      <SearchBox placeholder={l("Search merchant, register or serial number", "Søg på virksomhed, kasse eller serienummer")} />
      <PairingTable linked rows={data?.items} page={data} error={error} onRetry={reload} />
    </>
  );
}
