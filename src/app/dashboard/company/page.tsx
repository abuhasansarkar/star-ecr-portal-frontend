"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/hooks";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/utils/format";
import ToastBanner, { type ToastMessage } from "@/components/ui/ToastBanner";
import CompanyOwnershipCard from "@/components/dashboard/CompanyOwnershipCard";

import { useT } from "@/i18n";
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
  const { t } = useT();
  const { user, isLoading, refreshUser } = useAuth();
  const [editing, setEditing] = useState(false);
  const [contactName, setContactName] = useState("");
  const [mobileNo, setMobileNo] = useState("");
  const [countryCode, setCountryCode] = useState("DK");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const openEdit = () => {
    setContactName(user?.name || "");
    setMobileNo(user?.mobileNo || "");
    setCountryCode(user?.countryCode || "DK");
    setEditing(true);
  };

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.profile.updateMe({
        name: contactName.trim(),
        mobileNo: mobileNo.trim(),
        countryCode: countryCode.trim().toUpperCase(),
      });
      await refreshUser();
      setEditing(false);
      setToast({ type: "success", message: t("Contact details updated.") });
    } catch (err: unknown) {
      setToast({ type: "error", message: getErrorMessage(err, t("Failed to update contact details.")) });
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="p-8 flex justify-center items-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <p className="text-xs text-foreground-muted">{t("Loading registered business data...")}</p>
        </div>
      </div>
    );
  }

  if (!user) return null;
  const isCrypto = user.cvr === "00000000";
  const hasCvr = Boolean(user.cvr);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-4xl mx-auto">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />
      {/* Onboarding Notice for users without CVR */}
      {!hasCvr && (
        <div className="rounded-2xl border border-warning/40 bg-warning-subtle/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-bold text-foreground">{t("No Danish CVR Connected")}</div>
            <div className="text-xs text-foreground-muted mt-0.5">
              {t("Link your official 8-digit Danish CVR number to automatically populate your company record.")}
            </div>
          </div>
          <Link
            href="/onboarding/cvr"
            className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-white hover:bg-accent/90 transition-colors shrink-0"
          >
            {t("Start CVR Verification →")}
          </Link>
        </div>
      )}

      <CompanyOwnershipCard />

      {/* Company Registry Details */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-border">
          <div>
            <h2 className="text-base font-bold text-foreground">{t("Official Erhvervsstyrelsen Records")}</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              {t("Verified legal entity data synchronized directly from the Danish Business Authority.")}
            </p>
          </div>
          {hasCvr && (
            <span className="font-mono text-xs text-foreground bg-background-subtle border border-border px-3 py-1 rounded-lg self-start sm:self-auto">
              CVR {user.cvr}
            </span>
          )}
        </div>

        <div>
          <InfoRow label={t("Legal Entity Name")} value={user.companyName || (hasCvr ? "N/A" : t("Pending Registration"))} />
          <InfoRow
            label={t("Registered Street Address")}
            value={
              user.addressStreet
                ? `${user.addressStreet} ${user.addressNumber || ""}`.trim()
                : isCrypto
                ? t("International (approved without CVR)") : "N/A"
            }
          />
          <InfoRow label={t("Postal Code")} value={user.postCode || "N/A"} />
          <InfoRow label={t("City / Municipality")} value={user.city || "N/A"} />
          <InfoRow label={t("Country Code")} value={user.countryCode || "DK"} mono />
          <InfoRow
            label={t("Merchant Classification")}
            value={!hasCvr ? t("Unverified") : isCrypto ? t("Approved international merchant (no CVR)") : user.cvrVerifiedAt ? t("Danish Virk Verified") : t("CVR not verified yet")}
          />
        </div>
      </div>

      {/* Authorized Representative Details */}
      <div className="rounded-2xl border border-border bg-card p-6 shadow-xs space-y-4">
        <div className="pb-3 border-b border-border flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-foreground">{t("Authorized Account Signatory")}</h2>
            <p className="text-xs text-foreground-muted mt-0.5">
              {t("Primary merchant administrator with signing rights.")}
            </p>
          </div>
          {!editing && (
            <button
              type="button"
              onClick={openEdit}
              className="rounded-xl border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors shrink-0"
            >
              {t("Edit Contact")}
            </button>
          )}
        </div>

        {editing ? (
          <form onSubmit={handleSaveContact} className="space-y-4 text-xs">
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="company-contact-name" className="block font-semibold text-foreground-muted mb-1">
                  {t("Representative Full Name")}
                </label>
                <input
                  id="company-contact-name"
                  type="text"
                  required
                  minLength={2}
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              <div>
                <label htmlFor="company-mobile-no" className="block font-semibold text-foreground-muted mb-1">
                  {t("Contact Mobile Number")}
                </label>
                <input
                  id="company-mobile-no"
                  type="text"
                  maxLength={20}
                  value={mobileNo}
                  onChange={(e) => setMobileNo(e.target.value)}
                  placeholder="+45 12 34 56 78"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-mono text-foreground"
                />
              </div>
              <div>
                <label htmlFor="company-country-code" className="block font-semibold text-foreground-muted mb-1">
                  {t("Country Code (ISO-2)")}
                </label>
                <input
                  id="company-country-code"
                  type="text"
                  maxLength={2}
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                  placeholder="DK"
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-mono uppercase text-foreground"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-xl border border-border bg-card px-4 py-2 font-semibold text-foreground hover:bg-card-hover"
              >
                {t("Cancel")}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-accent px-5 py-2 font-semibold text-white hover:bg-accent/90 disabled:opacity-50"
              >
                {saving ? t("Saving...") : t("Save Changes")}
              </button>
            </div>
          </form>
        ) : (
          <div>
            <InfoRow label={t("Representative Full Name")} value={user.name || "N/A"} />
            <InfoRow label={t("Official Email Address")} value={user.email} mono />
            <InfoRow label={t("Contact Mobile Number")} value={user.mobileNo || t("Not provided")} mono />
            <InfoRow label={t("Role / Permission Level")} value={user.role || "merchant"} />
            <InfoRow
              label={t("Email Verification Status")}
              value={user.emailVerified ? t("Verified (OTP Confirmed) ✓") : t("Pending Verification ⚠️")}
            />
          </div>
        )}
      </div>
    </div>
  );
}
