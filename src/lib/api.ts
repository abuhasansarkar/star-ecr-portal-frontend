import { translateServerMessageDa } from "@/i18n/da/server";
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
  User,
  Session,
  Product,
  MerchantSettings,
  ProductListResponse,
  ProductListParams,
  ProductPayload,
  BulkUpdateOperation,
  ProductPriceHistoryItem,
  ProductSyncDeltaResponse,
  ProductImportDuplicateMode,
  ProductImportErrorMode,
  ProductImportResponse,
  ProductExportParams,
  ProductCategory,
  CategoryProductsResponse,
  TaxRate,
  RevenueAccount,
  RegisterSyncStatus,
  PosRegister,
  Branch,
  PosRole,
  PosStaffAccount,
  StaffAccessLimits,
  PosStaffSession,
  PaymentMethod,
  CashDrawerShift,
  PosTransaction,
  TransactionListResponse,
  ElectronicJournalEvent,
  SaftExportRecord,
  ConfigAuditLog,
  StaffLoginResult,
  AuditLogFilters,
  AuditLogFacets,
  OutboundSyncItem,
  JournalVerifyResult,
  CashRegisterReport,
  ZReportListResponse,
  ZReportVerifyResult,
  ReceiptEmailResult,
  CvrCodeSendResult,
  CvrCodeVerifyResult,
  UnverifiedMerchant,
  PairingCode,
  PendingPairingCode,
  PairedDevice,
  PaymentConfig,
  PaymentIntent,
  InventoryItem,
  InventoryListResponse,
  StockMovement,
  StockMovementListResponse,
  AppNotification,
  NotificationListResponse,
  Customer,
  CustomerDetail,
  CustomerListResponse,
  LoyaltyLedgerEntry,
  LoyaltySettings,
  BillingInterval,
  BillingOverview,
  PlanCode,
  Subscription,
  SalesAnalyticsReport,
  SalesGroupBy,
  VatReport,
  TeamOverview,
  TeamRole,
  CreatedInvitation,
  InvitationLookup,
  EconomicMapping,
  EconomicOptions,
  EconomicOverview,
  AccountingInventoryDay,
  AccountingSendResult,
  AccountingZReportList,
  AccountingZReportTab,
  BookkeepingSettingsInput,
  DineroMapping,
  DineroOptions,
  DineroOverview,
} from "../types/api";
import type {
  SkatAuditCategory,
  SkatAuditLog,
  SkatJournalEvent,
  SkatList,
  SkatListParams,
  SkatTransaction,
  SkatTransactionDetail,
  SkatVerifyResult,
  SkatZReport,
} from "../types/skat-api";
import { buildQueryString } from "../utils/format";

const ENV_API_URL = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");

if (!ENV_API_URL && process.env.NODE_ENV === "production" && typeof window !== "undefined") {
  // A production build without an API URL would silently talk to the visitor's own localhost.
  console.error("[StarPay] NEXT_PUBLIC_API_URL is not set; API calls will fail. Set it at build time.");
}

const CONFIGURED_API_URL = ENV_API_URL || "http://localhost:5000";

/** Default per-request timeout. Uploads/exports pass a longer one. */
const DEFAULT_TIMEOUT_MS = 30_000;
/** Exports can cover years of sales. */
const DOWNLOAD_TIMEOUT_MS = 180_000;

const TIMEOUT_MESSAGE = "The server took too long to respond. Please try again.";
const UNREACHABLE_MESSAGE = "StarPay cannot be reached. Check your internet connection and try again.";

/** Fired on window whenever an authenticated API call returns 401, so the app can drop a dead session. */
export const SESSION_EXPIRED_EVENT = "starpay:session-expired";

/** Endpoints where a 401 is an expected answer (wrong password, no session yet) rather than an expired session. */
const AUTH_PROBE_PATTERNS = [/^\/api\/auth\//, /^\/api\/v1\/auth\/(me|otp|password|signup-merchant)/];

function isAuthProbe(endpoint: string): boolean {
  return AUTH_PROBE_PATTERNS.some((re) => re.test(endpoint));
}

/** Random idempotency key for POS sales so a retried submit never records the sale twice. */
export function createClientTransactionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getApiBaseUrl(): string {
  if (typeof window === "undefined") {
    return CONFIGURED_API_URL;
  }
  try {
    const configured = new URL(CONFIGURED_API_URL);
    const currentHost = window.location.hostname;
    const isLoopbackConfigured =
      configured.hostname === "localhost" || configured.hostname === "127.0.0.1";
    const isBrowserHostDifferent = Boolean(currentHost) && currentHost !== configured.hostname;
    if (isLoopbackConfigured && isBrowserHostDifferent) {
      return `${configured.protocol}//${currentHost}:${configured.port || "5000"}`;
    }
  } catch {
    // Keep configured URL
  }
  return CONFIGURED_API_URL;
}

export const API_BASE_URL = CONFIGURED_API_URL;

/** The portal's language is Danish (set by LanguageProvider on <html lang>). */
const portalIsDanish = () => typeof document !== "undefined" && document.documentElement.lang === "da";

/** Shows the API's common English error messages in Danish when the portal is in Danish. */
function localizeServerMessage(message: string): string {
  return portalIsDanish() ? translateServerMessageDa(message) : message;
}

/** Validation details look like "body.password: <message>": translate the message part. */
function localizeServerErrors(errors: unknown[] | undefined): unknown[] | undefined {
  if (!errors || !portalIsDanish()) return errors;
  return errors.map((e) => {
    if (typeof e !== "string") return e;
    const i = e.indexOf(": ");
    return i > 0 ? `${e.slice(0, i)}: ${translateServerMessageDa(e.slice(i + 2))}` : translateServerMessageDa(e);
  });
}

export class ApiError extends Error {
  statusCode: number;
  errors?: unknown[];

  constructor(statusCode: number, message: string, errors?: unknown[]) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

export async function request<T>(
  endpoint: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, ...fetchOptions } = options;
  options = fetchOptions;
  const baseUrl = getApiBaseUrl();
  const url = endpoint.startsWith("http") ? endpoint : `${baseUrl}${endpoint}`;
  const method = (options.method || "GET").toUpperCase();

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (options.body && typeof options.body === "string" && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const executeFetch = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        ...options,
        headers,
        signal: options.signal ?? controller.signal,
        credentials: "include", // Required for Better Auth session cookies
      });
    } catch (err) {
      if (controller.signal.aborted && !options.signal?.aborted) {
        throw new ApiError(0, localizeServerMessage(TIMEOUT_MESSAGE));
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  };

  let response: Response;
  try {
    response = await executeFetch();
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;
    if (method === "GET") {
      await new Promise((r) => setTimeout(r, 250));
      try {
        response = await executeFetch();
      } catch (retryErr) {
        if (retryErr instanceof ApiError) throw retryErr;
        throw new ApiError(0, localizeServerMessage(UNREACHABLE_MESSAGE));
      }
    } else {
      throw new ApiError(0, localizeServerMessage(UNREACHABLE_MESSAGE));
    }
  }

  let data: unknown = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json().catch(() => null);
  } else {
    data = await response.text().catch(() => "");
  }

  if (!response.ok) {
    const parsed =
      typeof data === "object" && data !== null
        ? (data as {
            message?: string;
            error?: { message?: string } | string;
            errors?: unknown[];
          })
        : null;
    const errorMessage =
      parsed?.message ||
      (typeof parsed?.error === "object" && parsed.error !== null ? parsed.error.message : null) ||
      (typeof parsed?.error === "string" ? parsed.error : null) ||
      (typeof data === "string" && data ? data : `Request failed with status ${response.status}`);
    if (response.status === 401 && typeof window !== "undefined" && !isAuthProbe(endpoint)) {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    }
    throw new ApiError(response.status, localizeServerMessage(errorMessage), localizeServerErrors(parsed?.errors));
  }

  return data as T;
}

