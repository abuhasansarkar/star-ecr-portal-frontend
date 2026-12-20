"use client";

import { useState } from "react";
import { CodeBadge, useCode } from "@/components/admin/codes";
import { ore, platform, useData, useFilters, useLabels, type Page } from "@/components/admin/platform";
import { FilterSelect, LoadError, PageHeader, Panel, Table, useActions } from "@/components/admin/ui";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { Button, EmptyState, Field, Input, inputClass, Select } from "@/components/ui/primitives";
import { useAuth } from "@/hooks";
import { buildQueryString, formatDateTime, getErrorMessage } from "@/utils/format";
import TicketView, { GrantDecision, TICKET_CATEGORIES, ticketNumber, useCountdown, type Grant, type Ticket } from "./TicketView";

/** The owner's own tickets, and every decision about who at StarPay may see the company's data. */
export default function MerchantSupport() {
  const l = useLabels();
  const code = useCode();
  // Tickets and support access belong to the owner; the API refuses everyone else.
  const isTeam = useAuth().user?.role === "team";
  const { values, set } = useFilters();
  const [creating, setCreating] = useState(false);
  const tickets = useData<Page<Ticket>>(isTeam ? null : `support/tickets${buildQueryString({ view: values.view, page: values.page, limit: values.limit })}`, 30_000);
  const access = useData<Grant[]>(isTeam ? null : "support/access-requests", 15_000);
  const { ask, view } = useActions(() => {
    access.reload();
    tickets.reload();
  });

  if (isTeam) {
    return <EmptyState title={l("Support is handled by the owner", "Support håndteres af ejeren")} description={l("Ask the owner of the company to contact StarPay.", "Bed virksomhedens ejer om at kontakte StarPay.")} />;
  }
  if (values.ticket) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6 lg:p-8">
        <Button variant="ghost" size="sm" onClick={() => set({ ticket: null, page: values.page })}>
          ← {l("All tickets", "Alle sager")}
        </Button>
        <TicketView id={values.ticket} onChanged={access.reload} />
      </div>
    );
  }
  const open = access.data?.filter((grant) => ["pending", "approved"].includes(grant.status)) ?? [];
  const past = access.data?.filter((grant) => !open.includes(grant)) ?? [];
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6 lg:p-8">
      {view}
      <PageHeader title={l("Support", "Support")} description={l("Write to StarPay about your account, registers, receipts or invoices.", "Skriv til StarPay om din konto, kasser, kvitteringer eller fakturaer.")}>
        <Button onClick={() => setCreating(true)}>{l("New ticket", "Ny sag")}</Button>
      </PageHeader>

      {open.map((grant) => (
        <OpenGrant key={grant.id} grant={grant} ask={ask} />
      ))}

      <FilterSelect
        name="view"
        label={l("All tickets", "Alle sager")}
        options={[
          ["open", l("Open tickets", "Åbne sager")],
          ["done", l("Finished", "Afsluttede")],
        ]}
      />
      <Table
        caption={l("Your tickets", "Dine sager")}
        rows={tickets.data?.items}
        rowKey={(t) => t.id}
        page={tickets.data}
        error={tickets.error}
        onRetry={tickets.reload}
        empty={l("No tickets yet.", "Ingen sager endnu.")}
        columns={[
          {
            key: "subject",
            header: l("Ticket", "Sag"),
            cell: (t) => (
              <>
                <button type="button" className="break-words text-left font-semibold text-accent hover:underline" onClick={() => set({ ticket: t.id, page: values.page })}>
                  {t.subject}
                </button>
                <span className="block text-[11px] text-foreground-muted">
                  {ticketNumber(t.ticket_number)} · {code(t.category)}
                </span>
              </>
            ),
          },
          { key: "status", header: l("Status", "Status"), cell: (t) => <CodeBadge code={t.status} /> },
          { key: "agent", header: l("StarPay agent", "StarPay-medarbejder"), cell: (t) => t.agent ?? "—" },
          { key: "updated", header: l("Updated", "Opdateret"), cell: (t) => <span className="whitespace-nowrap">{formatDateTime(t.updated_at)}</span> },
        ]}
      />

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-foreground">{l("Who has had access to your data", "Hvem har haft adgang til dine data")}</h2>
        {access.error ? <LoadError message={access.error} onRetry={access.reload} /> : null}
        <Table
          caption={l("Support access history", "Historik for supportadgang")}
          rows={access.error ? [] : access.data && past}
          rowKey={(g) => g.id}
          empty={l("No earlier access to your data.", "Ingen tidligere adgang til dine data.")}
          columns={[
            { key: "agent", header: l("StarPay agent", "StarPay-medarbejder"), cell: (g) => g.agent },
            { key: "reason", header: l("Reason", "Årsag"), cell: (g) => <span className="break-words">{g.reason}</span> },
            { key: "status", header: l("Result", "Resultat"), cell: (g) => <CodeBadge code={g.status} /> },
            { key: "asked", header: l("Asked", "Anmodet"), cell: (g) => formatDateTime(g.requested_at) },
            { key: "seen", header: l("First viewed", "Først vist"), cell: (g) => (g.first_viewed_at ? formatDateTime(g.first_viewed_at) : l("Not viewed", "Ikke vist")) },
            { key: "ended", header: l("Ended", "Afsluttet"), cell: (g) => formatDateTime(g.ended_at ?? g.expires_at) },
          ]}
        />
      </section>
      <NewTicket
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => {
          setCreating(false);
          tickets.reload();
          set({ ticket: id });
        }}
      />
    </div>
  );
}

