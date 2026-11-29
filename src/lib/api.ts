import {
  ApiResponse,
  HealthCheckResponse,
  CvrLookupResult,
  CryptoWhitelistCheckResult,
  CryptoWhitelistItem,
  AddWhitelistRequest,
  MerchantSignupRequest,
  OtpType,
  MerchantProfileResponse,
} from "../types/api";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "http://localhost:5000";

export class ApiError extends Error {
  statusCode: number;
  errors?: any[];

  constructor(statusCode: number, message: string, errors?: any[]) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = endpoint.startsWith("http") ? endpoint : `${API_BASE_URL}${endpoint}`;

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (options.body && typeof options.body === "string" && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include", // Required for Better Auth session cookies
  });

  let data: any;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  if (!response.ok) {
    const errorMessage =
      data?.message ||
      data?.error?.message ||
      (typeof data?.error === "string" ? data.error : null) ||
      (typeof data === "string" ? data : `Request failed with status ${response.status}`);
    throw new ApiError(response.status, errorMessage, data?.errors);
  }

  return data as T;
}

export const api = {
  // 1. System & Health
  health: {
    checkRoot: () => request<{ name: string; version: string; status: string; docs: string }>("/"),
    checkHealth: () => request<ApiResponse<HealthCheckResponse>>("/api/v1/health"),
    checkOAuthStatus: () =>
      request<
        ApiResponse<{
          providers: { google: string; github: string };
          envLoaded: { GOOGLE_CLIENT_ID: string; BETTER_AUTH_URL: string; CLIENT_URL: string };
        }>
      >("/api/v1/health/oauth"),
  },

  // 2. Danish CVR Verification (Virk API)
  cvr: {
    lookup: (cvr: string) =>
      request<ApiResponse<CvrLookupResult>>(`/api/v1/cvr/lookup?cvr=${encodeURIComponent(cvr)}`),
    /** Pre-checks if a CVR is already registered before the user completes signup */
    checkRegistered: (cvr: string) =>
      request<ApiResponse<{ alreadyRegistered: boolean; companyName: string | null }>>(
        `/api/v1/auth/check-cvr?cvr=${encodeURIComponent(cvr)}`
      ),
  },

  // 3. Crypto Whitelist Management
  whitelist: {
    check: (email: string) =>
      request<ApiResponse<CryptoWhitelistCheckResult>>(
        `/api/v1/auth/crypto-whitelist/check?email=${encodeURIComponent(email)}`
      ),
    list: () => request<ApiResponse<CryptoWhitelistItem[]>>("/api/v1/auth/crypto-whitelist"),
    add: (data: AddWhitelistRequest) =>
      request<ApiResponse<CryptoWhitelistItem>>("/api/v1/auth/crypto-whitelist", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },

  // 4. Merchant Registration & Onboarding
  merchant: {
    signup: (data: MerchantSignupRequest) =>
      request<ApiResponse<{ user: any; message?: string }>>("/api/v1/auth/signup-merchant", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    /** Attach CVR + company details to a Google OAuth account that has no CVR yet */
    completeGoogleOnboarding: (data: {
      cvr: string;
      companyName?: string;
      addressStreet?: string;
      addressNumber?: string;
      postCode?: string;
      city?: string;
    }) =>
      request<ApiResponse<{ user: any }>>("/api/v1/auth/complete-google-onboarding", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },

  // 5. OTP Verification & Password Management
  otp: {
    send: (email: string, type: OtpType) =>
      request<ApiResponse<{ message: string; otp?: string }>>("/api/v1/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ email, type }),
      }),
    verify: (email: string, otp: string) =>
      request<ApiResponse<{ success: boolean; message: string }>>("/api/v1/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ email, otp }),
      }),
    verifyResetCode: (email: string, otp: string) =>
      request<ApiResponse<{ valid: boolean }>>("/api/v1/auth/otp/verify-reset-code", {
        method: "POST",
        body: JSON.stringify({ email, otp }),
      }),
    resetPasswordWithOtp: (email: string, otp: string, password: string) =>
      request<ApiResponse<{ message: string }>>("/api/v1/auth/password/reset-with-otp", {
        method: "POST",
        body: JSON.stringify({ email, otp, password }),
      }),
  },

  // 6. Merchant Session & Profile
  profile: {
    getMe: () => request<ApiResponse<MerchantProfileResponse>>("/api/v1/auth/me"),
  },

  // 7. Better Auth Native Endpoints
  auth: {
    signIn: (email: string, password: string) =>
      request<{ session?: any; user?: any; token?: string }>("/api/auth/sign-in/email", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      }),
    getSession: () =>
      request<{ session: any; user: any } | null>("/api/auth/get-session"),
    signOut: () =>
      request<{ success: boolean }>("/api/auth/sign-out", {
        method: "POST",
        body: JSON.stringify({}),
      }),
    socialSignIn: (provider: "google" | "github", callbackURL = "/dashboard") =>
      request<{ url: string }>("/api/auth/sign-in/social", {
        method: "POST",
        body: JSON.stringify({ provider, callbackURL }),
      }),
    nativeSendOtp: (email: string, type: string) =>
      request<any>("/api/auth/email-otp/send-verification-otp", {
        method: "POST",
        body: JSON.stringify({ email, type }),
      }),
    nativeVerifyOtp: (email: string, otp: string) =>
      request<any>("/api/auth/email-otp/verify-email", {
        method: "POST",
        body: JSON.stringify({ email, otp }),
      }),
    nativeResetPasswordOtp: (email: string, otp: string, password: string) =>
      request<any>("/api/auth/email-otp/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, otp, password }),
      }),
    /** Check if a CVR is already registered (pre-check at signup Step 1) */
    checkCvrRegistered: (cvr: string) =>
      request<ApiResponse<{ alreadyRegistered: boolean; companyName: string | null }>>(
        `/api/v1/auth/check-cvr?cvr=${encodeURIComponent(cvr)}`
      ),
  },
};