export async function downloadFileFromApi(endpoint: string, fallbackFilename: string): Promise<void> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  let response: Response;
  let blob: Blob;
  try {
    response = await fetch(`${getApiBaseUrl()}${endpoint}`, { method: "GET", credentials: "include", signal: controller.signal });
    if (!response.ok) {
      const errBody = await response.json().catch(() => null);
      if (response.status === 401) window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
      const msg = errBody && typeof errBody.message === "string" ? errBody.message : `Request failed with status ${response.status}`;
      throw new ApiError(response.status, localizeServerMessage(msg), localizeServerErrors(errBody?.errors));
    }
    blob = await response.blob();
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(0, localizeServerMessage(controller.signal.aborted ? TIMEOUT_MESSAGE : UNREACHABLE_MESSAGE));
  } finally {
    clearTimeout(timer);
  }
  const disposition = response.headers.get("content-disposition") || "";
  const filenameMatch = disposition.match(/filename="?([^";]+)"?/i);
  const filename = filenameMatch?.[1] || fallbackFilename;

  const url = window.URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Some browsers start reading the file after click() returns.
  setTimeout(() => window.URL.revokeObjectURL(url), 10_000);
}

/**
 * What e-conomic and Dinero share: settings, closed periods, stock days, corrections and the Bilag. `slug` is the
 * path of the bookkeeping system. Dinero, `confirmUnknown`: the person has looked in Dinero and an earlier attempt
 * whose arrival is uncertain is not there.
 */