function OpenGrant({ grant, ask }: { grant: Grant; ask: ReturnType<typeof useActions>["ask"] }) {
  const l = useLabels();
  const left = useCountdown(grant.expires_at);
  if (left <= 0) return null;
  return (
    <Panel className="border-warning p-5 text-xs">
      <h2 className="mb-2 text-sm font-bold">{grant.status === "pending" ? l("StarPay asks to see your data", "StarPay beder om at se dine data") : l("StarPay can see your data now", "StarPay kan se dine data nu")}</h2>
      <GrantDecision grant={grant} left={left} staff={false} own={false} base="support" ask={ask} />
      <p className="mt-3 text-foreground-muted">
        {l("Ticket", "Sag")} {ticketNumber(grant.ticket_number)}: {grant.subject}
      </p>
    </Panel>
  );
}

interface Options {
  branches: { id: string; name: string }[];
  registers: { id: string; name: string; terminal_id: string; branch_id: string | null }[];
  transactions: { id: string; receipt_number: string | null; transaction_datetime: string; gross_amount_ore: number | string; is_training: boolean }[];
}

function NewTicket({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const l = useLabels();
  const code = useCode();
  const { data: options } = useData<Options>(open ? "support/options" : null);
  const [branch, setBranch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const target = e.currentTarget;
    const form = new FormData(target);
    setBusy(true);
    setError(null);
    try {
      const created = await platform<{ id: string }>("support/tickets", Object.fromEntries(form));
      target.reset();
      setBranch("");
      onCreated(created.id);
    } catch (err: unknown) {
      setError(getErrorMessage(err, l("The ticket was not created.", "Sagen blev ikke oprettet.")));
    } finally {
      setBusy(false);
    }
  };
  const registers = options?.registers.filter((register) => !branch || register.branch_id === branch) ?? [];
  return (
    <ModalDrawer open={open} onClose={() => !busy && onClose()} title={l("New ticket", "Ny sag")} size="lg" guardUnsaved>
      <form onSubmit={submit} className="space-y-4">
        <Field label={l("Subject", "Emne")} required>
          <Input name="subject" required maxLength={200} />
        </Field>
        <Field label={l("Category", "Kategori")} required>
          <Select name="category" defaultValue="account">
            {TICKET_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {code(category)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={l("What happened?", "Hvad skete der?")} required hint={l("Never write passwords, PIN codes or card numbers. You can add a screenshot afterwards.", "Skriv aldrig adgangskoder, pinkoder eller kortnumre. Du kan tilføje et skærmbillede bagefter.")}>
          <textarea name="message" required maxLength={4000} rows={6} className={inputClass} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={l("Branch (optional)", "Butik (valgfrit)")}>
            <Select name="branchId" value={branch} onChange={(e) => setBranch(e.target.value)}>
              <option value="">{l("Not about one branch", "Ikke om en bestemt butik")}</option>
              {options?.branches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={l("Register (optional)", "Kasse (valgfrit)")}>
            <Select name="registerId" key={branch} defaultValue="">
              <option value="">{l("Not about one register", "Ikke om en bestemt kasse")}</option>
              {registers.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.terminal_id})
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={l("Receipt (optional)", "Kvittering (valgfrit)")} hint={l("Your 30 latest receipts.", "Dine 30 seneste kvitteringer.")}>
          <Select name="transactionId" defaultValue="">
            <option value="">{l("Not about one receipt", "Ikke om en bestemt kvittering")}</option>
            {options?.transactions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.receipt_number ?? "—"} · {formatDateTime(item.transaction_datetime)} · {ore(Number(item.gross_amount_ore))}
                {item.is_training ? ` (${l("training", "træning")})` : ""}
              </option>
            ))}
          </Select>
        </Field>
        {error ? (
          <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs font-medium text-error-foreground">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {l("Cancel", "Annuller")}
          </Button>
          <Button type="submit" busy={busy}>
            {l("Create ticket", "Opret sag")}
          </Button>
        </div>
      </form>
    </ModalDrawer>
  );
}
