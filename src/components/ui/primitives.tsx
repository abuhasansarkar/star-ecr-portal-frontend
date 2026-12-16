"use client";

/**
 * Shared UI primitives. Pages compose these instead of repeating long Tailwind strings, so spacing,
 * focus rings, disabled states and label wiring stay identical everywhere.
 */
import React, { cloneElement, isValidElement, useId } from "react";
import { useT } from "@/i18n";

const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/* ------------------------------------------------------------------ Button */

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
type ButtonSize = "sm" | "md";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-white hover:bg-accent/90",
  secondary: "border border-border bg-card text-foreground hover:bg-card-hover",
  danger: "border border-error/30 text-error hover:bg-error-subtle",
  ghost: "text-foreground-muted hover:bg-card-hover hover:text-foreground",
};
const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: "rounded-lg px-3 py-1.5 text-xs",
  md: "rounded-xl px-4 py-2 text-xs",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and disables the button; `busyLabel` replaces the text while busy. */
  busy?: boolean;
  busyLabel?: string;
}

export function Button({ variant = "primary", size = "md", busy = false, busyLabel, className, children, disabled, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx(
        "inline-flex items-center justify-center gap-2 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className
      )}
      {...rest}
    >
      {busy ? <Spinner /> : null}
      {busy && busyLabel ? busyLabel : children}
    </button>
  );
}

export function Spinner({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return <span aria-hidden="true" className={cx("inline-block animate-spin rounded-full border-2 border-current border-r-transparent", className)} />;
}

/* ------------------------------------------------------------- Form fields */

export const inputClass =
  "w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-foreground-subtle focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 disabled:opacity-60 aria-[invalid=true]:border-error";

interface FieldProps {
  label: React.ReactNode;
  /** One input/select/textarea. Its id, aria-describedby and aria-invalid are filled in. */
  children: React.ReactElement<Record<string, unknown>>;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  className?: string;
}

/** Label + control + hint/error, wired for screen readers without hand-written ids. */
export function Field({ label, children, hint, error, required, className }: FieldProps) {
  const autoId = useId();
  const child = isValidElement(children) ? children : null;
  const id = (child?.props.id as string | undefined) || autoId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [child?.props["aria-describedby"] as string | undefined, hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-foreground">
        {label}
        {required ? <span aria-hidden="true" className="text-error"> *</span> : null}
      </label>
      {child
        ? cloneElement(child, {
            id,
            "aria-describedby": describedBy,
            "aria-invalid": error ? true : (child.props["aria-invalid"] as boolean | undefined),
            "aria-required": required || undefined,
          })
        : children}
      {hint ? (
        <p id={hintId} className="mt-1 text-[11px] text-foreground-subtle">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="mt-1 text-[11px] font-medium text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(inputClass, className)} {...rest} />;
});

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx(inputClass, className)} {...rest}>
      {children}
    </select>
  );
});

/** Amount field that accepts Danish (1.250,50) and plain (1250.50) input; parse with parseMoneyInput. */
export const MoneyInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function MoneyInput({ className, ...rest }, ref) {
  return <input ref={ref} type="text" inputMode="decimal" autoComplete="off" className={cx(inputClass, "font-mono", className)} {...rest} />;
});

/* -------------------------------------------------------- Loading & empty */

export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return <span aria-hidden="true" className={cx("block animate-pulse rounded-md bg-border/60", className)} />;
}

/** Placeholder rows for a table body while data loads. */
export function TableSkeleton({ rows = 5, cols }: { rows?: number; cols: number }) {
  const { t } = useT();
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} aria-hidden={r > 0 || undefined}>
          {Array.from({ length: cols }, (_, c) => (
            <td key={c} className="p-3">
              {r === 0 && c === 0 ? <span className="sr-only">{t("Loading...")}</span> : null}
              <Skeleton className={cx("h-3.5", c === 0 ? "w-16" : c === cols - 1 ? "ml-auto w-12" : "w-full max-w-[10rem]")} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/** Card-shaped placeholders (stat tiles, mobile list cards). */
export function CardSkeleton({ count = 3, className = "h-20" }: { count?: number; className?: string }) {
  const { t } = useT();
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{t("Loading...")}</span>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className={cx("w-full rounded-2xl", className)} />
      ))}
    </div>
  );
}

export function EmptyState({ title, description, action, icon = "∅" }: { title: string; description?: React.ReactNode; action?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-background-subtle text-base text-foreground-subtle">
        {icon}
      </span>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {description ? <p className="max-w-sm text-xs text-foreground-muted">{description}</p> : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------- Display */

export function StatCard({ label, value, hint, loading = false, tone = "default" }: { label: string; value: React.ReactNode; hint?: React.ReactNode; loading?: boolean; tone?: "default" | "success" | "warning" | "error" }) {
  const toneClass = { default: "text-foreground", success: "text-success-foreground", warning: "text-warning-foreground", error: "text-error" }[tone];
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
      <p className="text-[11px] font-bold uppercase tracking-wider text-foreground-muted">{label}</p>
      {loading ? <Skeleton className="mt-2 h-7 w-24" /> : <p className={cx("mt-1 font-mono text-2xl font-extrabold", toneClass)}>{value}</p>}
      {hint ? <p className="mt-1 text-[11px] text-foreground-subtle">{hint}</p> : null}
    </div>
  );
}

type BadgeTone = "neutral" | "success" | "warning" | "error" | "info";
const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: "bg-background-subtle text-foreground-muted border-border",
  success: "bg-success-subtle text-success-foreground border-success/30",
  warning: "bg-warning-subtle text-warning-foreground border-warning/40",
  error: "bg-error-subtle text-error-foreground border-error/30",
  info: "bg-accent-subtle text-accent border-accent/30",
};

export function Badge({ tone = "neutral", children, className }: { tone?: BadgeTone; children: React.ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", BADGE_TONES[tone], className)}>{children}</span>;
}

/** Status of a POS receipt, translated and colour-coded the same on every page. */
const STATUS_LABELS: Record<string, { tone: BadgeTone; label: string }> = {
  completed: { tone: "success", label: "Completed" },
  partially_refunded: { tone: "warning", label: "Partially refunded" },
  refunded: { tone: "error", label: "Refunded" },
  voided: { tone: "neutral", label: "Voided" },
};
export const transactionStatusLabel = (status: string) => STATUS_LABELS[status]?.label ?? status;

export function TransactionStatusBadge({ status, isTraining }: { status: string; isTraining?: boolean }) {
  const { t } = useT();
  const entry = STATUS_LABELS[status] ?? { tone: "neutral" as BadgeTone, label: status };
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <Badge tone={entry.tone}>{t(entry.label)}</Badge>
      {isTraining ? <Badge tone="info">{t("Training")}</Badge> : null}
    </span>
  );
}

/** Section card with a heading row (title, optional description and actions). */
export function Section({ title, description, actions, children, className, id }: { title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} id={id} className={cx("overflow-hidden rounded-2xl border border-border bg-card shadow-xs", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base font-bold text-foreground">
            {title}
          </h2>
          {description ? <p className="mt-0.5 text-xs text-foreground-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
