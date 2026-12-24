export const LOW_MARGIN_THRESHOLD = 60;

const MAX_DETAIL_ERRORS = 3;

/** Turns backend validation details ("body.lines.0.quantity: Too small") into readable text. */
function formatValidationDetails(errors: unknown): string[] {
  if (!Array.isArray(errors)) return [];
  return errors
    .map((e) => {
      if (typeof e === "string") return e;
      if (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string") {
        return (e as { message: string }).message;
      }
      return "";
    })
    .map((e) => e.replace(/^(body|query|params)\./, "").trim())
    .filter(Boolean);
}

export function getErrorMessage(err: unknown, fallback = "Operation failed."): string {
  if (err instanceof Error && err.message) {
    const details = formatValidationDetails((err as Error & { errors?: unknown }).errors);
    if (details.length === 0) return err.message;
    const shown = details.slice(0, MAX_DETAIL_ERRORS).join("; ");
    const more = details.length > MAX_DETAIL_ERRORS ? ` (+${details.length - MAX_DETAIL_ERRORS} more)` : "";
    return `${err.message}: ${shown}${more}`;
  }
  if (typeof err === "string" && err.trim()) return err;
  return fallback;
}

/** HTTP status of an ApiError-like value, or 0 for network errors / unknown values. */
export function getErrorStatus(err: unknown): number {
  if (err && typeof err === "object" && "statusCode" in err) {
    const code = (err as { statusCode: unknown }).statusCode;
    return typeof code === "number" ? code : 0;
  }
  return 0;
}

export function parseMoneyInput(value: string | number | null | undefined): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "string") return null;
  let trimmed = value.trim();
  if (!trimmed) return null;

  if (trimmed.includes(",") && trimmed.includes(".")) {
    // English "1,234.5" is refused (mirrors the backend): read as Danish it would become 1.23.
    if (trimmed.lastIndexOf(",") < trimmed.lastIndexOf(".")) return null;
    trimmed = trimmed.replace(/\./g, "").replace(",", ".");
  } else if (trimmed.includes(",")) {
    trimmed = trimmed.replace(",", ".");
  } else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(trimmed)) {
    // Danish thousands separators without decimals ("1.000" = 1000), mirroring the backend parser.
    trimmed = trimmed.replace(/\./g, "");
  }

  if (!/^-?\d+(\.\d{1,4})?$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Danish cash rounding: totals paid fully in cash are rounded to the nearest 0.50 DKK (mirrors backend). */
export function roundToCash(amountDkk: number): number {
  const ore = Math.round(amountDkk * 100);
  const sign = ore < 0 ? -1 : 1;
  return (sign * Math.round(Math.abs(ore) / 50) * 50) / 100;
}

export function formatDkk(amount: number | null | undefined, showCurrency = true): string {
  const num = Number.isFinite(amount as number) ? Number(amount) : 0;
  const formatted = num.toLocaleString("da-DK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return showCurrency ? `${formatted} DKK` : formatted;
}

/** Danish time wherever the browser is, like receipts, reports and the server's own days. */
const TIME_ZONE = "Europe/Copenhagen";

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("da-DK", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  });
}

/** Date only, Danish format (05.12.2026). Takes a time or a plain day ("2026-12-05"). */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("da-DK", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: TIME_ZONE });
}

export function computeProductPreviewMetrics(params: {
  salePrice: string | number;
  purchasePrice: string | number;
  taxRate: number;
  isTaxInclusive: boolean;
  /** The merchant's low-margin level in percent (default 60). */
  lowMarginPct?: number;
}) {
  const sale = parseMoneyInput(params.salePrice) ?? 0;
  const purchase = parseMoneyInput(params.purchasePrice) ?? 0;
  const rate = Number.isFinite(params.taxRate) ? params.taxRate : 25;
  const multiplier = 1 + rate / 100;

  const netPrice = params.isTaxInclusive
    ? multiplier > 0
      ? sale / multiplier
      : sale
    : sale;
  const grossPrice = params.isTaxInclusive ? sale : sale * multiplier;
  const grossMarginPct =
    netPrice <= 0 ? 0 : Math.round(((netPrice - purchase) / netPrice) * 1000) / 10;

  return {
    netPrice: Math.round(netPrice * 100) / 100,
    grossPrice: Math.round(grossPrice * 100) / 100,
    grossMarginPct,
    isLowMargin: grossMarginPct < (params.lowMarginPct ?? LOW_MARGIN_THRESHOLD),
  };
}

export function buildQueryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") {
      sp.set(k, String(v));
    }
  });
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | boolean | null | undefined)[][]) {
  const escape = (val: string | number | boolean | null | undefined) => {
    // Danish Excel: semicolons between columns and a decimal comma.
    if (typeof val === "number") return String(val).replace(".", ",");
    let str = val === null || val === undefined ? "" : String(val);
    // Text that starts like a formula would be run by the spreadsheet; a leading apostrophe stops that.
    if (/^[=+\-@\t\r]/.test(str) && !/^[-+]?[\d .,]+$/.test(str)) str = `'${str}`;
    if (/[",;\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(";"), ...rows.map((r) => r.map(escape).join(";"))].join("\r\n");
  // BOM so Excel opens UTF-8 (æ, ø, å) correctly.
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Pretty-prints a JSON string or value; falls back to the raw text. */
export function prettyJson(raw: string | object | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "object") {
    try {
      return JSON.stringify(raw, null, 2);
    } catch {
      return String(raw);
    }
  }
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

/** Saves a value as a pretty-printed .json file in the browser. */
export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
