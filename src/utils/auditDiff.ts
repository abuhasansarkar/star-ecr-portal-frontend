/** Helpers for the activity log: readable labels and a field-by-field before → after list. */

export const AREA_LABELS: Record<string, string> = {
  product: "Products",
  product_links: "Linked products",
  product_stock_settings: "Stock settings",
  stock_movement: "Stock movements",
  category: "Categories",
  tax: "VAT rates",
  revenue_account: "Revenue accounts",
  payment_method: "Payment methods",
  branch: "Branches",
  pos_register: "Registers",
  pos_device: "Paired tills",
  pos_pairing_code: "Pairing codes",
  pos_staff_account: "POS staff",
  pos_role: "POS roles",
  customer: "Customers",
  customer_points: "Customer points",
  loyalty_settings: "Loyalty settings",
  merchant_settings: "Portal settings",
  merchant_profile: "Owner profile",
  team_member: "Team members",
  team_invitation: "Team invitations",
  subscription: "Subscription",
  billing_invoice: "Invoices",
  cvr_ownership: "CVR verification",
  crypto_whitelist: "Approved businesses without CVR",
  // e-conomic or Dinero: the entry's id and values name which one.
  accounting_connection: "Bookkeeping connection",
  accounting_mapping: "Bookkeeping accounts",
  accounting_delivery: "Z-reports to bookkeeping",
};

export const ACTION_LABELS: Record<string, string> = {
  create: "Created",
  update: "Changed",
  delete: "Deleted",
  archive: "Archived",
  bulk_update: "Bulk change",
  import: "Imported",
  pair: "Paired",
  revoke: "Withdrawn",
  remove: "Removed",
  join: "Joined",
  suspend: "Suspended",
  enable: "Enabled",
  cancel: "Cancelled",
  resume: "Resumed",
  change_plan: "Plan changed",
  mark_paid: "Marked paid",
  anonymize: "Anonymised",
  verify: "Verified",
  connect: "Connected",
  disconnect: "Disconnected",
  send: "Sent",
  confirm: "Marked as sent",
};

/** "pos_staff_account" → "Pos staff account" when there is no label. */
export function humanize(key: string): string {
  const s = key.replace(/_/g, " ").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : key;
}

function parse(raw: string | null | undefined): unknown {
  if (raw === null || raw === undefined || raw === "") return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Short display text for one value. */
export function displayValue(v: unknown): string {
  if (v === undefined) return "";
  if (v === null) return "—";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(v);
}

/** Internal bookkeeping fields that say nothing to a shop owner. */
const NOISE = new Set(["id", "merchantId", "createdAt", "updatedAt", "deletedAt", "version", "syncVersion", "tokenHash", "passwordHash"]);
/** Fields that name the thing, shown first. */
const LEAD = ["name", "username", "description", "code", "barcode", "email", "role"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function rank(row: DiffRow): number {
  const lead = LEAD.indexOf(row.field);
  if (lead >= 0) return lead;
  // Links to other records (ids) go last: they mean little without the record's name.
  return UUID_RE.test(row.after || row.before) ? 1000 : 100;
}

export interface DiffRow {
  field: string;
  before: string;
  after: string;
  changed: boolean;
}

/**
 * Field rows for a log entry. With two objects only the fields that differ are listed; with one side
 * (create/delete) every field is listed. Non-object values give a single "value" row.
 */
export function auditDiff(oldRaw: string | null | undefined, newRaw: string | null | undefined): DiffRow[] {
  const before = parse(oldRaw);
  const after = parse(newRaw);
  if (before === undefined && after === undefined) return [];
  if ((before === undefined || isPlainObject(before)) && (after === undefined || isPlainObject(after))) {
    const b = (before ?? {}) as Record<string, unknown>;
    const a = (after ?? {}) as Record<string, unknown>;
    const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
    const rows = keys.map((field) => {
      const bv = displayValue(b[field]);
      const av = displayValue(a[field]);
      return { field, before: field in b ? bv : "", after: field in a ? av : "", changed: bv !== av };
    });
    const shown = before !== undefined && after !== undefined ? rows.filter((r) => r.changed) : rows;
    const useful = shown.filter((r) => !NOISE.has(r.field));
    return (useful.length ? useful : shown)
      .map((r, i) => ({ r, i }))
      .sort((a, b) => rank(a.r) - rank(b.r) || a.i - b.i)
      .map(({ r }) => r);
  }
  return [{ field: "value", before: displayValue(before), after: displayValue(after), changed: true }];
}
