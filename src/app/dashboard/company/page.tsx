"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@/hooks";

function InfoRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-3.5 border-b border-border last:border-0">
      <span className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
        {label}
      </span>
      <span className={`text-sm text-foreground ${mono ? "font-mono font-medium" : "font-semibold"}`}>
        {value || "—"}
      </span>
    </div>
  );
}

export default function CompanyPage() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="p-8 flex justify-center items-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <p className="text-xs text-foreground-muted">Loading registered business data...</p>
        </div>
      </div>
    );
  }

  if (!user) return null;
  const isCrypto = user.cvr === "00000000";
  const hasCvr = Boolean(user.cvr);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-4xl mx-auto">
      {/* Onboarding Notice for users without CVR */}
      {!hasCvr && (
        <div className="rounded-2xl border border-warning/40 bg-warning-subtle/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-foreground">No Danish CVR Connected</div>
            <div className="text-xs text-foreground-muted mt-0.5">
              Link your official 8-digit Danish CVR number to automatically populate your company record.
            </div>
          </div>
          <Link
            href="/onboarding/cvr"
            className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 transition-colors shrink-0"
          >
            Start CVR Verification →
          </Link>
        </div>
      )}

      {/* Company Registry Details */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
          <div>
            <h2 className="text-base font-bold text-foreground">Official Erhvervsstyrelsen Records</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Verified legal entity data synchronized directly from the Danish Business Authority.
            </p>
          </div>
          {hasCvr && (
            <span className="font-mono text-xs text-foreground bg-background-subtle border border-border px-3 py-1 rounded-lg self-start sm:self-auto">
              CVR {user.cvr}
            </span>
          )}
        </div>

        <div>
          <InfoRow label="Legal Entity Name" value={user.companyName || (hasCvr ? "N/A" : "Pending Registration")} />
          <InfoRow
            label="Registered Street Address"
            value={
              user.addressStreet
                ? `${user.addressStreet} ${user.addressNumber || ""}`.trim()
                : isCrypto
                ? "Global (Crypto Bypass Whitelist)"
                : "N/A"
            }
          />
          <InfoRow label="Postal Code" value={user.postCode || "N/A"} />
          <InfoRow label="City / Municipality" value={user.city || "N/A"} />
          <InfoRow
            label="Merchant Classification"
            value={!hasCvr ? "Unverified" : isCrypto ? "Crypto Whitelist Partner (00000000)" : "Danish Virk Verified"}
          />
        </div>
      </div>

      {/* Authorized Representative Details */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
        <div className="pb-3 border-b border-border">
          <h2 className="text-base font-bold text-foreground">Authorized Account Signatory</h2>
          <p className="text-xs text-foreground-muted mt-0.5">
            Primary merchant administrator with signing rights.
          </p>
        </div>

        <div>
          <InfoRow label="Representative Full Name" value={user.name || "N/A"} />
          <InfoRow label="Official Email Address" value={user.email} mono />
          <InfoRow label="Role / Permission Level" value={user.role || "merchant"} />
          <InfoRow
            label="Email Verification Status"
            value={user.emailVerified ? "Verified (OTP Confirmed) ✓" : "Pending Verification ⚠️"}
          />
        </div>
      </div>
    </div>
  );
}
