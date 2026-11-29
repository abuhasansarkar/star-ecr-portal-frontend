"use client";

import React, { useState, useEffect } from "react";
import { CvrLookupResult } from "@/types/api";
import { useCvr } from "@/hooks";

interface CvrLookupProps {
  onLookup: (data: CvrLookupResult | null) => void;
  onCvrChange?: (cvr: string) => void;
  onContinue?: () => void;
  initialCvr?: string;
  disabled?: boolean;
  validationError?: string | null;
}

export default function CvrLookup({
  onLookup,
  onCvrChange,
  onContinue,
  initialCvr = "",
  disabled = false,
  validationError = null,
}: CvrLookupProps) {
  const { lookupCvr, isLoading, error, clearError } = useCvr();
  const [cvr, setCvr] = useState(initialCvr);
  const [result, setResult] = useState<CvrLookupResult | null>(null);

  useEffect(() => {
    if (initialCvr && initialCvr !== cvr) {
      setCvr(initialCvr);
    }
  }, [initialCvr]);

  const executeLookup = async (cvrToLookup: string) => {
    const clean = cvrToLookup.trim();
    if (!clean || clean.length !== 8) return;
    try {
      const data = await lookupCvr(clean);
      setResult(data);
      onLookup(data);
    } catch {
      setResult(null);
      onLookup(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeLookup(cvr);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 8);
    setCvr(value);
    onCvrChange?.(value);

    if (result) {
      setResult(null);
      clearError();
      onLookup(null);
    }
  };

  const handleClear = () => {
    setCvr("");
    setResult(null);
    clearError();
    onCvrChange?.("");
    onLookup(null);
  };

  const handleSelectExample = (exampleCvr: string) => {
    setCvr(exampleCvr);
    onCvrChange?.(exampleCvr);
    clearError();
    executeLookup(exampleCvr);
  };

  const displayError = error || validationError;
  const isDeactive = result && (result.isActive === false || result.status === "Deactive");

  return (
    <div className="space-y-6">
      {/* Form Input Section */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="cvr" className="block text-sm font-medium text-foreground mb-1.5">
            Danish CVR Number <span className="text-error">*</span>
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                id="cvr"
                type="text"
                value={cvr}
                onChange={handleChange}
                disabled={disabled || isLoading}
                placeholder="Enter 8-digit CVR (e.g. 37990485)"
                maxLength={8}
                className={`w-full px-4 py-3 rounded-xl border bg-background text-foreground text-base tracking-wider font-mono placeholder:tracking-normal placeholder:font-sans placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent disabled:opacity-50 transition-all ${
                  displayError ? "border-error focus:ring-error" : "border-border"
                }`}
                aria-describedby={displayError ? "cvr-error" : undefined}
              />
              {cvr && !isLoading && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground p-1 text-xs"
                  title="Clear CVR"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={disabled || isLoading || cvr.length !== 8}
              className="flex items-center justify-center gap-2 rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-white shadow-xs hover:bg-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
            >
              {isLoading ? (
                <>
                  <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span>Searching...</span>
                </>
              ) : (
                <>
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <span>Verify CVR</span>
                </>
              )}
            </button>
          </div>

          {displayError && (
            <p id="cvr-error" className="mt-2 text-sm text-error flex items-center gap-1.5" role="alert">
              <svg className="h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              {displayError}
            </p>
          )}
        </div>

        {/* Quick test buttons */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-foreground-muted">
          <span>Quick test:</span>
          <button
            type="button"
            onClick={() => handleSelectExample("37990485")}
            className="rounded-md border border-border bg-card px-2 py-0.5 hover:bg-card-hover text-foreground font-mono transition-colors"
          >
            37990485 (Worksome - Active)
          </button>
          <button
            type="button"
            onClick={() => handleSelectExample("12345678")}
            className="rounded-md border border-border bg-card px-2 py-0.5 hover:bg-card-hover text-foreground font-mono transition-colors"
          >
            12345678 (PayTech - Active)
          </button>
          <button
            type="button"
            onClick={() => handleSelectExample("99999999")}
            className="rounded-md border border-error/30 bg-error-subtle px-2 py-0.5 hover:bg-error/20 text-error-foreground font-mono transition-colors"
          >
            99999999 (Dissolved - Deactive)
          </button>
          <button
            type="button"
            onClick={() => handleSelectExample("00000000")}
            className="rounded-md border border-warning/30 bg-warning-subtle px-2 py-0.5 hover:bg-warning/20 text-warning-foreground font-mono transition-colors"
          >
            00000000 (Crypto Bypass)
          </button>
        </div>
      </form>

      {/* Result Card with Status */}
      {result && (
        <div
          className={`rounded-2xl border p-5 sm:p-6 transition-all ${
            isDeactive
              ? "border-error bg-error-subtle"
              : result.isCryptoOnly
              ? "border-warning bg-warning-subtle"
              : "border-success bg-success-subtle"
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-3 flex-1">
              {/* Header & Status Badge */}
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold text-foreground">
                  {result.companyName}
                </h3>

                {/* Business Status Pill */}
                {isDeactive ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-error/40 bg-error-subtle px-2.5 py-0.5 text-xs font-semibold text-error-foreground">
                    <span className="h-2 w-2 rounded-full bg-error animate-pulse" />
                    DEACTIVE (Dissolved / Konkurs)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-success/40 bg-success-subtle px-2.5 py-0.5 text-xs font-semibold text-success-foreground">
                    <span className="h-2 w-2 rounded-full bg-success" />
                    ACTIVE (Normal)
                  </span>
                )}

                {result.isCryptoOnly && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning-subtle px-2.5 py-0.5 text-xs font-semibold text-warning-foreground">
                    Crypto-Only Mode
                  </span>
                )}
              </div>

              {/* Status Explanation */}
              <p
                className={`text-xs ${
                  isDeactive ? "text-error-foreground font-medium" : "text-foreground-muted"
                }`}
              >
                {result.statusDescription ||
                  (isDeactive
                    ? "This company is currently marked as inactive or dissolved in Erhvervsstyrelsen Virk registry."
                    : "Verified active Danish company registered with the Danish Business Authority.")}
              </p>

              {/* Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs border-t border-border/60">
                <div>
                  <span className="text-foreground-muted block uppercase text-[10px] tracking-wider">CVR Number</span>
                  <span className="font-mono font-semibold text-foreground text-sm">{result.cvr}</span>
                </div>
                <div>
                  <span className="text-foreground-muted block uppercase text-[10px] tracking-wider">Registered Address</span>
                  <span className="text-foreground font-medium">
                    {result.addressStreet ? `${result.addressStreet} ${result.addressNumber || ""}` : "N/A"}
                    {result.city ? `, ${result.postCode} ${result.city}` : ""}
                  </span>
                </div>
                {result.registeredEmail && (
                  <div>
                    <span className="text-foreground-muted block uppercase text-[10px] tracking-wider">Official Email</span>
                    <span className="font-mono text-foreground">{result.registeredEmail}</span>
                  </div>
                )}
                <div>
                  <span className="text-foreground-muted block uppercase text-[10px] tracking-wider">Registry Authority</span>
                  <span className="text-foreground">Erhvervsstyrelsen Virk (Danish CVR)</span>
                </div>
              </div>

              {/* Inactive Warning Alert */}
              {isDeactive && (
                <div className="rounded-xl border border-error bg-error-subtle p-3 text-xs text-error-foreground flex items-start gap-2">
                  <svg className="h-5 w-5 text-error shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <div>
                    <p className="font-semibold">Cannot register a deactive/dissolved business</p>
                    <p className="mt-0.5 text-error-foreground/90">
                      Payment provider regulations require an active Danish CVR. If your business status was recently updated, please contact support or enter an active CVR.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Action buttons inside card */}
            <div className="flex sm:flex-col items-center gap-2 shrink-0">
              {onContinue && !isDeactive && (
                <button
                  type="button"
                  onClick={onContinue}
                  className="w-full rounded-xl bg-success px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-success/90 transition-colors"
                >
                  Continue →
                </button>
              )}
              <button
                type="button"
                onClick={handleClear}
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-foreground-muted hover:text-foreground hover:bg-card-hover transition-colors"
              >
                Change CVR
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
