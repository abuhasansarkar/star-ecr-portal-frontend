"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@/hooks";

export default function PaymentsPage() {
  const { user } = useAuth();
  const isCrypto = user?.cvr === "00000000";

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto">
      {/* Top summary cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-5 space-y-1 shadow-xs">
          <div className="text-xs font-semibold text-foreground-muted uppercase tracking-wider">Total Volume (30D)</div>
          <div className="text-2xl font-extrabold text-foreground">0.00 DKK</div>
          <div className="text-xs text-foreground-subtle">0 settled transactions</div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 space-y-1 shadow-xs">
          <div className="text-xs font-semibold text-foreground-muted uppercase tracking-wider">Settlement Account</div>
          <div className="text-2xl font-extrabold text-foreground">{isCrypto ? "Crypto Vault" : "Danish IBAN"}</div>
          <div className="text-xs text-success font-medium">● Gateway Active</div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 space-y-1 shadow-xs">
          <div className="text-xs font-semibold text-foreground-muted uppercase tracking-wider">Payout Schedule</div>
          <div className="text-2xl font-extrabold text-foreground">Daily T+1</div>
          <div className="text-xs text-foreground-subtle">Automated bank clearing</div>
        </div>
      </div>

      {/* Transactions Table Placeholder */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="p-6 border-b border-border flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-foreground">Live Transaction Ledger</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              Real-time payment acquiring, checkout events, and settlement webhooks.
            </p>
          </div>
          <button
            type="button"
            className="rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors"
          >
            Export CSV
          </button>
        </div>

        <div className="p-12 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent text-2xl font-bold">
            💳
          </div>
          <h3 className="text-base font-bold text-foreground">No Transactions Recorded Yet</h3>
          <p className="text-xs text-foreground-muted max-w-sm mx-auto">
            Once your payment gateway is connected to your web shop or API, transactions will populate this ledger in real-time.
          </p>
          <div className="pt-2">
            <Link
              href="/dashboard/settings"
              className="inline-flex rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 transition-colors shadow-xs"
            >
              Configure Gateway API Keys →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
