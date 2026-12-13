"use client";

import React, { useState } from "react";
import { useAuth } from "@/hooks";
import ModalDrawer from "@/components/ui/ModalDrawer";
import CvrOwnershipStep from "@/components/auth/CvrOwnershipStep";
import { formatDate } from "@/utils/format";
import { useT } from "@/i18n";

/**
 * Company page card: shows whether the merchant has proven ownership of their CVR (Virk code),
 * and lets an owner who skipped that signup step verify now. Live sales and SAF-T exports
 * stay blocked by the API until then; training mode keeps working.
 */
export default function CompanyOwnershipCard() {
  const { t } = useT();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  if (!user?.cvr || user.cvr === "00000000") return null;
  const verified = Boolean(user.cvrVerifiedAt);

  return (
    <section
      aria-label={t("Company ownership")}
      className="rounded-2xl border border-border bg-card p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div>
        <h2 className="text-base font-bold text-foreground flex items-center gap-2">
          {t("Company ownership")}
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${verified ? "bg-success-subtle text-success" : "bg-warning-subtle text-warning-foreground"}`}
          >
            {verified ? t("Verified") : t("Not verified")}
          </span>
        </h2>
        <p className="text-xs text-foreground-muted mt-0.5">
          {verified
            ? `${t("Ownership of CVR")} ${user.cvr} ${t("was verified on")} ${formatDate(user.cvrVerifiedAt as string)}.`
            : user.role === "team"
              ? `${t("Live sales and SAF-T exports unlock when the account owner verifies CVR")} ${user.cvr}.`
              : t("Live sales and SAF-T exports unlock after verification. Training mode is available meanwhile.")}
        </p>
      </div>
      {!verified && user.role !== "team" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 shrink-0"
        >
          {t("Verify now")}
        </button>
      ) : null}

      <ModalDrawer
        open={open}
        onClose={() => setOpen(false)}
        title={t("Verify company ownership")}
        subtitle={`${user.companyName ?? t("Your company")} · CVR ${user.cvr}`}
        variant="modal"
        size="md"
      >
        <CvrOwnershipStep onVerified={() => setOpen(false)} />
      </ModalDrawer>
    </section>
  );
}
