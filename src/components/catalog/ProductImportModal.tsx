"use client";

import React, { useRef, useState } from "react";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { api } from "@/lib/api";
import { formatDkk, getErrorMessage } from "@/utils/format";
import type {
  ProductCategory,
  ProductImportDuplicateMode,
  ProductImportErrorMode,
  ProductImportResponse,
} from "@/types/api";

import { useT } from "@/i18n";
interface ProductImportModalProps {
  open: boolean;
  onClose: () => void;
  categories: ProductCategory[];
  onImported: (result: ProductImportResponse) => void;
}

const ACTION_BADGE_STYLES: Record<string, string> = {
  create: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  update: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
  skip: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  error: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
};

function escapeCsvField(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export default function ProductImportModal({
  open,
  onClose,
  categories,
  onImported,
}: ProductImportModalProps) {
  const { t } = useT();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [duplicateMode, setDuplicateMode] = useState<ProductImportDuplicateMode>("skip");
  const [errorMode, setErrorMode] = useState<ProductImportErrorMode>("all_or_nothing");
  const [autoCreateCategories, setAutoCreateCategories] = useState(true);
  const [defaultCategoryId, setDefaultCategoryId] = useState("");
  const [dragging, setDragging] = useState(false);

  const [preview, setPreview] = useState<ProductImportResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloadingFormat, setDownloadingFormat] = useState<"csv" | "xlsx" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resetAll = () => {
    setFile(null);
    setPreview(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = () => {
    if (busy) return;
    resetAll();
    onClose();
  };

  const runPreview = async (
    targetFile: File,
    opts?: {
      duplicateMode?: ProductImportDuplicateMode;
      errorMode?: ProductImportErrorMode;
      autoCreateCategories?: boolean;
      defaultCategoryId?: string;
    }
  ) => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.products.importFile(targetFile, {
        dryRun: true,
        duplicateMode: opts?.duplicateMode ?? duplicateMode,
        errorMode: opts?.errorMode ?? errorMode,
        autoCreateCategories: opts?.autoCreateCategories ?? autoCreateCategories,
        defaultCategoryId: (opts?.defaultCategoryId ?? defaultCategoryId) || undefined,
      });
      setPreview(res.data);
    } catch (err: unknown) {
      setPreview(null);
      setError(getErrorMessage(err, t("Failed to parse spreadsheet.")));
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelected = (selected: File | null) => {
    if (!selected) return;
    const ext = selected.name.toLowerCase().split(".").pop();
    if (ext !== "csv" && ext !== "xlsx") {
      setError(t("Only .csv and .xlsx files are supported."));
      return;
    }
    setFile(selected);
    void runPreview(selected);
  };

  const handleDownloadTemplate = async (format: "csv" | "xlsx") => {
    setDownloadingFormat(format);
    setError(null);
    try {
      await api.products.downloadImportTemplate(format);
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("Failed to download {format} template.", { format: format.toUpperCase() })));
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleDownloadErrorsCsv = () => {
    if (!preview) return;
    const errorRows = preview.rows.filter((r) => r.action === "error");
    if (errorRows.length === 0) return;

    const header = ["rowNumber", "barcode", "name", "category", "errors"].join(",");
    const lines = errorRows.map((r) =>
      [
        escapeCsvField(r.rowNumber),
        escapeCsvField(r.barcode),
        escapeCsvField(r.name),
        escapeCsvField(r.category),
        escapeCsvField(r.errors.join("; ")),
      ].join(",")
    );
    const blob = new Blob([`\uFEFF${[header, ...lines].join("\r\n")}\r\n`], {
      type: "text/csv;charset=utf-8",
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "product-import-errors.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleCommitImport = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.products.importFile(file, {
        dryRun: false,
        duplicateMode,
        errorMode,
        autoCreateCategories,
        defaultCategoryId: defaultCategoryId || undefined,
      });
      resetAll();
      onImported(res.data);
      onClose();
    } catch (err: unknown) {
      setError(getErrorMessage(err, t("Product import failed.")));
    } finally {
      setBusy(false);
    }
  };

  const actionableCount = (preview?.summary.toCreate ?? 0) + (preview?.summary.toUpdate ?? 0);
  const blockedByAllOrNothing =
    errorMode === "all_or_nothing" && (preview?.summary.errorCount ?? 0) > 0;
  const canCommit = Boolean(file && preview && !busy && actionableCount > 0 && !blockedByAllOrNothing);

  return (
    <ModalDrawer
      open={open}
      onClose={handleClose}
      variant="modal"
      size="xl"
      title={t("Import Products from CSV / Excel")}
      subtitle={t("Upload .csv or .xlsx spreadsheets, preview row validation, and sync directly to POS terminals.")}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-foreground-muted">
            {preview
              ? t("{actionableCount} product(s) ready to import ({toSkip} skipped, {errorCount} errors)", { actionableCount, toSkip: preview.summary.toSkip ?? 0, errorCount: preview.summary.errorCount })
              : t("Download a template or upload a spreadsheet to preview.")}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              disabled={busy}
              className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
            >
              {t("Cancel")}
            </button>
            <button
              type="button"
              onClick={handleCommitImport}
              disabled={!canCommit}
              className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
            >
              {busy ? t("Processing...") : t("Confirm Import ({actionableCount})", { actionableCount })}
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Template Download Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background-subtle p-3.5">
          <div>
            <div className="text-xs font-bold text-foreground">{t("Spreadsheet Templates")}</div>
            <div className="text-[11px] text-foreground-muted mt-0.5">
              {t("Supports comma or semicolon CSV, Excel (.xlsx), and Danish prices (e.g. 45,00 or 45.00).")}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadTemplate("xlsx")}
              disabled={downloadingFormat !== null}
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
            >
              {downloadingFormat === "xlsx" ? t("Downloading...") : t("↓ Excel (.xlsx)")}
            </button>
            <button
              type="button"
              onClick={() => handleDownloadTemplate("csv")}
              disabled={downloadingFormat !== null}
              className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
            >
              {downloadingFormat === "csv" ? t("Downloading...") : t("↓ CSV (.csv)")}
            </button>
          </div>
        </div>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const dropped = e.dataTransfer.files?.[0] ?? null;
            handleFileSelected(dropped);
          }}
          className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
            dragging
              ? "border-accent bg-accent-subtle"
              : "border-border bg-background hover:border-accent/50"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
            className="hidden"
          />
          <div className="text-xs font-semibold text-foreground">
            {file ? t("Selected: {name} ({value} KB)", { name: file.name, value: (file.size / 1024).toFixed(1) }) : t("Drag & drop your .csv or .xlsx file here")}
          </div>
          <div className="text-[11px] text-foreground-muted mt-1">
            {t("Max 5 MB · Up to 2,000 rows per upload")}
          </div>
          <div className="mt-3 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              className="rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
            >
              {file ? t("Choose Different File") : t("Browse File")}
            </button>
            {file && (
              <button
                type="button"
                onClick={resetAll}
                disabled={busy}
                className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover disabled:opacity-50"
              >
                {t("Clear")}
              </button>
            )}
          </div>
        </div>

        {/* Import Options */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 rounded-xl border border-border bg-background-subtle p-3.5">
          <div>
            <label htmlFor="productimportmodal-duplicate-barcodes" className="block text-[11px] font-bold uppercase tracking-wider text-foreground-muted mb-1">
              {t("Duplicate Barcodes")}
            </label>
            <select id="productimportmodal-duplicate-barcodes"
              value={duplicateMode}
              onChange={(e) => {
                const next = e.target.value as ProductImportDuplicateMode;
                setDuplicateMode(next);
                if (file) void runPreview(file, { duplicateMode: next });
              }}
              className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
            >
              <option value="skip">{t("Skip existing barcodes")}</option>
              <option value="upsert">{t("Update existing (Upsert)")}</option>
              <option value="fail">{t("Fail on duplicate barcode")}</option>
            </select>
          </div>

          <div>
            <label htmlFor="productimportmodal-row-error-handling" className="block text-[11px] font-bold uppercase tracking-wider text-foreground-muted mb-1">
              {t("Row Error Handling")}
            </label>
            <select id="productimportmodal-row-error-handling"
              value={errorMode}
              onChange={(e) => {
                const next = e.target.value as ProductImportErrorMode;
                setErrorMode(next);
                if (file) void runPreview(file, { errorMode: next });
              }}
              className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
            >
              <option value="all_or_nothing">{t("Abort if any row has errors")}</option>
              <option value="skip_invalid">{t("Import valid rows and skip errors")}</option>
            </select>
          </div>

          <div>
            <label htmlFor="productimportmodal-fallback-category" className="block text-[11px] font-bold uppercase tracking-wider text-foreground-muted mb-1">
              {t("Fallback Category")}
            </label>
            <select id="productimportmodal-fallback-category"
              value={defaultCategoryId}
              onChange={(e) => {
                const next = e.target.value;
                setDefaultCategoryId(next);
                if (file) void runPreview(file, { defaultCategoryId: next });
              }}
              className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground"
            >
              <option value="">{t("Require category column")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={autoCreateCategories}
                onChange={(e) => {
                  const next = e.target.checked;
                  setAutoCreateCategories(next);
                  if (file) void runPreview(file, { autoCreateCategories: next });
                }}
                className="accent-accent"
              />
              {t("Auto-create missing categories")}
            </label>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Preview Summary & Table */}
        {preview && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-300">
                  {t("Create:")} {preview.summary.toCreate ?? 0}
                </span>
                <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 font-semibold text-blue-700 dark:text-blue-300">
                  {t("Update:")} {preview.summary.toUpdate ?? 0}
                </span>
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-700 dark:text-amber-300">
                  {t("Skip:")} {preview.summary.toSkip ?? 0}
                </span>
                <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 font-semibold text-rose-700 dark:text-rose-300">
                  {t("Errors:")} {preview.summary.errorCount}
                </span>
              </div>

              {preview.summary.errorCount > 0 && (
                <button
                  type="button"
                  onClick={handleDownloadErrorsCsv}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/20"
                >
                  {t("↓ Export Error Rows (.csv)")}
                </button>
              )}
            </div>

            {preview.summary.categoriesToCreate && preview.summary.categoriesToCreate.length > 0 && (
              <div className="rounded-xl border border-border bg-background-subtle px-3.5 py-2 text-xs text-foreground">
                <span className="font-bold">{t("New categories to be created:")} </span>
                {preview.summary.categoriesToCreate.join(", ")}
              </div>
            )}

            <div className="max-h-72 overflow-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-background-subtle border-b border-border text-[11px] uppercase tracking-wider text-foreground-muted">
                  <tr>
                    <th className="px-3 py-2">{t("Row")}</th>
                    <th className="px-3 py-2">{t("Action")}</th>
                    <th className="px-3 py-2">{t("Barcode")}</th>
                    <th className="px-3 py-2">{t("Name")}</th>
                    <th className="px-3 py-2">{t("Category")}</th>
                    <th className="px-3 py-2 text-right">{t("Sale Price")}</th>
                    <th className="px-3 py-2 text-right">{t("VAT")}</th>
                    <th className="px-3 py-2">{t("Validation")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {preview.rows.map((row) => (
                    <tr key={row.rowNumber} className="hover:bg-card-hover/50">
                      <td className="px-3 py-2 font-mono text-foreground-muted">{row.rowNumber}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            ACTION_BADGE_STYLES[row.action] || ""
                          }`}
                        >
                          {row.action}
                        </span>
                      </td>
                      <td className="px-3 py-2 font-mono">{row.barcode || "—"}</td>
                      <td className="px-3 py-2 font-medium text-foreground">{row.name || "—"}</td>
                      <td className="px-3 py-2 text-foreground-muted">{row.category || "—"}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {row.salePrice !== null ? formatDkk(row.salePrice) : "—"}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">{row.taxRate}%</td>
                      <td className="px-3 py-2 text-rose-600 dark:text-rose-400">
                        {row.errors.length > 0 ? row.errors.join("; ") : "OK"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </ModalDrawer>
  );
}
