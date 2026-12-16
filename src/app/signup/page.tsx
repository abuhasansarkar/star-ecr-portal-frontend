"use client";

import React, { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AuthShowcaseRail from "@/components/signup/AuthShowcaseRail";
import OtpInput from "@/components/signup/OtpInput";
import CvrOwnershipStep from "@/components/auth/CvrOwnershipStep";
import SocialLoginButtons from "@/components/signup/SocialLoginButtons";
import PasswordInput from "@/components/ui/PasswordInput";
import ThemeToggle from "@/components/ThemeToggle";
import { CvrLookupResult, MerchantSignupRequest } from "@/types/api";
import { useAuth, useOtp, useCvr } from "@/hooks";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/utils/format";

import { LanguageToggle, useT } from "@/i18n";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
interface FormData {
  email: string;
  password: string;
  confirmPassword: string;
  name: string;
  cvr: string;
  companyName: string;
  addressStreet: string;
  addressNumber: string;
  postCode: string;
  city: string;
}

const initialFormData: FormData = {
  email: "",
  password: "",
  confirmPassword: "",
  name: "",
  cvr: "",
  companyName: "",
  addressStreet: "",
  addressNumber: "",
  postCode: "",
  city: "",
};

export default function SignupPage() {
  const { t } = useT();
  useDocumentTitle(t("Create account"));
  const router = useRouter();
  const { signUp, signIn, refreshUser, checkCryptoWhitelist, isLoading: authLoading } = useAuth();
  const { lookupCvr, isLoading: cvrLoading } = useCvr();
  const {
    sendOtp,
    verifyOtp,
    isLoading: otpLoading,
    error: otpError,
    canResend,
    resendCountdown,
    startResendTimer,
    clearError: clearOtpError,
  } = useOtp();

  const [step, setStep] = useState<"form" | "verify" | "company">("form");
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [cvrData, setCvrData] = useState<CvrLookupResult | null>(null);
  const [cvrAlreadyRegistered, setCvrAlreadyRegistered] = useState(false);
  const [autoPopulatedFromCvr, setAutoPopulatedFromCvr] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [whitelistStatus, setWhitelistStatus] = useState<"idle" | "checking" | "approved" | "denied">("idle");
  const [errors, setErrors] = useState<Partial<Record<keyof FormData | "terms", string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // The sign-up already sent in, so going back to correct a detail replaces it instead of being refused.
  const [submitted, setSubmitted] = useState<{ email: string; password: string; cvr: string } | null>(null);

  const isCrypto = formData.cvr === "00000000" || Boolean(cvrData?.isCryptoOnly);
  const isDeactiveCvr = Boolean(cvrData && (cvrData.isActive === false || cvrData.status === "Deactive"));

  const runCvrLookup = useCallback(
    async (rawCvr: string): Promise<CvrLookupResult | null> => {
      const clean = rawCvr.replace(/\D/g, "").slice(0, 8);
      if (clean.length !== 8) {
        setErrors((prev) => ({ ...prev, cvr: t("Please enter a valid 8-digit Danish CVR number.") }));
        return null;
      }

      setSubmitError(null);
      setCvrAlreadyRegistered(false);
      setErrors((prev) => {
        const next = { ...prev };
        delete next.cvr;
        return next;
      });

      try {
        const data = await lookupCvr(clean);
        setCvrData(data);

        if (data.isCryptoOnly) {
          setAutoPopulatedFromCvr(false);
          setWhitelistStatus("idle");
          setFormData((prev) => ({
            ...prev,
            cvr: data.cvr,
            companyName: "",
            addressStreet: "",
            addressNumber: "",
            postCode: "",
            city: "",
          }));
          return data;
        }

        const isDeactive = data.isActive === false || data.status === "Deactive";
        if (isDeactive) {
          setAutoPopulatedFromCvr(false);
          setErrors((prev) => ({
            ...prev,
            cvr: t("This business ({companyName}) is marked DEACTIVE ({statusCode}) in Erhvervsstyrelsen Virk registry.", { companyName: data.companyName, statusCode: data.statusCode || "Dissolved" }),
          }));
          return data;
        }

        setAutoPopulatedFromCvr(true);
        setFormData((prev) => ({
          ...prev,
          cvr: data.cvr,
          companyName: data.companyName || "",
          addressStreet: data.addressStreet || "",
          addressNumber: data.addressNumber || "",
          postCode: data.postCode || "",
          city: data.city || "",
        }));

        // Immediately pre-check duplicate CVR registration
        try {
          const checkRes = await api.auth.checkCvrRegistered(data.cvr);
          if (checkRes?.data?.alreadyRegistered && submitted?.cvr !== data.cvr) {
            setCvrAlreadyRegistered(true);
            setErrors((prev) => ({
              ...prev,
              cvr: t("CVR {cvr} ({companyName}) is already registered. Each company can have one account.", { cvr: data.cvr, companyName: data.companyName }),
            }));
          }
        } catch {
          // Non-blocking — backend enforces at submit time
        }

        return data;
      } catch (err: unknown) {
        setCvrData(null);
        setAutoPopulatedFromCvr(false);
        setErrors((prev) => ({
          ...prev,
          cvr: getErrorMessage(err, t("No company found for this CVR number. Please check and try again.")),
        }));
        return null;
      }
    },
    [lookupCvr, submitted, t]
  );

  const handleCvrInputChange = (rawValue: string) => {
    const clean = rawValue.replace(/\D/g, "").slice(0, 8);
    setFormData((prev) => ({ ...prev, cvr: clean }));
    setCvrAlreadyRegistered(false);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.cvr;
      return next;
    });

    if (cvrData && cvrData.cvr !== clean) {
      setCvrData(null);
      setAutoPopulatedFromCvr(false);
      setWhitelistStatus("idle");
    }

    if (clean === "00000000") {
      runCvrLookup("00000000");
    }
  };

  const handleUseCryptoBypass = () => {
    handleCvrInputChange("00000000");
  };

  const handleCheckEmailWhitelist = async (emailToCheck: string) => {
    const cleanEmail = emailToCheck.trim();
    if (!isCrypto || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return;
    setWhitelistStatus("checking");
    try {
      const result = await checkCryptoWhitelist(cleanEmail);
      setWhitelistStatus(result.isWhitelisted ? "approved" : "denied");
      if (!result.isWhitelisted) {
        setErrors((prev) => ({
          ...prev,
          email: t("This email is not approved for signup without a Danish CVR (00000000)."),
        }));
      } else {
        setErrors((prev) => {
          const next = { ...prev };
          delete next.email;
          return next;
        });
      }
    } catch {
      setWhitelistStatus("idle");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    // Ensure CVR was verified before submit
    let activeCvr = cvrData;
    if (!activeCvr || activeCvr.cvr !== formData.cvr) {
      activeCvr = await runCvrLookup(formData.cvr);
      if (!activeCvr) return;
    }

    if (activeCvr.isActive === false || activeCvr.status === "Deactive") {
      setSubmitError(t("Cannot register an inactive or dissolved Danish business."));
      return;
    }

    if (cvrAlreadyRegistered) {
      setSubmitError(t("This CVR number is already linked to an existing StarPay merchant account."));
      return;
    }

    const cryptoMode = activeCvr.isCryptoOnly || formData.cvr === "00000000";
    const newErrors: Partial<Record<keyof FormData | "terms", string>> = {};

    if (!cryptoMode) {
      if (!formData.companyName.trim()) newErrors.companyName = t("Company name is required");
      if (!formData.addressStreet.trim()) newErrors.addressStreet = t("Street address is required");
      if (!formData.postCode.trim()) newErrors.postCode = t("Post code is required");
      if (!formData.city.trim()) newErrors.city = t("City is required");
    } else if (!formData.companyName.trim()) {
      newErrors.companyName = t("Merchant / business name is required");
    }

    if (!formData.name.trim() || formData.name.trim().length < 2) {
      newErrors.name = t("Contact person name must be at least 2 characters");
    }
    if (!formData.email.trim()) {
      newErrors.email = t("Work email is required");
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      newErrors.email = t("Please enter a valid work email address");
    }
    if (!formData.password || formData.password.length < 8) {
      newErrors.password = t("Password must be at least 8 characters");
    }
    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = t("Passwords do not match");
    }
    if (!acceptedTerms) {
      newErrors.terms = t("Please accept the Terms of Service & Merchant Acquiring Agreement.");
    }

    setErrors(newErrors);
    if (Object.keys(newErrors).length > 0) return;

    if (cryptoMode) {
      try {
        const wl = await checkCryptoWhitelist(formData.email.trim());
        if (!wl.isWhitelisted) {
          setWhitelistStatus("denied");
          setErrors({
            email: t("This email is not approved for signup without a Danish CVR (00000000)."),
          });
          return;
        }
        setWhitelistStatus("approved");
      } catch (err: unknown) {
        setSubmitError(getErrorMessage(err, t("Could not check whether this email is approved.")));
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const payload: MerchantSignupRequest = {
        email: formData.email.trim(),
        password: formData.password,
        name: formData.name.trim(),
        cvr: formData.cvr,
        companyName: formData.companyName.trim() || undefined,
        addressStreet: formData.addressStreet.trim() || undefined,
        addressNumber: formData.addressNumber.trim() || undefined,
        postCode: formData.postCode.trim() || undefined,
        city: formData.city.trim() || undefined,
        acceptedTerms: true,
        ...(submitted ? { replaces: { email: submitted.email, password: submitted.password } } : {}),
      };
      await signUp(payload);
      setSubmitted({ email: payload.email, password: payload.password, cvr: payload.cvr });
      startResendTimer();
      setStep("verify");
    } catch (err: unknown) {
      setSubmitError(getErrorMessage(err, t("Registration failed. Please review your details and try again.")));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (otp: string) => {
    clearOtpError();
    setSubmitError(null);
    try {
      await verifyOtp(formData.email.trim(), otp);
      try {
        await signIn(formData.email.trim(), formData.password);
      } catch {
        await refreshUser();
      }
      // Last step: prove ownership of the CVR with a code sent to the company's Virk email.
      // Approved international merchants (CVR 00000000) have no Virk record and go straight in.
      if (isCrypto) router.push("/dashboard");
      else setStep("company");
    } catch (err: unknown) {
      setSubmitError(getErrorMessage(err, t("Verification failed. Please check the code and try again.")));
    }
  };

  const handleResendOtp = async () => {
    clearOtpError();
    setSubmitError(null);
    try {
      await sendOtp(formData.email.trim(), "email-verification");
      startResendTimer();
    } catch (err: unknown) {
      setSubmitError(getErrorMessage(err, t("Failed to resend verification code.")));
    }
  };

  const isBusy = authLoading || otpLoading || isSubmitting;

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background">
      {/* Left Fintech Rail (Desktop) */}
      <AuthShowcaseRail />

      {/* Right Merchant Signup Panel */}
      <div className="flex-1 flex flex-col justify-between px-4 py-6 sm:px-8 lg:px-12 xl:px-16 overflow-y-auto">
        {/* Top Utility Header */}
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

        {/* Main Card */}
        <div className="mx-auto w-full max-w-xl my-auto">
          <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
            {step === "company" ? (
              <div className="space-y-6">
                <div className="text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-subtle text-accent">
                    <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">
                    {t("Verify your company with Virk")}
                  </h1>
                  <p className="mt-1.5 text-xs sm:text-sm text-foreground-muted">
                    {t("Your email is confirmed. Last step: confirm that you own CVR {cvr}.", { cvr: formData.cvr })}
                  </p>
                </div>
                <CvrOwnershipStep
                  onVerified={() => router.push("/dashboard")}
                  onSkip={() => router.push("/dashboard")}
                />
              </div>
            ) : step === "verify" ? (
              <div className="space-y-6">
                <div className="text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-subtle text-accent">
                    <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-foreground">
                    {t("Verify Your Email Address")}
                  </h1>
                  <p className="mt-1.5 text-xs sm:text-sm text-foreground-muted">
                    {t("Enter the 6-digit verification code to activate your merchant account.")}
                  </p>
                </div>

                {submitError && (
                  <div className="rounded-xl border border-error/40 bg-error-subtle p-3.5 text-xs font-medium text-error-foreground">
                    {submitError}
                  </div>
                )}

                <OtpInput
                  onVerify={handleVerifyOtp}
                  onResend={handleResendOtp}
                  canResend={canResend}
                  resendCountdown={resendCountdown}
                  isLoading={isBusy}
                  error={otpError}
                  email={formData.email}
                />

                <div className="pt-4 border-t border-border text-center">
                  <button
                    type="button"
                    onClick={() => setStep("form")}
                    className="text-xs font-semibold text-foreground-muted hover:text-foreground"
                  >
                    {t("← Return to registration details")}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                      {t("Create your merchant account")}
                    </h1>
                    <p className="mt-1 text-xs sm:text-sm text-foreground-muted">
                      {t("Start accepting card, local and digital payments across Denmark and the Nordics.")}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-border bg-background-subtle px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-foreground-muted">
                    {t("Step 1 of 2")}
                  </span>
                </div>

                {/* Top Google OAuth */}
                <SocialLoginButtons isLoading={isBusy} actionLabel={t("Continue")} />

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                    <span className="bg-card px-3 text-foreground-subtle font-bold">
                      {t("Or continue with CVR")}
                    </span>
                  </div>
                </div>

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-error/40 bg-error-subtle p-3.5 text-xs font-medium text-error-foreground flex items-start gap-2"
                  >
                    <span className="shrink-0">⚠</span>
                    <span>{submitError}</span>
                  </div>
                )}

                {/* CVR Lookup Row */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <label htmlFor="cvr" className="text-xs font-bold text-foreground">
                        {t("CVR Number")} <span className="text-error">*</span>
                      </label>
                      <span className="rounded bg-accent-subtle px-2 py-0.5 text-[10px] font-bold text-accent">
                        {t("DK Tax Registry")}
                      </span>
                    </div>
                    <span className="text-[11px] text-foreground-subtle">{t("Danish 8-digit format")}</span>
                  </div>

                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <input
                        id="cvr"
                        type="text"
                        inputMode="numeric"
                        maxLength={8}
                        value={formData.cvr}
                        onChange={(e) => handleCvrInputChange(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && formData.cvr.length === 8) {
                            e.preventDefault();
                            runCvrLookup(formData.cvr);
                          }
                        }}
                        disabled={isBusy || cvrLoading}
                        placeholder="e.g. 37990485"
                        className={`w-full rounded-xl border bg-background px-4 py-2.5 text-sm font-mono tracking-wider text-foreground placeholder:tracking-normal placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent ${
                          errors.cvr ? "border-error" : "border-border"
                        }`}
                      />
                      {formData.cvr && !cvrLoading && (
                        <button
                          type="button"
                          onClick={() => handleCvrInputChange("")}
                          aria-label={t("Clear CVR")}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-foreground-muted hover:text-foreground"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => runCvrLookup(formData.cvr)}
                      disabled={isBusy || cvrLoading || formData.cvr.length !== 8}
                      className="rounded-xl border border-accent/40 bg-accent-subtle px-4 py-2.5 text-xs font-bold text-accent hover:bg-accent hover:text-white transition-colors disabled:opacity-40 shrink-0"
                    >
                      {cvrLoading ? t("Looking up...") : t("Lookup")}
                    </button>
                  </div>

                  {errors.cvr && (
                    <div className="rounded-xl border border-error/40 bg-error-subtle p-3 text-xs font-medium text-error-foreground space-y-1">
                      <div>{errors.cvr}</div>
                      {cvrAlreadyRegistered && (
                        <div>
                          <Link href="/login" className="font-bold underline">
                            {t("Sign in to your existing account →")}
                          </Link>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Verified Virk Banner */}
                  {cvrData && !isCrypto && !isDeactiveCvr && !cvrAlreadyRegistered && (
                    <div className="rounded-xl border border-success/40 bg-success-subtle px-4 py-3 text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-success-foreground font-bold">
                        <span>{t("✓ Verified via Erhvervsstyrelsen • Status: Active (Aktiv)")}</span>
                      </div>
                      <div className="font-extrabold text-sm text-foreground">{cvrData.companyName}</div>
                      <div className="text-foreground-muted">
                        {[cvrData.addressStreet, cvrData.addressNumber, cvrData.postCode, cvrData.city]
                          .filter(Boolean)
                          .join(" ")}
                      </div>
                    </div>
                  )}

                  {/* Crypto-Only Merchant Banner */}
                  <div
                    className={`rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
                      isCrypto
                        ? "border-warning/50 bg-warning-subtle text-warning-foreground"
                        : "border-accent/25 bg-accent-subtle/50 text-foreground-muted"
                    }`}
                  >
                    <div>
                      <span className="font-bold text-foreground">{t("International merchant without a Danish CVR?")}</span>{" "}
                      {t("Enter CVR")}{" "}
                      <button
                        type="button"
                        onClick={handleUseCryptoBypass}
                        className="rounded bg-card border border-border px-1.5 py-0.5 font-mono font-bold text-foreground hover:border-accent"
                      >
                        00000000
                      </button>{" "}
                      {t("if StarPay has approved your business.")}
                    </div>
                    {isCrypto && (
                      <span className="rounded-full bg-warning/20 px-2 py-0.5 text-[10px] font-bold uppercase text-warning-foreground shrink-0">
                        {t("No-CVR mode")}
                      </span>
                    )}
                  </div>
                </div>

                {/* Auto-Populated Company Fields */}
                <div className="space-y-3 pt-1">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="companyName" className="text-xs font-bold text-foreground">
                        {isCrypto ? t("Merchant / Business Name") : t("Company Name")}{" "}
                        <span className="text-error">*</span>
                      </label>
                      {autoPopulatedFromCvr && !isCrypto && (
                        <span className="text-[11px] font-semibold text-success">
                          {t("⟳ Auto-populated from CVR")}
                        </span>
                      )}
                    </div>
                    <input
                      id="companyName"
                      type="text"
                      value={formData.companyName}
                      onChange={(e) => setFormData((prev) => ({ ...prev, companyName: e.target.value }))}
                      disabled={isBusy}
                      placeholder={isCrypto ? "Nordic Trading AB" : "Nordic Brew Tech ApS"}
                      className={`w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent ${
                        errors.companyName ? "border-error" : "border-border"
                      }`}
                    />
                    {errors.companyName && (
                      <p className="mt-1 text-xs text-error font-medium">{errors.companyName}</p>
                    )}
                  </div>

                  {!isCrypto && (
                    <>
                      <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2">
                          <label htmlFor="addressStreet" className="block text-xs font-bold text-foreground mb-1">
                            {t("Address (Street)")} <span className="text-error">*</span>
                          </label>
                          <input
                            id="addressStreet"
                            type="text"
                            value={formData.addressStreet}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, addressStreet: e.target.value }))
                            }
                            disabled={isBusy}
                            placeholder={t("Vesterbrogade")}
                            className={`w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent ${
                              errors.addressStreet ? "border-error" : "border-border"
                            }`}
                          />
                          {errors.addressStreet && (
                            <p className="mt-1 text-xs text-error font-medium">{errors.addressStreet}</p>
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
                            disabled={isBusy}
                            placeholder="42B"
                            className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <label htmlFor="postCode" className="block text-xs font-bold text-foreground mb-1">
                            {t("Post Code")} <span className="text-error">*</span>
                          </label>
                          <input
                            id="postCode"
                            type="text"
                            value={formData.postCode}
                            onChange={(e) => setFormData((prev) => ({ ...prev, postCode: e.target.value }))}
                            disabled={isBusy}
                            placeholder="1620"
                            className={`w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent ${
                              errors.postCode ? "border-error" : "border-border"
                            }`}
                          />
                          {errors.postCode && (
                            <p className="mt-1 text-xs text-error font-medium">{errors.postCode}</p>
                          )}
                        </div>
                        <div className="col-span-2">
                          <label htmlFor="city" className="block text-xs font-bold text-foreground mb-1">
                            {t("City")} <span className="text-error">*</span>
                          </label>
                          <input
                            id="city"
                            type="text"
                            value={formData.city}
                            onChange={(e) => setFormData((prev) => ({ ...prev, city: e.target.value }))}
                            disabled={isBusy}
                            placeholder={t("København V")}
                            className={`w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent ${
                              errors.city ? "border-error" : "border-border"
                            }`}
                          />
                          {errors.city && (
                            <p className="mt-1 text-xs text-error font-medium">{errors.city}</p>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Contact & Security Credentials */}
                <div className="space-y-3 pt-2 border-t border-border">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-foreground-subtle">
                    {t("Administrator and password")}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="name" className="block text-xs font-bold text-foreground mb-1">
                        {t("Authorized Contact Name")} <span className="text-error">*</span>
                      </label>
                      <input
                        id="name"
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                        disabled={isBusy}
                        placeholder={t("Anders Møller")}
                        className={`w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent ${
                          errors.name ? "border-error" : "border-border"
                        }`}
                      />
                      {errors.name && <p className="mt-1 text-xs text-error font-medium">{errors.name}</p>}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label htmlFor="email" className="text-xs font-bold text-foreground">
                          {t("Work Email")} <span className="text-error">*</span>
                        </label>
                        {whitelistStatus === "approved" && (
                          <span className="text-[10px] font-bold text-success">{t("✓ Whitelisted")}</span>
                        )}
                      </div>
                      <input
                        id="email"
                        type="email"
                        value={formData.email}
                        onChange={(e) => {
                          setFormData((prev) => ({ ...prev, email: e.target.value }));
                          setWhitelistStatus("idle");
                        }}
                        onBlur={(e) => handleCheckEmailWhitelist(e.target.value)}
                        disabled={isBusy}
                        placeholder={t("merchant@company.dk")}
                        className={`w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent ${
                          errors.email ? "border-error" : "border-border"
                        }`}
                      />
                      {errors.email && <p className="mt-1 text-xs text-error font-medium">{errors.email}</p>}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <PasswordInput
                      id="password"
                      label={t("Master Password")}
                      value={formData.password}
                      onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
                      disabled={isBusy}
                      placeholder={t("Min 8 characters")}
                      showStrength
                      error={errors.password}
                      autoComplete="new-password"
                    />

                    <PasswordInput
                      id="confirmPassword"
                      label={t("Confirm Password")}
                      rightLabel={
                        formData.confirmPassword && formData.password === formData.confirmPassword
                          ? t("✓ Passwords match")
                          : undefined
                      }
                      value={formData.confirmPassword}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, confirmPassword: e.target.value }))
                      }
                      disabled={isBusy}
                      placeholder={t("Re-enter password")}
                      error={errors.confirmPassword}
                      autoComplete="new-password"
                    />
                  </div>
                </div>

                {/* Terms Agreement */}
                <div>
                  <label className="flex items-start gap-2.5 text-xs text-foreground-muted cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-accent shrink-0"
                    />
                    <span>
                      {t("I agree to StarPay")} <strong className="text-foreground">{t("Terms of Service")}</strong>,{" "}
                      <strong className="text-foreground">{t("Merchant Acquiring Agreement")}</strong>{t(", and")}{" "}
                      <strong className="text-foreground">{t("Privacy Policy")}</strong> {t("under Danish GDPR compliance.")}
                    </span>
                  </label>
                  {errors.terms && <p className="mt-1 text-xs text-error font-medium">{errors.terms}</p>}
                </div>

                {/* Primary CTA */}
                <button
                  type="submit"
                  disabled={isBusy || cvrLoading || isDeactiveCvr || cvrAlreadyRegistered}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent px-6 text-sm font-bold text-white shadow-sm hover:bg-accent/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? t("Creating Merchant Account...") : t("Create Merchant Account")}
                </button>

                <p className="text-center text-xs text-foreground-muted pt-1">
                  {t("Already have a merchant account?")}{" "}
                  <Link href="/login" className="text-accent font-bold hover:underline">
                    {t("Sign in")}
                  </Link>
                </p>
              </form>
            )}
          </div>
        </div>
        <div className="mx-auto w-full max-w-xl pt-4 pb-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-foreground-subtle">
          <span>{t("Terms of Service")}</span>
          <span>•</span>
          <span>{t("Privacy Policy")}</span>
          <span>•</span>
          <span>{t("Danish Financial Supervision (Finanstilsynet) Notice")}</span>
        </div>
      </div>
    </div>
  );
}
