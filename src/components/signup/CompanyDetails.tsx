"use client";

import React, { useEffect, useRef } from "react";
import { CvrLookupResult } from "@/types/api";

interface CompanyDetailsProps {
  cvrData: CvrLookupResult | null;
  formData: {
    companyName: string;
    addressStreet: string;
    addressNumber: string;
    postCode: string;
    city: string;
  };
  onChange: (field: keyof CompanyDetailsProps["formData"], value: string) => void;
  errors?: Partial<Record<keyof CompanyDetailsProps["formData"], string>>;
  isCryptoOnly: boolean;
  disabled?: boolean;
}

export default function CompanyDetails({ cvrData, formData, onChange, errors, isCryptoOnly, disabled = false }: CompanyDetailsProps) {
  const lastSyncedCvrRef = useRef<string | null>(null);

  useEffect(() => {
    if (cvrData && !isCryptoOnly && lastSyncedCvrRef.current !== cvrData.cvr) {
      lastSyncedCvrRef.current = cvrData.cvr;
      if (!formData.companyName && cvrData.companyName) onChange("companyName", cvrData.companyName);
      if (!formData.addressStreet && cvrData.addressStreet) onChange("addressStreet", cvrData.addressStreet);
      if (!formData.addressNumber && cvrData.addressNumber) onChange("addressNumber", cvrData.addressNumber);
      if (!formData.postCode && cvrData.postCode) onChange("postCode", cvrData.postCode);
      if (!formData.city && cvrData.city) onChange("city", cvrData.city);
    }
  }, [cvrData, isCryptoOnly, formData, onChange]);

  const fields = [
    { key: "companyName" as const, label: "Company Name", placeholder: "Nordic PayTech ApS", required: !isCryptoOnly },
    { key: "addressStreet" as const, label: "Street Address", placeholder: "Vestergade", required: !isCryptoOnly },
    { key: "addressNumber" as const, label: "Address Number", placeholder: "12", required: false },
    { key: "postCode" as const, label: "Postal Code", placeholder: "1456", required: !isCryptoOnly },
    { key: "city" as const, label: "City", placeholder: "København K", required: !isCryptoOnly },
  ];

  if (isCryptoOnly) {
    return (
      <div className="rounded-lg border border-warning/30 bg-warning-subtle p-4">
        <div className="flex items-center gap-2 text-warning-foreground mb-3">
          <svg className="h-5 w-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span className="font-medium">Crypto-only Registration</span>
        </div>
        <p className="text-sm text-warning-foreground/80">
          For crypto-only merchants (CVR <code className="bg-warning/20 px-1 rounded font-mono">00000000</code>), address fields are optional and will be auto-populated with default values.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="companyName" className="block text-sm font-medium text-foreground mb-1.5">
              Merchant Name <span className="text-error">*</span>
            </label>
            <input
              id="companyName"
              type="text"
              value={formData.companyName}
              onChange={(e) => onChange("companyName", e.target.value)}
              disabled={disabled}
              placeholder="My Crypto Business"
              className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm transition-all"
              aria-invalid={errors?.companyName ? "true" : "false"}
            />
            {errors?.companyName && <p className="mt-1.5 text-sm text-error" role="alert">{errors.companyName}</p>}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border">
        <div>
          <h3 className="text-lg font-semibold text-foreground">Company Details</h3>
          <p className="text-sm text-foreground-muted">Review and confirm your company information from the CVR lookup.</p>
        </div>
        {cvrData && (
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-foreground-muted bg-background-subtle px-2 py-1 rounded border border-border">
              CVR: {cvrData.cvr}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                cvrData.isActive !== false
                  ? "bg-success-subtle text-success-foreground border border-success/30"
                  : "bg-error-subtle text-error-foreground border border-error/30"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${cvrData.isActive !== false ? "bg-success" : "bg-error"}`} />
              {cvrData.isActive !== false ? "ACTIVE (Normal)" : "DEACTIVE"}
            </span>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(({ key, label, placeholder, required }) => (
          <div key={key} className={key === "companyName" ? "sm:col-span-2" : ""}>
            <label htmlFor={key} className="block text-sm font-medium text-foreground mb-1.5">
              {label} {required && <span className="text-error">*</span>}
            </label>
            <input
              id={key}
              type="text"
              value={formData[key]}
              onChange={(e) => onChange(key, e.target.value)}
              disabled={disabled}
              placeholder={placeholder}
              className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm transition-all"
              aria-invalid={errors?.[key] ? "true" : "false"}
              required={required}
            />
            {errors?.[key] && <p className="mt-1.5 text-sm text-error" role="alert">{errors[key]}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}