function bookkeeping<Overview>(slug: "e-conomic" | "dinero") {
  const base = `/api/v1/accounting/${slug}`;
  const post = <T>(path: string, body?: unknown) =>
    request<ApiResponse<T>>(`${base}${path}`, { method: "POST", ...(body === undefined ? {} : { body: JSON.stringify(body) }), timeoutMs: 120_000 });
  return {
    saveSettings: (settings: BookkeepingSettingsInput) =>
      request<ApiResponse<Overview>>(`${base}/settings`, { method: "PUT", body: JSON.stringify(settings) }),
    /** The day of the sales is in a closed period: book on `entryDate` instead. */
    resolvePeriod: (id: string, entryDate: string) => post<AccountingSendResult>(`/z-reports/${id}/resolve-period`, { entryDate }),
    inventoryDays: () => request<ApiResponse<{ enabled: boolean; items: AccountingInventoryDay[] }>>(`${base}/inventory-days`),
    sendInventoryDay: (date: string, confirmUnknown = false) => post<AccountingSendResult>(`/inventory-days/${date}/send`, confirmUnknown ? { confirmUnknown: true } : undefined),
    resolveDayPeriod: (date: string, entryDate: string) => post<AccountingSendResult>(`/inventory-days/${date}/resolve-period`, { entryDate }),
    /** A booked voucher: cancelled by a reversal, after which the source can be sent again. */
    reverse: (deliveryId: string, reason: string, confirmUnknown = false) =>
      post<AccountingSendResult>(`/deliveries/${deliveryId}/reverse`, confirmUnknown ? { reason, confirmUnknown: true } : { reason }),
    /** A draft voucher: deleted in the bookkeeping system and sent again with today's accounts. */
    deleteDraft: (deliveryId: string, reason: string) =>
      post<{ deleted: boolean; resent: AccountingSendResult | null; error: string | null }>(`/deliveries/${deliveryId}/delete-draft`, { reason }),
    /** The Bilag PDF: as attached to the voucher, or a preview before sending. */
    downloadZReportBilag: (id: string, zNumber: number) => downloadFileFromApi(`${base}/z-reports/${id}/bilag`, `bilag-z${zNumber}.pdf`),
    downloadDayBilag: (date: string) => downloadFileFromApi(`${base}/inventory-days/${date}/bilag`, `bilag-lager-${date}.pdf`),
    downloadDeliveryBilag: (deliveryId: string, reference: string) => downloadFileFromApi(`${base}/deliveries/${deliveryId}/bilag`, `${reference}.pdf`),
  };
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
    update: (id: number | string, data: { isActive?: boolean; merchantName?: string; notes?: string; country?: string; registrationNumber?: string }) =>
      request<ApiResponse<CryptoWhitelistItem>>(`/api/v1/auth/crypto-whitelist/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    remove: (id: number | string) =>
      request<ApiResponse<{ deleted: boolean; id: number }>>(`/api/v1/auth/crypto-whitelist/${id}`, {
        method: "DELETE",
      }),
  },

  // 4. Merchant Registration & Onboarding
  merchant: {
    signup: (data: MerchantSignupRequest) =>
      request<ApiResponse<{ user: User; message?: string }>>("/api/v1/auth/signup-merchant", {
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
      acceptedTerms: true;
    }) =>
      request<ApiResponse<{ user: User }>>("/api/v1/auth/complete-google-onboarding", {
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
    updateMe: (data: { name?: string; mobileNo?: string; countryCode?: string }) =>
      request<ApiResponse<{ user: User }>>("/api/v1/auth/me", {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
  },

  // 7. Better Auth Native Endpoints
  auth: {
    /** With 2FA enabled the response is { twoFactorRedirect: true } and no session until a code is verified. */
    signIn: (email: string, password: string) =>
      request<{ session?: Session; user?: User; token?: string; twoFactorRedirect?: boolean; twoFactorMethods?: string[] }>(
        "/api/auth/sign-in/email",
        {
          method: "POST",
          body: JSON.stringify({ email, password }),
        }
      ),
    /** Second sign-in step, or confirming a freshly enabled authenticator app. */
    verifyTotp: (code: string, trustDevice = false) =>
      request<{ token?: string; user?: User }>("/api/auth/two-factor/verify-totp", {
        method: "POST",
        body: JSON.stringify({ code, trustDevice }),
      }),
    verifyBackupCode: (code: string, trustDevice = false) =>
      request<{ token?: string; user?: User }>("/api/auth/two-factor/verify-backup-code", {
        method: "POST",
        body: JSON.stringify({ code, trustDevice }),
      }),
    /** Starts authenticator setup: returns the otpauth URI and one-time backup codes. */
    enableTwoFactor: (password?: string) =>
      request<{ method: "totp"; totpURI: string; backupCodes: string[] }>("/api/auth/two-factor/enable", {
        method: "POST",
        body: JSON.stringify(password ? { password } : {}),
      }),
    disableTwoFactor: (password?: string) =>
      request<{ status: boolean }>("/api/auth/two-factor/disable", {
        method: "POST",
        body: JSON.stringify(password ? { password } : {}),
      }),
    generateBackupCodes: (password?: string) =>
      request<{ status: boolean; backupCodes: string[] }>("/api/auth/two-factor/generate-backup-codes", {
        method: "POST",
        body: JSON.stringify(password ? { password } : {}),
      }),
    getSession: () =>
      request<{ session: Session; user: User } | null>("/api/auth/get-session"),
    signOut: () =>
      request<{ success: boolean }>("/api/auth/sign-out", {
        method: "POST",
        body: JSON.stringify({}),
      }),
    /** errorCallbackURL: where a failed sign-in lands (with ?error=<code>); must be a portal URL. */
    socialSignIn: (provider: "google" | "github", callbackURL = "/dashboard", errorCallbackURL?: string) =>
      request<{ url: string }>("/api/auth/sign-in/social", {
        method: "POST",
        body: JSON.stringify(errorCallbackURL ? { provider, callbackURL, errorCallbackURL } : { provider, callbackURL }),
      }),
    nativeSendOtp: (email: string, type: string) =>
      request<unknown>("/api/auth/email-otp/send-verification-otp", {
        method: "POST",
        body: JSON.stringify({ email, type }),
      }),
    nativeVerifyOtp: (email: string, otp: string) =>
      request<unknown>("/api/auth/email-otp/verify-email", {
        method: "POST",
        body: JSON.stringify({ email, otp }),
      }),
    nativeResetPasswordOtp: (email: string, otp: string, password: string) =>
      request<unknown>("/api/auth/email-otp/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, otp, password }),
      }),
    /** Check if a CVR is already registered (pre-check at signup Step 1) */
    checkCvrRegistered: (cvr: string) =>
      request<ApiResponse<{ alreadyRegistered: boolean; companyName: string | null }>>(
        `/api/v1/auth/check-cvr?cvr=${encodeURIComponent(cvr)}`
      ),
  },

  // 8. Quick Catalog & Products
  products: {
    list: (params: ProductListParams = {}) =>
      request<ApiResponse<ProductListResponse>>(
        `/api/v1/products${buildQueryString(params as Record<string, string | number | boolean | undefined | null>)}`
      ),
    get: (id: string) => request<ApiResponse<Product>>(`/api/v1/products/${id}`),
    priceHistory: (id: string) =>
      request<ApiResponse<ProductPriceHistoryItem[]>>(`/api/v1/products/${id}/price-history`),
    /** Replace the products sold automatically with this one (same quantity, own receipt line). */
    setLinks: (id: string, linkedProductIds: string[]) =>
      request<ApiResponse<Product>>(`/api/v1/products/${id}/links`, {
        method: "PUT",
        body: JSON.stringify({ linkedProductIds }),
      }),
    create: (data: ProductPayload) =>
      request<ApiResponse<Product>>("/api/v1/products", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (id: string, data: Partial<ProductPayload>) =>
      request<ApiResponse<Product>>(`/api/v1/products/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    bulkUpdate: (productIds: string[], operation: BulkUpdateOperation) =>
      request<ApiResponse<{ updatedCount: number; updatedIds: string[] }>>("/api/v1/products/bulk-update", {
        method: "POST",
        body: JSON.stringify({ productIds, operation }),
      }),
    undo: () =>
      request<ApiResponse<{ revertedLogId: number; revertedAction: string; affectedIds: string[] }>>(
        "/api/v1/products/undo",
        { method: "POST", body: JSON.stringify({}) }
      ),
    // No remove(): products are never deleted, only deactivated (isActive: false).
    syncDelta: (sinceVersion = 0, limit = 200) =>
      request<ApiResponse<ProductSyncDeltaResponse>>(
        `/api/v1/products/sync${buildQueryString({ sinceVersion, limit })}`
      ),
    seedDemo: () =>
      request<ApiResponse<Record<string, unknown>>>("/api/v1/products/seed-demo", {
        method: "POST",
        body: JSON.stringify({}),
      }),
    importFile: (
      file: File,
      options: {
        dryRun: boolean;
        duplicateMode: ProductImportDuplicateMode;
        errorMode: ProductImportErrorMode;
        autoCreateCategories: boolean;
        defaultCategoryId?: string;
      }
    ) => {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("dryRun", String(options.dryRun));
      formData.append("duplicateMode", options.duplicateMode);
      formData.append("errorMode", options.errorMode);
      formData.append("autoCreateCategories", String(options.autoCreateCategories));
      if (options.defaultCategoryId) {
        formData.append("defaultCategoryId", options.defaultCategoryId);
      }
      return request<ApiResponse<ProductImportResponse>>("/api/v1/products/import", {
        method: "POST",
        body: formData,
        timeoutMs: 120_000,
      });
    },
    downloadImportTemplate: (format: "csv" | "xlsx" = "xlsx") =>
      downloadFileFromApi(
        `/api/v1/products/import/template?format=${encodeURIComponent(format)}`,
        `starpay-products-template.${format}`
      ),
    exportFile: (params: ProductExportParams = {}) => {
      const { ids, ...rest } = params;
      const queryObj: Record<string, string | number | boolean | undefined | null> = {
        ...(rest as Record<string, string | number | boolean | undefined | null>),
        ...(ids && ids.length > 0 ? { ids: ids.join(",") } : {}),
      };
      const format = params.format || "xlsx";
      return downloadFileFromApi(
        `/api/v1/products/export${buildQueryString(queryObj)}`,
        `starpay-products.${format}`
      );
    },
  },

  // 9. Categories & Multi-Product Batching
  categories: {
    list: (params: { includeProducts?: boolean; includeInactive?: boolean } = {}) =>
      request<ApiResponse<ProductCategory[]>>(
        `/api/v1/categories${buildQueryString(params as Record<string, string | number | boolean | undefined | null>)}`
      ),
    create: (data: {
      branchId?: string | null;
      categoryCode?: string | null;
      name: string;
      icon?: string;
      sequence?: number;
      isActive?: boolean;
    }) =>
      request<ApiResponse<ProductCategory>>("/api/v1/categories", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (
      id: string,
      data: Partial<{
        branchId: string | null;
        categoryCode: string | null;
        name: string;
        icon: string | null;
        sequence: number;
        isActive: boolean;
      }>
    ) =>
      request<ApiResponse<ProductCategory>>(`/api/v1/categories/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    remove: (id: string) =>
      request<ApiResponse<{ deleted: boolean; archived?: boolean; id: string }>>(`/api/v1/categories/${id}`, {
        method: "DELETE",
      }),
    listProducts: (categoryId: string, includeInactive = false) =>
      request<ApiResponse<CategoryProductsResponse>>(
        `/api/v1/categories/${categoryId}/products?includeInactive=${includeInactive ? "true" : "false"}`
      ),
    batchCreateProducts: (categoryId: string, products: Omit<ProductPayload, "categoryId">[]) =>
      request<ApiResponse<Product[]>>(`/api/v1/categories/${categoryId}/products`, {
        method: "POST",
        body: JSON.stringify({ products }),
      }),
  },

  // 10. Taxes (Moms) & Revenue Accounts
  taxes: {
    list: () => request<ApiResponse<TaxRate[]>>("/api/v1/taxes"),
    create: (data: {
      name: string;
      code?: string;
      rate: number | string;
      validFrom?: string | null;
      validTo?: string | null;
      isDefault?: boolean;
      isActive?: boolean;
    }) =>
      request<ApiResponse<TaxRate>>("/api/v1/taxes", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    /** Create-only: after creation only the default flag and active status can change. */
    update: (id: string, data: Partial<{ isDefault: boolean; isActive: boolean }>) =>
      request<ApiResponse<TaxRate>>(`/api/v1/taxes/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
  },

  revenueAccounts: {
    list: () => request<ApiResponse<RevenueAccount[]>>("/api/v1/revenue-accounts"),
    create: (data: { code: string; name: string; isDefault?: boolean; isActive?: boolean }) =>
      request<ApiResponse<RevenueAccount>>("/api/v1/revenue-accounts", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    /** Create-only: after creation only the default flag and active status can change. */
    update: (id: string, data: Partial<{ isDefault: boolean; isActive: boolean }>) =>
      request<ApiResponse<RevenueAccount>>(`/api/v1/revenue-accounts/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
  },

  // 11. POS Registers & Sync Health
  registers: {
    syncStatus: () => request<ApiResponse<RegisterSyncStatus>>("/api/v1/registers/sync-status"),
    heartbeat: (data: {
      branchId?: string | null;
      terminalId: string;
      name?: string;
      serialNumber?: string | null;
      model?: string | null;
      saftVersion?: string;
      status?: "online" | "offline" | "syncing";
      lastSyncedVersion?: number;
      pendingQueueCount?: number;
    }) =>
      request<ApiResponse<PosRegister>>("/api/v1/registers/heartbeat", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (
      id: string,
      data: Partial<{
        name: string;
        branchId: string | null;
        status: "online" | "offline" | "syncing";
        model: string | null;
        serialNumber: string | null;
      }>
    ) =>
      request<ApiResponse<PosRegister>>(`/api/v1/registers/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    remove: (id: string) =>
      request<ApiResponse<{ deleted: boolean; id: string }>>(`/api/v1/registers/${id}`, {
        method: "DELETE",
      }),
  },

  // 12. Branches
  branches: {
    list: () => request<ApiResponse<Branch[]>>("/api/v1/branches"),
    create: (data: {
      name: string;
      addressStreet?: string;
      addressPostal?: string;
      addressCity?: string;
      phone?: string;
      timeZone?: string;
      active?: boolean;
    }) =>
      request<ApiResponse<Branch>>("/api/v1/branches", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (
      id: string,
      data: Partial<{
        name: string;
        addressStreet: string | null;
        addressPostal: string | null;
        addressCity: string | null;
        phone: string | null;
        timeZone: string;
        active: boolean;
      }>
    ) =>
      request<ApiResponse<Branch>>(`/api/v1/branches/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    remove: (id: string) =>
      request<ApiResponse<{ deleted: boolean; id: string }>>(`/api/v1/branches/${id}`, {
        method: "DELETE",
      }),
  },

  // 13. POS Roles, Staff Accounts & Sessions
  staff: {
    listRoles: () => request<ApiResponse<PosRole[]>>("/api/v1/staff/roles"),
    createRole: (data: { name: string; permissionsBlob?: string }) =>
      request<ApiResponse<PosRole>>("/api/v1/staff/roles", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    updateRole: (id: string, data: Partial<{ name: string; permissionsBlob: string }>) =>
      request<ApiResponse<PosRole>>(`/api/v1/staff/roles/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    list: () => request<ApiResponse<PosStaffAccount[]>>("/api/v1/staff"),
    create: (data: {
      branchId?: string | null;
      roleId?: string | null;
      username: string;
      firstName?: string | null;
      lastName?: string | null;
      password: string;
      active?: boolean;
    } & StaffAccessLimits) =>
      request<ApiResponse<PosStaffAccount>>("/api/v1/staff", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (
      id: string,
      data: Partial<{
        branchId: string | null;
        roleId: string | null;
        username: string;
        firstName: string | null;
        lastName: string | null;
        password: string;
        active: boolean;
      }> &
        StaffAccessLimits
    ) =>
      request<ApiResponse<PosStaffAccount>>(`/api/v1/staff/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    listSessions: (activeOnly = false) =>
      request<ApiResponse<PosStaffSession[]>>(
        `/api/v1/staff/sessions${activeOnly ? "?activeOnly=true" : ""}`
      ),
    loginSession: (data: { username: string; password: string; deviceId?: string | null }) =>
      request<ApiResponse<StaffLoginResult>>(
        "/api/v1/staff/sessions/login",
        { method: "POST", body: JSON.stringify(data) }
      ),
    logoutSession: (sessionId: string) =>
      request<ApiResponse<PosStaffSession>>("/api/v1/staff/sessions/logout", {
        method: "POST",
        body: JSON.stringify({ sessionId }),
      }),
  },

  // 14. Payment Methods & Cash Drawer Shifts
  paymentMethods: {
    list: () => request<ApiResponse<PaymentMethod[]>>("/api/v1/payment-methods"),
    create: (data: { code: string; description: string; isDigital?: boolean; isActive?: boolean }) =>
      request<ApiResponse<PaymentMethod>>("/api/v1/payment-methods", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (
      id: string,
      data: Partial<{ code: string; description: string; isDigital: boolean; isActive: boolean }>
    ) =>
      request<ApiResponse<PaymentMethod>>(`/api/v1/payment-methods/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
  },

  shifts: {
    list: () => request<ApiResponse<CashDrawerShift[]>>("/api/v1/shifts"),
    open: (data: {
      branchId?: string | null;
      staffUserId?: string | null;
      deviceId?: string | null;
      openingFloat?: number | string;
    }) =>
      request<ApiResponse<CashDrawerShift>>("/api/v1/shifts/open", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    close: (shiftId: string, closingCashCounted: number | string) =>
      request<ApiResponse<CashDrawerShift>>(`/api/v1/shifts/${shiftId}/close`, {
        method: "POST",
        body: JSON.stringify({ closingCashCounted }),
      }),
  },

  // 15. POS Transactions & Refunds
  transactions: {
    list: (
      params: {
        branchId?: string;
        status?: "completed" | "partially_refunded" | "refunded" | "voided";
        isTraining?: "true" | "false";
        from?: string;
        to?: string;
        page?: number;
        limit?: number;
      } = {}
    ) =>
      request<ApiResponse<TransactionListResponse>>(
        `/api/v1/transactions${buildQueryString(params as Record<string, string | number | boolean | undefined | null>)}`
      ),
    get: (id: string) => request<ApiResponse<PosTransaction>>(`/api/v1/transactions/${id}`),
    create: (data: {
      branchId?: string | null;
      deviceId?: string | null;
      staffUserId?: string | null;
      shiftId?: string | null;
      staffSessionId?: string | null;
      customerReference?: string | null;
      /** Loyalty customer: earns points on live sales. */
      customerId?: string | null;
      isTraining?: boolean;
      /** Idempotency key (8-64 chars). Re-sending the same key returns the original sale. */
      clientTransactionId?: string;
      lines: {
        productId?: string | null;
        productCode?: string;
        productName?: string;
        quantity: number;
        unitPrice?: number | string;
        isTaxInclusive?: boolean;
        vatRate?: number | string;
        discount?: number | string;
      }[];
      payments: {
        paymentMethodId?: string | null;
        paymentMethodCode?: string;
        amount: number | string;
        currency?: string;
        externalReference?: string | null;
        /** Approved card payment from api.payments.createIntent (method defaults to CARD). */
        paymentIntentId?: string;
      }[];
    }) =>
      request<ApiResponse<PosTransaction>>("/api/v1/transactions", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    refund: (
      id: string,
      data: {
        branchId?: string | null;
        deviceId?: string | null;
        staffUserId?: string | null;
        shiftId?: string | null;
        staffSessionId?: string | null;
        reason?: string;
        /** Partial refund: original line ids and units. Omit to refund everything still refundable. */
        lines?: { lineId: string; quantity: number }[];
        /** How the money is returned, e.g. "CASH". Defaults to how the customer paid. */
        refundPaymentMethodCode?: string;
        /** Put returned goods back in stock (default true). false for damaged goods. */
        restock?: boolean;
        /** Idempotency key (8-64 chars). Re-sending the same key returns the refund already made. */
        clientTransactionId?: string;
      } = {}
    ) =>
      request<ApiResponse<PosTransaction>>(`/api/v1/transactions/${id}/refund`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    /** Printable receipt copy (HTML, marked KOPI). Every copy is recorded in the electronic journal. */
    receiptHtml: (id: string) =>
      request<string>(`/api/v1/transactions/${id}/receipt`, { headers: { Accept: "text/html" } }),
    emailReceipt: (id: string, email: string) =>
      request<ApiResponse<ReceiptEmailResult>>(`/api/v1/transactions/${id}/receipt/email`, {
        method: "POST",
        body: JSON.stringify({ email }),
      }),
  },

  // 15b. X/Z cash register reports (daily closing)
  reports: {
    /** Live, non-closing X-report. deviceId: a register id, or "web" for sales without a register. */
    x: (deviceId: string = "web") =>
      request<ApiResponse<CashRegisterReport>>(`/api/v1/reports/x${buildQueryString({ deviceId })}`),
    xHtml: (deviceId: string = "web") =>
      request<string>(`/api/v1/reports/x${buildQueryString({ deviceId, format: "html" })}`, {
        headers: { Accept: "text/html" },
      }),
    /** Closes the period for the scope (append-only, gap-free numbering). */
    createZ: (deviceId: string | null) =>
      request<ApiResponse<CashRegisterReport>>("/api/v1/reports/z", {
        method: "POST",
        body: JSON.stringify({ deviceId }),
      }),
    listZ: (params: { deviceId?: string; page?: number; limit?: number } = {}) =>
      request<ApiResponse<ZReportListResponse>>(
        `/api/v1/reports/z${buildQueryString(params as Record<string, string | number | undefined>)}`
      ),
    getZ: (id: string) => request<ApiResponse<CashRegisterReport>>(`/api/v1/reports/z/${id}`),
    zHtml: (id: string) =>
      request<string>(`/api/v1/reports/z/${id}?format=html`, { headers: { Accept: "text/html" } }),
    verify: () => request<ApiResponse<ZReportVerifyResult>>("/api/v1/reports/z/verify"),
    /** Sales grouped by product, category, day, hour, staff, branch or payment (live receipts, net of refunds). */
    sales: (params: { from: string; to: string; groupBy: SalesGroupBy }) =>
      request<ApiResponse<SalesAnalyticsReport>>(`/api/v1/reports/sales${buildQueryString(params)}`),
    downloadSalesCsv: (params: { from: string; to: string; groupBy: SalesGroupBy }) =>
      downloadFileFromApi(
        `/api/v1/reports/sales${buildQueryString({ ...params, format: "csv" })}`,
        `salg-${params.groupBy}-${params.from}-${params.to}.csv`
      ),
    /** VAT (moms) per rate for the VAT return. */
    vat: (params: { from: string; to: string }) =>
      request<ApiResponse<VatReport>>(`/api/v1/reports/vat${buildQueryString(params)}`),
    downloadVatCsv: (params: { from: string; to: string }) =>
      downloadFileFromApi(`/api/v1/reports/vat${buildQueryString({ ...params, format: "csv" })}`, `moms-${params.from}-${params.to}.csv`),
  },

  // 15d. POS device pairing (devices then call the API with their own bearer token)
  devices: {
    syncStatus: (id:string) => request<ApiResponse<{registered:boolean; fcmEnabled:boolean; pending:number; failures:number; lastSync:string|null}>>(`/api/v1/devices/${id}/sync-status`),
    requestSync: (id:string) => request<ApiResponse<{eventId:string}>>(`/api/v1/devices/${id}/sync`, {method:"POST"}),
    list: () => request<ApiResponse<PairedDevice[]>>("/api/v1/devices"),
    createPairingCode: (data: { name: string; branchId?: string | null }) =>
      request<ApiResponse<PairingCode>>("/api/v1/devices/pairing-codes", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    revoke: (id: string) =>
      request<ApiResponse<{ revoked: boolean; id: string }>>(`/api/v1/devices/${id}/revoke`, { method: "POST" }),
    listPairingCodes: () => request<ApiResponse<PendingPairingCode[]>>("/api/v1/devices/pairing-codes"),
    cancelPairingCode: (id: string) =>
      request<ApiResponse<{ id: string; cancelled: boolean }>>(`/api/v1/devices/pairing-codes/${id}`, { method: "DELETE" }),
  },

  // 15d2. Card payments (provider-neutral; simulated terminal until a PSP is connected)
  inventory: {
    list: (params: { search?: string; filter?: "all" | "tracked" | "untracked" | "low" | "critical" | "out"; page?: number; limit?: number } = {}) =>
      request<ApiResponse<InventoryListResponse>>(`/api/v1/inventory${buildQueryString(params)}`),
    movements: (params: { productId?: string; page?: number; limit?: number } = {}) =>
      request<ApiResponse<StockMovementListResponse>>(`/api/v1/inventory/movements${buildQueryString(params)}`),
    updateSettings: (
      productId: string,
      data: { trackStock?: boolean; lowStockThreshold?: number | string | null; criticalStockThreshold?: number | string | null; initialQuantity?: number | string | null }
    ) =>
      request<ApiResponse<InventoryItem>>(`/api/v1/inventory/${productId}`, { method: "PATCH", body: JSON.stringify(data) }),
    adjust: (
      productId: string,
      data: {
        kind: "receive" | "adjust" | "count" | "waste";
        quantity: number | string;
        reason?: string;
        /** Goods received: buy price per unit, and whether it is incl. VAT / becomes the product's purchase price. */
        unitCost?: number;
        costTaxInclusive?: boolean;
        updatePurchasePrice?: boolean;
      }
    ) =>
      request<ApiResponse<{ movement: StockMovement; item: InventoryItem; purchasePriceUpdated?: boolean }>>(`/api/v1/inventory/${productId}/movements`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    /** Same stock settings for many products ("select all"). */
    bulkSettings: (data: { productIds: string[]; trackStock?: boolean; lowStockThreshold?: number | null; criticalStockThreshold?: number | null }) =>
      request<ApiResponse<{ selected: number; updated: number }>>("/api/v1/inventory/bulk", { method: "PATCH", body: JSON.stringify(data) }),
  },

  customers: {
    list: (params: { search?: string; page?: number; limit?: number } = {}) =>
      request<ApiResponse<CustomerListResponse>>(`/api/v1/customers${buildQueryString(params)}`),
    get: (id: string) => request<ApiResponse<CustomerDetail>>(`/api/v1/customers/${id}`),
    create: (data: { name: string; email?: string | null; phone?: string | null; notes?: string; marketingConsent?: boolean }) =>
      request<ApiResponse<Customer>>("/api/v1/customers", { method: "POST", body: JSON.stringify(data) }),
    update: (id: string, data: { name?: string; email?: string | null; phone?: string | null; notes?: string; marketingConsent?: boolean }) =>
      request<ApiResponse<Customer>>(`/api/v1/customers/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    /** GDPR access request: profile, consent, points history and purchases with their lines. */
    exportData: (id: string) => request<ApiResponse<Record<string, unknown>>>(`/api/v1/customers/${id}/export`),
    /** GDPR erasure: removes personal data; receipts keep an anonymous link. */
    erase: (id: string) => request<ApiResponse<Customer>>(`/api/v1/customers/${id}`, { method: "DELETE" }),
    changePoints: (id: string, data: { kind: "redeem" | "adjust"; points: number; reason?: string }) =>
      request<ApiResponse<{ entry: LoyaltyLedgerEntry; customer: Customer }>>(`/api/v1/customers/${id}/points`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },

  loyalty: {
    get: () => request<ApiResponse<LoyaltySettings>>("/api/v1/loyalty/settings"),
    update: (data: { enabled?: boolean; pointsPerDkk?: number | string; rewardThresholdPoints?: number; rewardDescription?: string }) =>
      request<ApiResponse<LoyaltySettings>>("/api/v1/loyalty/settings", { method: "PUT", body: JSON.stringify(data) }),
  },

  notifications: {
    preferences: () => request<ApiResponse<{webPushPublicKey:string|null}>>("/api/v1/notifications/preferences"),
    subscribe: (data:PushSubscriptionJSON | {endpoint:string; enabled:false}) => request<ApiResponse<{enabled:boolean}>>("/api/v1/notifications/preferences", {method:"POST",body:JSON.stringify(data)}),
    deliveries: (id:string) => request<ApiResponse<Array<{id:string; topic:string; createdAt:string; attempts:number; acceptedAt:string|null; syncedAt:string|null; lastError:string|null}>>>(`/api/v1/notifications/deliveries?deviceId=${id}`),
    list: (params: { unreadOnly?: boolean; limit?: number } = {}) =>
      request<ApiResponse<NotificationListResponse>>(`/api/v1/notifications${buildQueryString(params)}`),
    markRead: (id: string) => request<ApiResponse<AppNotification>>(`/api/v1/notifications/${id}/read`, { method: "POST" }),
    markAllRead: () => request<ApiResponse<{ updated: number }>>("/api/v1/notifications/read-all", { method: "POST" }),
  },

  settings: {
    get: () => request<ApiResponse<MerchantSettings>>("/api/v1/settings/merchant"),
    update: (
      data: Partial<Pick<MerchantSettings, "lowMarginPct" | "notificationEmails" | "requireTeam2fa" | "blockOtherBranchLogin">> & {
        emailGroups?: Partial<MerchantSettings["emailGroups"]>;
      }
    ) =>
      request<ApiResponse<MerchantSettings>>("/api/v1/settings/merchant", { method: "PATCH", body: JSON.stringify(data) }),
    testEmail: () =>
      request<ApiResponse<{ delivered: boolean; recipients: string[]; message?: string }>>("/api/v1/settings/merchant/test-email", { method: "POST" }),
  },

  billing: {
    overview: () => request<ApiResponse<BillingOverview>>("/api/v1/billing"),
    choosePlan: (plan: PlanCode, interval: BillingInterval = "month") =>
      request<ApiResponse<Subscription>>("/api/v1/billing/plan", { method: "POST", body: JSON.stringify({ plan, interval }) }),
    cancel: () => request<ApiResponse<Subscription>>("/api/v1/billing/cancel", { method: "POST" }),
    resume: () => request<ApiResponse<Subscription>>("/api/v1/billing/resume", { method: "POST" }),
    /** Printable invoice (HTML). */
    invoiceHtml: (id: string) => request<string>(`/api/v1/billing/invoices/${id}`, { headers: { Accept: "text/html" } }),
    /** Platform staff: a printable copy of any merchant's invoice. */
    adminInvoiceHtml: (id: string) => request<string>(`/api/v1/billing/admin/invoices/${id}`, { headers: { Accept: "text/html" } }),
  },

  payments: {
    config: () => request<ApiResponse<PaymentConfig>>("/api/v1/payments/config"),
    createIntent: (data: { amount: number | string; isTraining?: boolean; deviceId?: string | null }) =>
      request<ApiResponse<PaymentIntent>>("/api/v1/payments/intents", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    getIntent: (id: string) => request<ApiResponse<PaymentIntent>>(`/api/v1/payments/intents/${id}`),
    cancelIntent: (id: string) =>
      request<ApiResponse<PaymentIntent>>(`/api/v1/payments/intents/${id}/cancel`, { method: "POST" }),
    listIntents: (limit = 50, review?: "unlinked", offset = 0) =>
      request<ApiResponse<PaymentIntent[]>>(`/api/v1/payments/intents?limit=${limit}${review ? "&review=unlinked&offset=" + offset : ""}`),
  },

  // 15e. Team accounts (owner invites managers and accountants)
  team: {
    list: () => request<ApiResponse<TeamOverview>>("/api/v1/team"),
    invite: (data: { email: string; name: string; role: TeamRole; accessExpiresAt?: string | null }) =>
      request<ApiResponse<CreatedInvitation>>("/api/v1/team/invitations", { method: "POST", body: JSON.stringify(data) }),
    revokeInvitation: (id: string) =>
      request<ApiResponse<{ revoked: boolean }>>(`/api/v1/team/invitations/${id}/revoke`, { method: "POST" }),
    updateMember: (id: string, role: TeamRole) =>
      request<ApiResponse<{ id: string; role: TeamRole }>>(`/api/v1/team/members/${id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      }),
    updateMemberFull: (id: string, data: { role?: TeamRole; accessExpiresAt?: string | null; suspended?: boolean }) =>
      request<ApiResponse<{ id: string; role: TeamRole; accessExpiresAt: string | null; suspendedAt: string | null }>>(`/api/v1/team/members/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }),
    removeMember: (id: string) =>
      request<ApiResponse<{ removed: boolean }>>(`/api/v1/team/members/${id}/remove`, { method: "POST" }),
    /** Public: details of an invitation link. */
    lookupInvitation: (token: string) =>
      request<ApiResponse<InvitationLookup>>(`/api/v1/team/invitations/lookup?token=${encodeURIComponent(token)}`),
    /** Public: invitee creates their login. */
    acceptInvitation: (data: { token: string; name: string; password: string }) =>
      request<ApiResponse<{ email: string; role: TeamRole; accessExpiresAt?: string }>>("/api/v1/team/invitations/accept", {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },

  // 15c. CVR ownership verification
  cvrOwnership: {
    /** Emails a one-time code to the address registered for the company in the CVR register. */
    sendCode: () =>
      request<ApiResponse<CvrCodeSendResult>>("/api/v1/auth/cvr-verification/send", { method: "POST" }),
    verifyCode: (code: string) =>
      request<ApiResponse<CvrCodeVerifyResult>>("/api/v1/auth/cvr-verification/verify", {
        method: "POST",
        body: JSON.stringify({ code }),
      }),
    adminListUnverified: () =>
      request<ApiResponse<UnverifiedMerchant[]>>("/api/v1/auth/admin/unverified-merchants"),
    adminVerify: (merchantId: string) =>
      request<ApiResponse<CvrCodeVerifyResult>>(`/api/v1/auth/admin/merchants/${merchantId}/verify-cvr`, {
        method: "POST",
      }),
    /** Takes an unproven CVR off an account, so the company that owns it can sign up. */
    adminRelease: (merchantId: string) =>
      request<ApiResponse<unknown>>(`/api/v1/auth/admin/merchants/${merchantId}/release-cvr`, { method: "POST" }),
  },

  // 16. SAF-T Compliance, Electronic Journal, Audit Logs & Outbound Sync
  compliance: {
    journal: (
      params: {
        branchId?: string;
        deviceId?: string;
        eventType?: string;
        page?: number;
        limit?: number;
      } = {}
    ) =>
      request<ApiResponse<ElectronicJournalEvent[]>>(
        `/api/v1/compliance/journal${buildQueryString(params as Record<string, string | number | boolean | undefined | null>)}`
      ),
    listSaftExports: () =>
      request<ApiResponse<SaftExportRecord[]>>("/api/v1/compliance/saft-exports"),
    generateSaftExport: (data: {
      branchId?: string | null;
      deviceId?: string | null;
      exportType?: "PERIODIC" | "ANNUAL" | "AUDIT";
      periodStart: string;
      periodEnd: string;
    }) =>
      request<ApiResponse<SaftExportRecord>>("/api/v1/compliance/saft-exports", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    downloadSaftExport: (id: string) =>
      downloadFileFromApi(`/api/v1/compliance/saft-exports/${id}/download`, `saft-export-${id}.xml`),
    verifyJournal: () =>
      request<ApiResponse<JournalVerifyResult>>("/api/v1/compliance/journal/verify", { timeoutMs: 120_000 }),
    auditLogs: (params: AuditLogFilters & { page?: number; limit?: number } = {}) =>
      request<ApiResponse<ConfigAuditLog[]>>(
        `/api/v1/compliance/audit-logs${buildQueryString(params as Record<string, string | number | boolean | undefined | null>)}`
      ),
    /** Areas and people that appear in the log, for the filter dropdowns. */
    auditLogFacets: () => request<ApiResponse<AuditLogFacets>>("/api/v1/compliance/audit-logs/facets"),
    /** CSV of every matching entry (max 10 000), for Excel. */
    downloadAuditLogsCsv: (params: AuditLogFilters = {}) =>
      downloadFileFromApi(
        `/api/v1/compliance/audit-logs${buildQueryString({ ...params, format: "csv" } as Record<string, string | number | boolean | undefined | null>)}`,
        "aktivitetslog.csv"
      ),
    outboundSync: (params: { status?: "pending" | "sent" | "failed"; limit?: number } = {}) =>
      request<ApiResponse<OutboundSyncItem[]>>(
        `/api/v1/sync/outbound${buildQueryString(params as Record<string, string | number | boolean | undefined | null>)}`
      ),
    ackOutboundSync: (syncIds: number[]) =>
      request<ApiResponse<{ acknowledgedCount: number; ids: number[] }>>("/api/v1/sync/outbound/ack", {
        method: "POST",
        body: JSON.stringify({ syncIds }),
      }),
  },

  // 16b. Accounting: Z-reports to e-conomic. Calls that wait for e-conomic get a longer timeout.
  accounting: {
    overview: () => request<ApiResponse<EconomicOverview>>("/api/v1/accounting/e-conomic"),
    /** Returns e-conomic's page where access is given; it sends the browser back to the portal. */
    connect: () => request<ApiResponse<{ url: string }>>("/api/v1/accounting/e-conomic/connect", { method: "POST" }),
    disconnect: () => request<ApiResponse<EconomicOverview>>("/api/v1/accounting/e-conomic/disconnect", { method: "POST" }),
    options: () => request<ApiResponse<EconomicOptions>>("/api/v1/accounting/e-conomic/options", { timeoutMs: 90_000 }),
    saveMapping: (mapping: EconomicMapping) =>
      request<ApiResponse<EconomicOverview>>("/api/v1/accounting/e-conomic/mapping", { method: "PUT", body: JSON.stringify(mapping), timeoutMs: 90_000 }),
    zReports: (params: { page?: number; limit?: number; status?: AccountingZReportTab } = {}) =>
      request<ApiResponse<AccountingZReportList>>(`/api/v1/accounting/e-conomic/z-reports${buildQueryString(params)}`),
    send: (id: string) =>
      request<ApiResponse<AccountingSendResult>>(`/api/v1/accounting/e-conomic/z-reports/${id}/send`, {
        method: "POST",
        timeoutMs: 120_000,
      }),
    ...bookkeeping<EconomicOverview>("e-conomic"),
  },

  // 16c. Accounting: Z-reports to Dinero. Same shape as e-conomic, plus choosing the company and confirming by hand.
  dinero: {
    overview: () => request<ApiResponse<DineroOverview>>("/api/v1/accounting/dinero"),
    /** Returns Visma's sign-in page; it sends the browser back to the portal. */
    connect: () => request<ApiResponse<{ url: string }>>("/api/v1/accounting/dinero/connect", { method: "POST" }),
    /** After a Visma login that opens several companies. */
    chooseOrganization: (organizationId: number) =>
      request<ApiResponse<DineroOverview>>("/api/v1/accounting/dinero/organization", { method: "POST", body: JSON.stringify({ organizationId }), timeoutMs: 60_000 }),
    disconnect: () => request<ApiResponse<DineroOverview>>("/api/v1/accounting/dinero/disconnect", { method: "POST" }),
    options: () => request<ApiResponse<DineroOptions>>("/api/v1/accounting/dinero/options", { timeoutMs: 90_000 }),
    saveMapping: (mapping: DineroMapping) =>
      request<ApiResponse<DineroOverview>>("/api/v1/accounting/dinero/mapping", { method: "PUT", body: JSON.stringify(mapping), timeoutMs: 90_000 }),
    zReports: (params: { page?: number; limit?: number; status?: AccountingZReportTab } = {}) =>
      request<ApiResponse<AccountingZReportList>>(`/api/v1/accounting/dinero/z-reports${buildQueryString(params)}`),
    /** `confirmUnknown`: the person has looked in Dinero and an earlier attempt is not there. */
    send: (id: string, confirmUnknown = false) =>
      request<ApiResponse<{ status: string; voucherNumber: number | null; journalNumber: null }>>(`/api/v1/accounting/dinero/z-reports/${id}/send`, {
        method: "POST",
        body: JSON.stringify(confirmUnknown ? { confirmUnknown: true } : {}),
        timeoutMs: 120_000,
      }),
    /** The person found an uncertain Z-report in Dinero: mark it sent. Nothing is sent. */
    confirmSent: (id: string) =>
      request<ApiResponse<{ status: string }>>(`/api/v1/accounting/dinero/z-reports/${id}/confirm`, { method: "POST" }),
    /** The same for any voucher (a day of stock adjustments, a reversal), by its own id. */
    confirmDelivery: (deliveryId: string) =>
      request<ApiResponse<{ status: string }>>(`/api/v1/accounting/dinero/deliveries/${deliveryId}/confirm`, { method: "POST" }),
    ...bookkeeping<DineroOverview>("dinero"),
  },

  // 17. SKAT records signed on the tills (read-only: only a paired register can create them)
  skat: {
    transactions: (params: SkatListParams = {}) =>
      request<ApiResponse<SkatList<SkatTransaction>>>(`/api/v1/skat/transactions${buildQueryString({ ...params })}`),
    transaction: (id: string) => request<ApiResponse<SkatTransactionDetail>>(`/api/v1/skat/transactions/${id}`),
    journalEvents: (params: SkatListParams = {}) =>
      request<ApiResponse<SkatList<SkatJournalEvent>>>(`/api/v1/skat/journal-events${buildQueryString({ ...params })}`),
    zReports: (params: SkatListParams = {}) =>
      request<ApiResponse<SkatList<SkatZReport>>>(`/api/v1/skat/z-reports${buildQueryString({ ...params })}`),
    auditLogs: (params: SkatListParams & { category?: SkatAuditCategory } = {}) =>
      request<ApiResponse<SkatList<SkatAuditLog>>>(`/api/v1/skat/audit-logs${buildQueryString({ ...params })}`),
    verify: () => request<ApiResponse<SkatVerifyResult>>("/api/v1/skat/verify", { timeoutMs: 120_000 }),
  },
};

