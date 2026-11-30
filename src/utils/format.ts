export const LOW_MARGIN_THRESHOLD = 60;

export function getErrorMessage(err: unknown, fallback = "Operation failed."): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === "string" && err.trim()) return err;
  return fallback;
}

export function parseMoneyInput(value: string | number | null | undefined): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "string") return null;
  let trimmed = value.trim();
  if (!trimmed) return null;

  if (trimmed.includes(",") && trimmed.includes(".")) {
    trimmed = trimmed.replace(/\./g, "").replace(",", ".");
  } else if (trimmed.includes(",")) {
    trimmed = trimmed.replace(",", ".");
  }

  if (!/^-?\d+(\.\d{1,4})?$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatDkk(amount: number | null | undefined, showCurrency = true): string {
  const num = Number.isFinite(amount as number) ? Number(amount) : 0;
  const formatted = num.toLocaleString("da-DK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return showCurrency ? `${formatted} DKK` : formatted;
}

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
  });
}

export function computeProductPreviewMetrics(params: {
  salePrice: string | number;
  purchasePrice: string | number;
  taxRate: number;
  isTaxInclusive: boolean;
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
    isLowMargin: grossMarginPct < LOW_MARGIN_THRESHOLD,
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
    const str = val === null || val === undefined ? "" : String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
