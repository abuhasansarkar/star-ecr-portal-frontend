"use client";

import React, { useState } from "react";
import ModalDrawer from "@/components/ui/ModalDrawer";
import Pagination from "@/components/ui/Pagination";
import { Button, EmptyState, Field, Input, inputClass, Select, TableSkeleton } from "@/components/ui/primitives";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import { getErrorMessage } from "@/utils/format";
import { useCode } from "./codes";
import { platform, useFilters, useLabels, type Page } from "./platform";

/* ------------------------------------------------------------------- Page */

export function PageHeader({ title, description, children }: { title: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="break-words text-xl font-extrabold tracking-tight text-foreground">{title}</h1>
        {description ? <p className="mt-1 max-w-2xl text-xs text-foreground-muted">{description}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </header>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const l = useLabels();
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-error/30 bg-error-subtle p-4 text-xs text-error-foreground">
      <span>{message}</span>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {l("Try again", "Prøv igen")}
      </Button>
    </div>
  );
}

export function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`overflow-hidden rounded-2xl border border-border bg-card shadow-xs ${className}`}>{children}</div>;
}

/** Label/value pairs. */
export function Facts({ items }: { items: [label: string, value: React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2 xl:grid-cols-3">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted">{label}</dt>
          <dd className="mt-1 break-words text-sm text-foreground">{value === null || value === undefined || value === "" ? "—" : value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Parts of one page; the chosen one is kept in the address bar and starts without the previous part's filters. */
export function Tabs({ label, items, children }: { label: string; items: [key: string, text: string][]; children: (key: string) => React.ReactNode }) {
  const { values, set } = useFilters();
  const current = items.some(([key]) => key === values.tab) ? values.tab! : items[0][0];
  const move = (from: number, step: number) => {
    const [key] = items[(from + step + items.length) % items.length];
    choose(key);
    document.getElementById(`tab-${key}`)?.focus();
  };
  const choose = (key: string) => set({ ...Object.fromEntries(Object.keys(values).map((name) => [name, null])), tab: key });
  return (
    <>
      <div role="tablist" aria-label={label} className="scroll-quiet flex gap-1 overflow-x-auto border-b border-border">
        {items.map(([key, text], index) => (
          <button
            key={key}
            id={`tab-${key}`}
            type="button"
            role="tab"
            aria-selected={key === current}
            aria-controls="tab-panel"
            tabIndex={key === current ? 0 : -1}
            onClick={() => choose(key)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") move(index, 1);
              if (e.key === "ArrowLeft") move(index, -1);
            }}
            className={`whitespace-nowrap border-b-2 px-3 py-2 text-xs font-semibold ${key === current ? "border-accent text-accent" : "border-transparent text-foreground-muted hover:text-foreground"}`}
          >
            {text}
          </button>
        ))}
      </div>
      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${current}`} key={current} className="space-y-4">
        {children(current)}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ Table */

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  align?: "right";
  /** Name the API sorts by; makes the header clickable. */
  sort?: string;
};

interface TableProps<T> {
  caption: string;
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string | number;
  error?: string | null;
  onRetry?: () => void;
  empty?: string;
  /** Page information of a server-side list; the page number and size are kept in the address bar. */
  page?: Page<T>;
}

export function Table<T>({ caption, columns, rows, rowKey, error, onRetry, empty, page }: TableProps<T>) {
  const l = useLabels();
  if (error && onRetry) return <LoadError message={error} onRetry={onRetry} />;
  return (
    <Panel>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-border bg-background-subtle text-[11px] font-bold uppercase tracking-wider text-foreground-muted">
              {columns.map((column) => (
                <HeaderCell key={column.key} column={column} />
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {!rows ? (
              <TableSkeleton rows={6} cols={columns.length} />
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length}>
                  <EmptyState title={empty ?? l("Nothing to show", "Intet at vise")} />
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={rowKey(row)} className="hover:bg-background-subtle">
                  {columns.map((column) => (
                    <td key={column.key} className={`p-3.5 align-top text-foreground ${column.align === "right" ? "text-right tabular-nums" : ""}`}>
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {page ? <PageControls page={page} /> : null}
    </Panel>
  );
}

function HeaderCell<T>({ column }: { column: Column<T> }) {
  const align = column.align === "right" ? "text-right" : "";
  if (!column.sort) {
    return (
      <th scope="col" className={`whitespace-nowrap p-3.5 ${align}`}>
        {column.header}
      </th>
    );
  }
  return <SortableHeader sort={column.sort} header={column.header} align={align} />;
}

function SortableHeader({ sort, header, align }: { sort: string; header: string; align: string }) {
  const { values, set } = useFilters();
  const active = values.sort === sort;
  const ascending = active && values.dir === "asc";
  return (
    <th scope="col" aria-sort={active ? (ascending ? "ascending" : "descending") : "none"} className={`whitespace-nowrap p-3.5 ${align}`}>
      <button type="button" className="font-bold uppercase tracking-wider hover:text-foreground" onClick={() => set({ sort, dir: active && !ascending ? "asc" : "desc" })}>
        {header} <span aria-hidden="true">{active ? (ascending ? "↑" : "↓") : "↕"}</span>
      </button>
    </th>
  );
}

function PageControls<T>({ page }: { page: Page<T> }) {
  const { set } = useFilters();
  return (
    <Pagination
      page={page.page}
      totalPages={Math.ceil(page.total / page.limit)}
      total={page.total}
      limit={page.limit}
      onPageChange={(next) => set({ page: next })}
      onLimitChange={(limit) => set({ limit })}
    />
  );
}

/* ---------------------------------------------------------------- Filters */

export function SearchBox({ placeholder }: { placeholder: string }) {
  const l = useLabels();
  const { values, set } = useFilters();
  return (
    <form
      role="search"
      key={values.q ?? ""}
      className="flex min-w-60 flex-1 gap-2 sm:max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        set({ q: String(new FormData(e.currentTarget).get("q") ?? "").trim() });
      }}
    >
      <Input name="q" type="search" defaultValue={values.q} placeholder={placeholder} aria-label={placeholder} />
      <Button type="submit" variant="secondary">
        {l("Search", "Søg")}
      </Button>
    </form>
  );
}

/** A drop-down bound to one query parameter. `options` are codes, or [value, text] pairs. */
export function FilterSelect({ name, label, options }: { name: string; label: string; options: (string | [string, string])[] }) {
  const { values, set } = useFilters();
  const code = useCode();
  return (
    <label className="flex w-fit max-w-full items-center gap-2 text-xs font-semibold text-foreground-muted">
      <span className="sr-only">{label}</span>
      <Select value={values[name] ?? ""} onChange={(e) => set({ [name]: e.target.value })} className="w-auto">
        <option value="">{label}</option>
        {options.map((option) => {
          const [value, text] = typeof option === "string" ? [option, code(option)] : option;
          return (
            <option key={value} value={value}>
              {text}
            </option>
          );
        })}
      </Select>
    </label>
  );
}

export function FilterDate({ name, label }: { name: string; label: string }) {
  const { values, set } = useFilters();
  return (
    <label className="flex w-fit max-w-full items-center gap-2 text-xs font-semibold text-foreground-muted">
      {label}
      <Input type="date" value={values[name] ?? ""} onChange={(e) => set({ [name]: e.target.value })} className="w-auto" />
    </label>
  );
}

/* ---------------------------------------------------------------- Actions */

export interface ActionSpec {
  title: string;
  description?: React.ReactNode;
  confirm: string;
  danger?: boolean;
  /** Ask for the reason that is written to the audit log (sent as `reason`). */
  reason?: boolean;
  path: string;
  method?: "POST" | "PATCH";
  /** Form controls; read them in `body` by name. */
  fields?: React.ReactNode;
  body?: (form: FormData) => object;
  done: string;
  onDone?: (result: unknown) => void;
}

/**
 * One confirmation dialog and one message area per page. `ask()` opens the dialog for a change; nothing is
 * sent before the person confirms it, and a refused change keeps the dialog open with what they typed.
 */
export function useActions(reload?: () => void) {
  const l = useLabels();
  const [spec, setSpec] = useState<ActionSpec | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const ask = (next: ActionSpec) => {
    setSpec(next);
    setError(null);
    setOpen(true);
  };
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!spec || busy) return;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const result = await platform<unknown>(spec.path, { ...spec.body?.(form), ...(spec.reason && { reason: String(form.get("reason") ?? "").trim() }) }, spec.method ?? "POST");
      setOpen(false);
      setToast({ type: "success", message: spec.done });
      spec.onDone?.(result);
      reload?.();
    } catch (err: unknown) {
      setError(getErrorMessage(err, l("The change could not be saved.", "Ændringen kunne ikke gemmes.")));
    } finally {
      setBusy(false);
    }
  };

  const view = (
    <>
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      <ModalDrawer open={open} onClose={() => !busy && setOpen(false)} title={spec?.title ?? ""} variant="modal" size="lg">
        {spec ? (
          <form onSubmit={submit} className="space-y-4">
            {spec.description ? <div className="text-sm leading-relaxed text-foreground-muted">{spec.description}</div> : null}
            {spec.fields}
            {spec.reason ? (
              <Field label={l("Reason", "Årsag")} required hint={l("Saved in the audit log.", "Gemmes i revisionsloggen.")}>
                <textarea name="reason" required maxLength={500} rows={3} className={inputClass} />
              </Field>
            ) : null}
            {error ? (
              <p role="alert" className="rounded-xl border border-error/30 bg-error-subtle p-3 text-xs font-medium text-error-foreground">
                {error}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>
                {l("Cancel", "Annuller")}
              </Button>
              <Button type="submit" busy={busy} className={spec.danger ? "bg-error hover:bg-error/90" : undefined}>
                {spec.confirm}
              </Button>
            </div>
          </form>
        ) : null}
      </ModalDrawer>
    </>
  );
  return { ask, view, setToast };
}
