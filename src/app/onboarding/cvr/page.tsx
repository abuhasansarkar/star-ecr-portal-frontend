"use client";

import React, { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth, useCvr } from "@/hooks";
import AuthShowcaseRail from "@/components/signup/AuthShowcaseRail";
import ThemeToggle from "@/components/ThemeToggle";
import ConnectionProblem from "@/components/ui/ConnectionProblem";
import { CvrLookupResult } from "@/types/api";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/utils/format";

import { LanguageToggle, useT } from "@/i18n";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { startPage } from "@/utils/startPage";
interface FormData {
  cvr: string;
  companyName: string;
  addressStreet: string;
  addressNumber: string;
  postCode: string;
  city: string;
}

type Step = "cvr" | "details";

export default function GoogleCvrOnboardingPage() {
  const { t } = useT();
  useDocumentTitle(t("Company details"));
  const router = useRouter();
  const { user, isLoading: authLoading, unreachable, refreshUser, signOut } = useAuth();
  const { lookupCvr, isLoading: cvrLoading } = useCvr();

  const [step, setStep] = useState<Step>("cvr");
  const [formData, setFormData] = useState<FormData>({
    cvr: "",
    companyName: "",
    addressStreet: "",
    addressNumber: "",
    postCode: "",
    city: "",
  });
  const [cvrData, setCvrData] = useState<CvrLookupResult | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || (unreachable && !user)) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    // Google sign-in returns here for everyone; StarPay staff have no company to register.
    if (user.cvr || user.role === "admin") {
      router.replace(startPage(user));
    }
  }, [user, authLoading, unreachable, router]);

  const handleCvrLookup = useCallback(
    async (explicitCvr?: string) => {
      setSubmitError(null);
      const cvr = (explicitCvr ?? formData.cvr).trim();

      if (!/^\d{8}$/.test(cvr)) {
        setErrors({ cvr: t("Please enter a valid 8-digit CVR number.") });
        return;
      }

      if (cvr === "00000000") {
        if (user?.email) {
          try {
            const wl = await api.whitelist.check(user.email);
            if (!wl.data.isWhitelisted) {
              setErrors({
                cvr: t("Your Google email ({email}) is not approved for signup without a CVR. Enter a Danish 8-digit CVR, or ask StarPay to approve your business.", { email: user.email }),
              });
              return;
            }
          } catch {
            // Let backend enforce if check fails transiently
          }
        }
        setCvrData(null);
        setErrors({});
        setFormData({
          cvr: "00000000",
          companyName: user?.name || "",
          addressStreet: "",
          addressNumber: "",
          postCode: "",
          city: "",
        });
        setStep("details");
        return;
      }

      setErrors({});
      try {
        const data = await lookupCvr(cvr);

        if (data.isActive === false || data.status === "Deactive") {
          setErrors({
            cvr: t("This business ({companyName}) is marked as DEACTIVE in the Erhvervsstyrelsen Virk registry. Accounts cannot be opened for dissolved businesses.", { companyName: data.companyName }),
          });
          return;
        }

        try {
          const checkResult = await api.auth.checkCvrRegistered(cvr);
          if (checkResult?.data?.alreadyRegistered) {
            setErrors({
              cvr: t("CVR {cvr} ({companyName}) is already registered with another StarPay account. Each company can only have one account.", { cvr, companyName: data.companyName }),
            });
            return;
          }
        } catch {
          // non-blocking
        }

        setCvrData(data);
        setFormData({
          cvr: data.cvr,
          companyName: data.companyName || "",
          addressStreet: data.addressStreet || "",
          addressNumber: data.addressNumber || "",
          postCode: data.postCode || "",
          city: data.city || "",
        });
        setStep("details");
      } catch (err: unknown) {
        setErrors({
          cvr: getErrorMessage(err, t("No company found for this CVR number. Please check and try again.")),
        });
      }
    },
    [formData.cvr, lookupCvr, user, t]
  );

  const validateDetails = (): boolean => {
    const newErrors: Partial<Record<keyof FormData, string>> = {};
    const isCrypto = formData.cvr === "00000000";

    if (!isCrypto) {
      if (!formData.companyName.trim()) newErrors.companyName = t("Company name is required");
      if (!formData.addressStreet.trim()) newErrors.addressStreet = t("Street address is required");
      if (!formData.postCode.trim()) newErrors.postCode = t("Postal code is required");
      if (!formData.city.trim()) newErrors.city = t("City is required");
    } else if (!formData.companyName.trim()) {
      newErrors.companyName = t("Merchant / company name is required");
    }
    const termsOk = acceptedTerms;
    setTermsError(termsOk ? null : t("Please accept the Terms of Service and Privacy Policy."));

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0 && termsOk;
  };

  const handleSubmit = async () => {
    if (!validateDetails()) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      await api.merchant.completeGoogleOnboarding({
        cvr: formData.cvr,
        companyName: formData.companyName.trim() || undefined,
        addressStreet: formData.addressStreet.trim() || undefined,
        addressNumber: formData.addressNumber.trim() || undefined,
        postCode: formData.postCode.trim() || undefined,
        city: formData.city.trim() || undefined,
        acceptedTerms: true,
      });

      await refreshUser();
      router.push("/dashboard");
    } catch (err: unknown) {
      setSubmitError(getErrorMessage(err, t("Failed to link CVR. Please try again.")));
    } finally {
      setIsSubmitting(false);
    }
  };

  const isCrypto = formData.cvr === "00000000";
  const isLoading = authLoading || cvrLoading || isSubmitting;

  if (unreachable && !user && !authLoading) return <ConnectionProblem />;

  if (authLoading || (user && (user.cvr || user.role === "admin"))) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-screen bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      <AuthShowcaseRail />

      <div className="flex-1 flex flex-col justify-between px-4 py-6 sm:px-8 lg:px-12 overflow-y-auto">
        <div className="mx-auto w-full max-w-xl flex items-center justify-between pb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-foreground-muted hover:text-foreground transition-colors"
          >
            <span className="lg:hidden flex h-7 w-7 items-center justify-center rounded-lg bg-accent text-white font-bold text-xs">
              ★
            </span>
            <span>{t("← Back to StarPay")}</span>
          </Link>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </div>

        <div className="mx-auto w-full max-w-xl my-auto space-y-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              {t("Link your Danish CVR Number")}
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-foreground-muted">
              {t("Signed in with Google as")} <span className="font-semibold text-foreground">{user?.email}</span>{t(". Link your CVR to activate your merchant portal.")}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
            {submitError && (
              <div
                className="mb-5 rounded-xl border border-error/30 bg-error-subtle p-4 text-xs sm:text-sm text-error-foreground font-medium"
                role="alert"
              >
                {submitError}
              </div>
            )}

            {step === "cvr" && (
              <div className="space-y-5">
                <div>
                  <h2 className="text-base font-bold text-foreground">{t("Step 1: Verify Danish CVR")}</h2>
                  <p className="mt-1 text-xs sm:text-sm text-foreground-muted">
                    {t("Enter your 8-digit CVR to retrieve official Erhvervsstyrelsen Virk records.")}
                  </p>
                </div>

                <div>
                  <label htmlFor="cvr" className="block text-xs font-bold text-foreground mb-1.5">
                    {t("CVR Number")} <span className="text-error">*</span>
                  </label>
                  <div className="flex gap-2.5">
                    <input
                      id="cvr"
                      type="text"
                      inputMode="numeric"
                      maxLength={8}
                      value={formData.cvr}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, "").slice(0, 8);
                        setFormData((prev) => ({ ...prev, cvr: val }));
                        setErrors({});
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleCvrLookup();
                      }}
                      disabled={isLoading}
                      placeholder="e.g. 37990485"
                      className="flex-1 px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm font-mono tracking-widest"
                    />
                    <button
                      type="button"
                      onClick={() => handleCvrLookup()}
                      disabled={isLoading || formData.cvr.length !== 8}
                      className="px-5 py-3 rounded-xl bg-accent text-white text-xs sm:text-sm font-bold hover:bg-accent/90 transition-all disabled:opacity-50"
                    >
                      {cvrLoading ? t("Verifying...") : t("Verify →")}
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-foreground-muted">
                    <span>{t("Approved international merchant?")}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({ ...prev, cvr: "00000000" }));
                        handleCvrLookup("00000000");
                      }}
                      className="rounded-md border border-border bg-background-subtle px-2 py-0.5 font-mono text-foreground hover:border-accent"
                    >
                      {t("Use 00000000 (no Danish CVR)")}
                    </button>
                  </div>

                  {errors.cvr && (
                    <p className="mt-2 text-xs text-error font-medium" role="alert">
                      {errors.cvr}
                    </p>
                  )}
                </div>
              </div>
            )}

            {step === "details" && (
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
                  <button
                    type="button"
                    onClick={() => {
                      setStep("cvr");
                      setCvrData(null);
                      setErrors({});
                    }}
                    className="text-xs font-semibold text-foreground-muted hover:text-foreground"
                  >
                    {t("← Change CVR")}
                  </button>
                  <span className="font-mono text-xs font-bold text-success-foreground bg-success-subtle px-2.5 py-0.5 rounded-full">
                    {isCrypto ? t("No Danish CVR (00000000)") : t("CVR {cvr} Verified", { cvr: formData.cvr })}
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label htmlFor="companyName" className="block text-xs font-bold text-foreground mb-1">
                      {isCrypto ? t("Merchant / Company Name *") : t("Legal Company Name *")}
                    </label>
                    <input
                      id="companyName"
                      type="text"
                      value={formData.companyName}
                      onChange={(e) => setFormData((prev) => ({ ...prev, companyName: e.target.value }))}
                      disabled={isLoading || (!isCrypto && Boolean(cvrData?.companyName))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm text-foreground disabled:opacity-70"
                    />
                    {errors.companyName && <p className="mt-1 text-xs text-error">{errors.companyName}</p>}
                  </div>

                  {!isCrypto && (
                    <>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2">
                          <label htmlFor="addressStreet" className="block text-xs font-bold text-foreground mb-1">
                            {t("Street *")}
                          </label>
                          <input
                            id="addressStreet"
                            type="text"
                            value={formData.addressStreet}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, addressStreet: e.target.value }))
                            }
                            disabled={isLoading || Boolean(cvrData?.addressStreet)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm text-foreground disabled:opacity-70"
                          />
                          {errors.addressStreet && (
                            <p className="mt-1 text-xs text-error">{errors.addressStreet}</p>
                          )}
                        </div>
                        <div>
                          <label htmlFor="addressNumber" className="block text-xs font-bold text-foreground mb-1">
                            {t("Number")}
                          </label>
                          <input
                            id="addressNumber"
                            type="text"
                            value={formData.addressNumber}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, addressNumber: e.target.value }))
                            }
                            disabled={isLoading || Boolean(cvrData?.addressNumber)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm text-foreground disabled:opacity-70"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label htmlFor="postCode" className="block text-xs font-bold text-foreground mb-1">
                            {t("Post Code *")}
                          </label>
                          <input
                            id="postCode"
                            type="text"
                            value={formData.postCode}
                            onChange={(e) => setFormData((prev) => ({ ...prev, postCode: e.target.value }))}
                            disabled={isLoading || Boolean(cvrData?.postCode)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm font-mono text-foreground disabled:opacity-70"
                          />
                          {errors.postCode && <p className="mt-1 text-xs text-error">{errors.postCode}</p>}
                        </div>
                        <div className="col-span-2">
                          <label htmlFor="city" className="block text-xs font-bold text-foreground mb-1">
                            {t("City *")}
                          </label>
                          <input
                            id="city"
                            type="text"
                            value={formData.city}
                            onChange={(e) => setFormData((prev) => ({ ...prev, city: e.target.value }))}
                            disabled={isLoading || Boolean(cvrData?.city)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm text-foreground disabled:opacity-70"
                          />
                          {errors.city && <p className="mt-1 text-xs text-error">{errors.city}</p>}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div>
                  <label className="flex items-start gap-2.5 text-xs text-foreground-muted cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-accent shrink-0"
                    />
                    <span>
                      {t("I agree to StarPay")} <strong className="text-foreground">{t("Terms of Service")}</strong> {t("and")}{" "}
                      <strong className="text-foreground">{t("Privacy Policy")}</strong> {t("under Danish GDPR compliance.")}
                    </span>
                  </label>
                  {termsError && <p className="mt-1 text-xs text-error font-medium">{termsError}</p>}
                </div>

                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isLoading}
                  className="w-full flex h-12 items-center justify-center rounded-xl bg-accent px-6 text-sm font-bold text-white shadow-sm hover:bg-accent/90 transition-all disabled:opacity-50"
                >
                  {isSubmitting ? t("Linking CVR...") : t("Link CVR & Activate Account →")}
                </button>
              </div>
            )}
          </div>

          <div className="text-center text-xs text-foreground-muted">
            {t("Wrong Google account?")}{" "}
            <button
              type="button"
              onClick={async () => {
                try {
                  await signOut();
                } finally {
                  router.push("/login");
                }
              }}
              className="text-error font-semibold hover:underline"
            >
              {t("Sign out and switch account")}
            </button>
          </div>
        </div>

        <div className="h-4" />
      </div>
    </div>
  );
}
