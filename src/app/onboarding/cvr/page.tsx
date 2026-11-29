"use client";

import React, { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth, useCvr } from "@/hooks";
import { CvrLookupResult } from "@/types/api";
import { api, ApiError } from "@/lib/api";

interface FormData {
  cvr: string;
  companyName: string;
  addressStreet: string;
  addressNumber: string;
  postCode: string;
  city: string;
}

type Step = "cvr" | "details" | "submitting";

export default function GoogleCvrOnboardingPage() {
  const router = useRouter();
  const { user, isLoading: authLoading, refreshUser, signOut } = useAuth();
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

  // Redirect away if the user already has a CVR or is not signed in
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (user.cvr) {
      // Already onboarded — go to dashboard
      router.replace("/dashboard");
    }
  }, [user, authLoading, router]);

  const handleCvrLookup = useCallback(async () => {
    setSubmitError(null);
    const cvr = formData.cvr.trim();

    if (!/^\d{8}$/.test(cvr)) {
      setErrors({ cvr: "Please enter a valid 8-digit CVR number." });
      return;
    }

    // Crypto bypass — no Virk lookup needed
    if (cvr === "00000000") {
      setCvrData(null);
      setErrors({});
      setStep("details");
      return;
    }

    setErrors({});
    try {
      const data = await lookupCvr(cvr);

      if (data.isActive === false || data.status === "Deactive") {
        setErrors({
          cvr: `This business (${data.companyName}) is marked as DEACTIVE in the Erhvervsstyrelsen Virk registry. Accounts cannot be opened for dissolved businesses.`,
        });
        return;
      }

      // Pre-check: is CVR already taken?
      try {
        const checkResult = await api.auth.checkCvrRegistered(cvr);
        if (checkResult?.data?.alreadyRegistered) {
          setErrors({
            cvr: `CVR ${cvr} (${data.companyName}) is already registered with another StarPay account. Each company can only have one account. Please sign in with that account or contact support.`,
          });
          return;
        }
      } catch {
        // non-blocking — backend will enforce at submit
      }

      setCvrData(data);
      setFormData((prev) => ({
        ...prev,
        cvr: data.cvr,
        companyName: data.companyName || prev.companyName,
        addressStreet: data.addressStreet || prev.addressStreet,
        addressNumber: data.addressNumber || prev.addressNumber,
        postCode: data.postCode || prev.postCode,
        city: data.city || prev.city,
      }));
      setStep("details");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "No company found for this CVR number. Please check and try again.";
      setErrors({ cvr: message });
    }
  }, [formData.cvr, lookupCvr]);

  const validateDetails = (): boolean => {
    const newErrors: Partial<Record<keyof FormData, string>> = {};
    const isCrypto = formData.cvr === "00000000";

    if (!isCrypto) {
      if (!formData.companyName.trim()) newErrors.companyName = "Company name is required";
      if (!formData.addressStreet.trim()) newErrors.addressStreet = "Street address is required";
      if (!formData.postCode.trim()) newErrors.postCode = "Postal code is required";
      if (!formData.city.trim()) newErrors.city = "City is required";
    } else {
      if (!formData.companyName.trim()) newErrors.companyName = "Merchant / company name is required";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateDetails()) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      await api.merchant.completeGoogleOnboarding({
        cvr: formData.cvr,
        companyName: formData.companyName,
        addressStreet: formData.addressStreet,
        addressNumber: formData.addressNumber,
        postCode: formData.postCode,
        city: formData.city,
      });

      // Refresh user so CVR is reflected in context
      await refreshUser();
      router.push("/dashboard");
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Failed to link CVR. Please try again.";
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isCrypto = formData.cvr === "00000000";
  const isLoading = authLoading || cvrLoading || isSubmitting;

  if (authLoading || (user && user.cvr)) {
    return (
      <div className="flex flex-1 items-center justify-center min-h-[60vh]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12 bg-background relative overflow-hidden">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-accent/5 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-xl relative z-10">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2.5 mb-5 group">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-white font-bold text-lg shadow-md transition-transform group-hover:scale-105">
              ★
            </div>
            <span className="text-2xl font-extrabold tracking-tight text-foreground">StarPay</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Link your Danish CVR Number
          </h1>
          <p className="mt-2 text-sm text-foreground-muted">
            You signed in with Google as{" "}
            <span className="font-semibold text-foreground">{user?.email}</span>. <br />
            A CVR number is required to activate your merchant account.
          </p>
        </div>

        {/* Info banner */}
        <div className="mb-6 rounded-xl border border-accent/30 bg-accent/5 p-4 flex items-start gap-3 text-sm">
          <span className="text-accent text-lg shrink-0">ℹ️</span>
          <p className="text-foreground-muted leading-relaxed">
            StarPay requires all merchants to have a valid{" "}
            <strong className="text-foreground">Danish CVR number</strong> (or crypto bypass{" "}
            <code className="font-mono text-xs font-bold">00000000</code> for whitelisted international merchants).
            This cannot be skipped.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
          {/* Error banner */}
          {submitError && (
            <div
              className="mb-6 rounded-xl border border-error/30 bg-error-subtle p-4 text-sm text-error-foreground flex items-center gap-2.5"
              role="alert"
            >
              <svg className="h-5 w-5 shrink-0 text-error" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span className="font-medium text-xs sm:text-sm">{submitError}</span>
            </div>
          )}

          {/* Step 1 — CVR input */}
          {step === "cvr" && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-foreground">Step 1: Enter CVR Number</h2>
                <p className="mt-1 text-sm text-foreground-muted">
                  Enter your 8-digit Danish CVR number. We'll verify it instantly with Erhvervsstyrelsen Virk.
                </p>
              </div>

              <div>
                <label htmlFor="cvr" className="block text-sm font-medium text-foreground mb-1.5">
                  CVR Number <span className="text-error">*</span>
                </label>
                <div className="flex gap-3">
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
                    onKeyDown={(e) => { if (e.key === "Enter") handleCvrLookup(); }}
                    disabled={isLoading}
                    placeholder="e.g. 12345678"
                    className="flex-1 px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm font-mono tracking-widest transition-all"
                    aria-invalid={errors.cvr ? "true" : "false"}
                  />
                  <button
                    type="button"
                    onClick={handleCvrLookup}
                    disabled={isLoading || formData.cvr.length !== 8}
                    className="px-5 py-3 rounded-xl bg-accent text-white text-sm font-semibold hover:bg-accent/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-sm"
                  >
                    {cvrLoading ? (
                      <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                    ) : (
                      "Verify →"
                    )}
                  </button>
                </div>
                {errors.cvr && (
                  <p className="mt-2 text-xs text-error font-medium" role="alert">{errors.cvr}</p>
                )}
                <p className="mt-2 text-xs text-foreground-muted">
                  International crypto merchant?{" "}
                  <button
                    type="button"
                    className="text-accent font-semibold hover:underline"
                    onClick={() => {
                      setFormData((prev) => ({ ...prev, cvr: "00000000" }));
                      setErrors({});
                      setCvrData(null);
                      setStep("details");
                    }}
                  >
                    Use bypass CVR 00000000
                  </button>
                </p>
              </div>
            </div>
          )}

          {/* Step 2 — Company details */}
          {step === "details" && (
            <div className="space-y-5">
              <div className="flex items-center gap-2 pb-3 border-b border-border">
                <button
                  type="button"
                  onClick={() => { setStep("cvr"); setCvrData(null); setErrors({}); }}
                  className="text-xs text-foreground-muted hover:text-foreground transition-colors"
                >
                  ← Back
                </button>
                <div className="flex-1">
                  <h2 className="text-lg font-bold text-foreground">Step 2: Confirm Company Details</h2>
                  {!isCrypto && cvrData && (
                    <p className="text-xs text-foreground-muted mt-0.5">
                      CVR <span className="font-mono font-bold">{formData.cvr}</span> verified —{" "}
                      <span className="text-success-foreground font-semibold">✓ Active</span>
                    </p>
                  )}
                  {isCrypto && (
                    <p className="text-xs text-foreground-muted mt-0.5">
                      Crypto bypass <span className="font-mono font-bold">00000000</span> — whitelist will be verified on save.
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="companyName" className="block text-sm font-medium text-foreground mb-1.5">
                    {isCrypto ? "Merchant / Company Name" : "Legal Company Name"}{" "}
                    <span className="text-error">*</span>
                  </label>
                  <input
                    id="companyName"
                    type="text"
                    value={formData.companyName}
                    onChange={(e) => setFormData((prev) => ({ ...prev, companyName: e.target.value }))}
                    disabled={isLoading || (!isCrypto && !!cvrData?.companyName)}
                    placeholder="e.g. Nordic Payments ApS"
                    className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm transition-all"
                    aria-invalid={errors.companyName ? "true" : "false"}
                  />
                  {errors.companyName && (
                    <p className="mt-1.5 text-xs text-error font-medium" role="alert">{errors.companyName}</p>
                  )}
                </div>

                {!isCrypto && (
                  <>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="col-span-2">
                        <label htmlFor="addressStreet" className="block text-sm font-medium text-foreground mb-1.5">
                          Street <span className="text-error">*</span>
                        </label>
                        <input
                          id="addressStreet"
                          type="text"
                          value={formData.addressStreet}
                          onChange={(e) => setFormData((prev) => ({ ...prev, addressStreet: e.target.value }))}
                          disabled={isLoading || !!cvrData?.addressStreet}
                          placeholder="e.g. Østergade"
                          className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm transition-all"
                        />
                        {errors.addressStreet && (
                          <p className="mt-1.5 text-xs text-error font-medium">{errors.addressStreet}</p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="addressNumber" className="block text-sm font-medium text-foreground mb-1.5">
                          No.
                        </label>
                        <input
                          id="addressNumber"
                          type="text"
                          value={formData.addressNumber}
                          onChange={(e) => setFormData((prev) => ({ ...prev, addressNumber: e.target.value }))}
                          disabled={isLoading || !!cvrData?.addressNumber}
                          placeholder="12A"
                          className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm transition-all"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="postCode" className="block text-sm font-medium text-foreground mb-1.5">
                          Postal Code <span className="text-error">*</span>
                        </label>
                        <input
                          id="postCode"
                          type="text"
                          value={formData.postCode}
                          onChange={(e) => setFormData((prev) => ({ ...prev, postCode: e.target.value }))}
                          disabled={isLoading || !!cvrData?.postCode}
                          placeholder="1100"
                          className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm transition-all"
                        />
                        {errors.postCode && (
                          <p className="mt-1.5 text-xs text-error font-medium">{errors.postCode}</p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="city" className="block text-sm font-medium text-foreground mb-1.5">
                          City <span className="text-error">*</span>
                        </label>
                        <input
                          id="city"
                          type="text"
                          value={formData.city}
                          onChange={(e) => setFormData((prev) => ({ ...prev, city: e.target.value }))}
                          disabled={isLoading || !!cvrData?.city}
                          placeholder="Copenhagen"
                          className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm transition-all"
                        />
                        {errors.city && (
                          <p className="mt-1.5 text-xs text-error font-medium">{errors.city}</p>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={isLoading}
                className="w-full flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-6 text-sm font-semibold text-white shadow-sm hover:bg-accent/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span>Linking CVR to your account...</span>
                  </>
                ) : (
                  "Link CVR & Activate Account →"
                )}
              </button>
            </div>
          )}
        </div>

        <div className="mt-6 text-center text-xs text-foreground-muted space-y-2">
          <p>
            Need help?{" "}
            <a href="mailto:support@starpay.dk" className="text-accent font-semibold hover:underline">
              Contact StarPay support
            </a>
          </p>
          <p>
            Wrong Google account?{" "}
            <button
              type="button"
              onClick={async () => {
                await signOut();
                router.push("/login");
              }}
              className="text-error font-medium hover:underline"
            >
              Sign out &amp; switch account
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

