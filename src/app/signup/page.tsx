"use client";

import React, { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import CvrLookup from "@/components/signup/CvrLookup";
import CompanyDetails from "@/components/signup/CompanyDetails";
import OtpInput from "@/components/signup/OtpInput";
import SocialLoginButtons from "@/components/signup/SocialLoginButtons";
import StepsIndicator from "@/components/signup/StepsIndicator";
import PasswordInput from "@/components/ui/PasswordInput";
import { CvrLookupResult, MerchantSignupRequest } from "@/types/api";
import { useAuth, useOtp, useCvr } from "@/hooks";
import { ApiError } from "@/lib/api";

const SIGNUP_STEPS = [
  { id: "cvr", label: "CVR Lookup", description: "Verify your Danish company" },
  { id: "details", label: "Details", description: "Confirm company information" },
  { id: "credentials", label: "Credentials", description: "Create your account" },
  { id: "verify", label: "Verify", description: "Email verification" },
] as const;

type StepId = (typeof SIGNUP_STEPS)[number]["id"];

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
  const router = useRouter();
  const { signUp, signIn, refreshUser, checkCryptoWhitelist, isLoading: authLoading } = useAuth();
  const { lookupCvr } = useCvr();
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

  const [currentStep, setCurrentStep] = useState<StepId>("cvr");
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [cvrData, setCvrData] = useState<CvrLookupResult | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [whitelistChecked, setWhitelistChecked] = useState(false);

  const handleFieldChange = useCallback((field: keyof FormData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  }, []);

  const handleCvrLookup = useCallback((data: CvrLookupResult | null) => {
    setCvrData(data);
    if (data) {
      setFormData((prev) => ({
        ...prev,
        cvr: data.cvr,
        companyName: data.companyName || prev.companyName,
        addressStreet: data.addressStreet || prev.addressStreet,
        addressNumber: data.addressNumber || prev.addressNumber,
        postCode: data.postCode || prev.postCode,
        city: data.city || prev.city,
      }));
      if (data.isCryptoOnly) {
        setWhitelistChecked(false);
      }
      setErrors((prev) => {
        const next = { ...prev };
        delete next.cvr;
        return next;
      });
    } else {
      setCvrData(null);
    }
  }, []);

  const validateStep = (step: StepId): boolean => {
    const newErrors: Partial<Record<keyof FormData, string>> = {};

    switch (step) {
      case "cvr":
        if (!formData.cvr || formData.cvr.length !== 8) {
          newErrors.cvr = "Please enter a valid 8-digit CVR number";
        }
        break;
      case "details":
        if (!cvrData?.isCryptoOnly) {
          if (!formData.companyName.trim()) newErrors.companyName = "Company name is required";
          if (!formData.addressStreet.trim()) newErrors.addressStreet = "Street address is required";
          if (!formData.postCode.trim()) newErrors.postCode = "Postal code is required";
          if (!formData.city.trim()) newErrors.city = "City is required";
        } else {
          if (!formData.companyName.trim()) newErrors.companyName = "Merchant name is required";
        }
        break;
      case "credentials":
        if (!formData.name.trim()) newErrors.name = "Contact name is required";
        if (!formData.email.trim()) newErrors.email = "Email is required";
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) newErrors.email = "Invalid email format";
        if (!formData.password) newErrors.password = "Password is required";
        else if (formData.password.length < 8) newErrors.password = "Password must be at least 8 characters";
        if (formData.password !== formData.confirmPassword) newErrors.confirmPassword = "Passwords do not match";
        break;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = async () => {
    // Special handling for CVR verification step
    if (currentStep === "cvr") {
      if (!formData.cvr || formData.cvr.length !== 8) {
        setErrors({ cvr: "Please enter a valid 8-digit Danish CVR number." });
        return;
      }

      // If not yet looked up or CVR was modified
      let currentCvrData = cvrData;
      if (!currentCvrData || currentCvrData.cvr !== formData.cvr) {
        try {
          const fetchedCvrData = await lookupCvr(formData.cvr);
          if (!fetchedCvrData) return;
          currentCvrData = fetchedCvrData;
          setCvrData(fetchedCvrData);
          setFormData((prev) => ({
            ...prev,
            cvr: fetchedCvrData.cvr,
            companyName: fetchedCvrData.companyName || prev.companyName,
            addressStreet: fetchedCvrData.addressStreet || prev.addressStreet,
            addressNumber: fetchedCvrData.addressNumber || prev.addressNumber,
            postCode: fetchedCvrData.postCode || prev.postCode,
            city: fetchedCvrData.city || prev.city,
          }));
        } catch (err: any) {
          setErrors({ cvr: err?.message || "No company found for this CVR number. Please check and try again." });
          return;
        }
      }

      if (!currentCvrData) {
        return;
      }

      // Check if the business is active or deactive
      if (currentCvrData.isActive === false || currentCvrData.status === "Deactive") {
        setErrors({
          cvr: `This business (${currentCvrData.companyName}) is marked as DEACTIVE (${currentCvrData.statusCode || "Dissolved"}) in Erhvervsstyrelsen Virk registry. Merchant accounts cannot be opened for dissolved businesses.`,
        });
        return;
      }

      // Check if this CVR is already registered (backend pre-check)
      try {
        const { api } = await import("@/lib/api");
        const checkResult = await api.auth.checkCvrRegistered(currentCvrData.cvr);
        if (checkResult?.data?.alreadyRegistered) {
          setErrors({
            cvr: `CVR ${currentCvrData.cvr} (${currentCvrData.companyName}) is already registered with a StarPay merchant account. Each company can only have one account. Please sign in instead.`,
          });
          return;
        }
      } catch {
        // Non-blocking — backend will enforce at submit time
      }

      // Clear CVR errors and proceed
      setErrors((prev) => {
        const next = { ...prev };
        delete next.cvr;
        return next;
      });
      setCurrentStep("details");
      return;
    }

    if (!validateStep(currentStep)) return;

    if (currentStep === "details" && cvrData?.isCryptoOnly && !whitelistChecked && formData.email) {
      try {
        const result = await checkCryptoWhitelist(formData.email);
        if (!result.isWhitelisted) {
          setErrors({ email: "This email is not whitelisted for crypto-only registration." });
          return;
        }
        setWhitelistChecked(true);
      } catch {
        return;
      }
    }

    const nextIndex = SIGNUP_STEPS.findIndex((s) => s.id === currentStep) + 1;
    if (nextIndex < SIGNUP_STEPS.length) {
      setCurrentStep(SIGNUP_STEPS[nextIndex].id);
    }
  };

  const handleBack = () => {
    const prevIndex = SIGNUP_STEPS.findIndex((s) => s.id === currentStep) - 1;
    if (prevIndex >= 0) {
      setCurrentStep(SIGNUP_STEPS[prevIndex].id);
    }
  };

  const handleSubmit = async () => {
    if (!validateStep("credentials")) return;

    if (cvrData?.isCryptoOnly && !whitelistChecked && formData.email) {
      try {
        const result = await checkCryptoWhitelist(formData.email);
        if (!result.isWhitelisted) {
          setErrors({ email: "This email is not whitelisted for crypto-only registration." });
          return;
        }
        setWhitelistChecked(true);
      } catch (err: any) {
        setSubmitError(err?.message || "Failed to verify crypto whitelist status.");
        return;
      }
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const { confirmPassword: _, ...signupData } = formData;
      await signUp(signupData as MerchantSignupRequest);

      startResendTimer();
      setCurrentStep("verify");
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Registration failed. Please try again.";
      setSubmitError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (otp: string) => {
    clearOtpError();
    setSubmitError(null);
    try {
      await verifyOtp(formData.email, otp);
      try {
        await signIn(formData.email, formData.password);
      } catch {
        await refreshUser();
      }
      router.push("/dashboard");
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : "Verification failed. Please check the code and try again.";
      setSubmitError(msg);
    }
  };

  const handleResendOtp = async () => {
    clearOtpError();
    setSubmitError(null);
    try {
      await sendOtp(formData.email, "email-verification");
      startResendTimer();
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Failed to resend code.";
      setSubmitError(msg);
    }
  };

  const stepConfig = {
    cvr: { canGoBack: false, showNext: true },
    details: { canGoBack: true, showNext: true },
    credentials: { canGoBack: true, showNext: true },
    verify: { canGoBack: false, showNext: false },
  };

  const config = stepConfig[currentStep];
  const isLoading = authLoading || otpLoading || isSubmitting;

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12 bg-background relative overflow-hidden">
      {/* Subtle modern background glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-accent/5 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-2xl relative z-10">
        {/* Brand Header */}
        <div className="text-center mb-8">
          <Link href="/" className="inline-flex items-center gap-2.5 mb-5 group">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-white font-bold text-lg shadow-md transition-transform group-hover:scale-105">
              ★
            </div>
            <span className="text-2xl font-extrabold tracking-tight text-foreground">StarPay</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            Create your merchant account
          </h1>
          <p className="mt-2 text-sm text-foreground-muted">
            Instant Danish CVR verification, authorized crypto onboarding & automated payout configuration
          </p>
        </div>

        {/* Step Indicator */}
        <div className="mb-8">
          <StepsIndicator steps={SIGNUP_STEPS} currentStep={currentStep} />
        </div>

        {/* Main Card */}
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm">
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

          {/* Step 1: CVR */}
          {currentStep === "cvr" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-foreground">Step 1: Danish CVR Verification</h2>
                <p className="mt-1 text-sm text-foreground-muted">
                  Enter your 8-digit Danish CVR number to automatically fetch official company details from Erhvervsstyrelsen Virk.
                </p>
              </div>

              <CvrLookup
                initialCvr={formData.cvr}
                onLookup={handleCvrLookup}
                onCvrChange={(cvr) => setFormData((prev) => ({ ...prev, cvr }))}
                onContinue={handleNext}
                disabled={isLoading}
                validationError={errors.cvr}
              />

              {/* Fast Track Option with Google */}
              <div className="pt-2">
                <SocialLoginButtons isLoading={isLoading} actionLabel="Fast-track signup" />
              </div>
            </div>
          )}

          {/* Step 2: Details */}
          {currentStep === "details" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-foreground">Step 2: Company Details</h2>
                <p className="mt-1 text-sm text-foreground-muted">
                  Review and confirm the business details registered with Erhvervsstyrelsen.
                </p>
              </div>
              <CompanyDetails
                cvrData={cvrData}
                formData={formData}
                onChange={handleFieldChange}
                errors={errors}
                isCryptoOnly={cvrData?.isCryptoOnly ?? false}
                disabled={isLoading}
              />
            </div>
          )}

          {/* Step 3: Credentials */}
          {currentStep === "credentials" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-foreground">Step 3: Account Credentials</h2>
                <p className="mt-1 text-sm text-foreground-muted">
                  Set up your merchant login credentials and authorized contact name.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-foreground mb-1.5">
                    Authorized Contact Person <span className="text-error">*</span>
                  </label>
                  <input
                    id="name"
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                    disabled={isLoading}
                    placeholder="e.g. Anders Møller"
                    className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm transition-all"
                    aria-invalid={errors.name ? "true" : "false"}
                  />
                  {errors.name && <p className="mt-1.5 text-xs text-error font-medium" role="alert">{errors.name}</p>}
                </div>

                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-foreground mb-1.5">
                    Official Business Email <span className="text-error">*</span>
                  </label>
                  <input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                    disabled={isLoading}
                    placeholder="anders@nordicpay.dk"
                    className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 text-sm transition-all"
                    aria-invalid={errors.email ? "true" : "false"}
                  />
                  {errors.email && <p className="mt-1.5 text-xs text-error font-medium" role="alert">{errors.email}</p>}
                </div>

                <PasswordInput
                  id="password"
                  label="Password"
                  value={formData.password}
                  onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
                  disabled={isLoading}
                  placeholder="Min 8 characters"
                  showStrength={true}
                  error={errors.password}
                  autoComplete="new-password"
                />

                <PasswordInput
                  id="confirmPassword"
                  label="Confirm Password"
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                  disabled={isLoading}
                  placeholder="Re-type your password"
                  error={errors.confirmPassword}
                  autoComplete="new-password"
                />
              </div>

              {/* Or link with Google */}
              <div className="pt-2">
                <SocialLoginButtons variant="compact" isLoading={isLoading} actionLabel="Connect" />
              </div>
            </div>
          )}

          {/* Step 4: OTP Verification */}
          {currentStep === "verify" && (
            <div className="space-y-6">
              <div className="text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/10 text-accent">
                  <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </div>
                <h2 className="text-xl font-bold text-foreground">Step 4: Verify Email Address</h2>
                <p className="mt-1 text-sm text-foreground-muted">
                  We sent a 6-digit verification code to <span className="font-semibold text-foreground">{formData.email}</span>
                </p>
              </div>

              <OtpInput
                onVerify={handleVerifyOtp}
                onResend={handleResendOtp}
                canResend={canResend}
                resendCountdown={resendCountdown}
                isLoading={isLoading}
                error={otpError}
                email={formData.email}
              />
            </div>
          )}

          {/* Navigation Controls */}
          {currentStep !== "verify" && (
            <div className="mt-8 flex items-center justify-between pt-6 border-t border-border">
              <button
                type="button"
                onClick={handleBack}
                disabled={isLoading || !config.canGoBack}
                className="text-sm font-semibold text-foreground-muted hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed transition-colors py-2 px-3 rounded-lg"
              >
                ← Back
              </button>

              <button
                type="button"
                onClick={currentStep === "credentials" ? handleSubmit : handleNext}
                disabled={isLoading}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-accent px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-accent/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    <span>{currentStep === "credentials" ? "Creating account..." : "Verifying..."}</span>
                  </>
                ) : currentStep === "credentials" ? (
                  "Create Merchant Account"
                ) : (
                  "Continue →"
                )}
              </button>
            </div>
          )}

          {/* Footer note */}
          <p className="mt-6 text-center text-xs sm:text-sm text-foreground-muted border-t border-border pt-4">
            Already have an account?{" "}
            <Link href="/login" className="text-accent font-semibold hover:underline">
              Sign in to Portal
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
