export interface ApiResponse<T = unknown> {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
}

export interface ApiErrorResponse {
  statusCode: number;
  message: string;
  errors?: unknown[];
  success: boolean;
}

export interface CvrLookupResult {
  isCryptoOnly: boolean;
  cvr: string;
  companyName: string;
  addressStreet: string;
  addressNumber: string;
  postCode: string;
  city: string;
  registeredEmail: string | null;
  status?: "Active" | "Deactive" | string;
  statusCode?: string;
  isActive?: boolean;
  statusDescription?: string;
  message?: string;
}

export interface CryptoWhitelistItem {
  id: number | string;
  email: string;
  merchantName: string;
  isActive?: boolean;
  notes?: string | null;
  /** ISO 3166-1 alpha-2 country of registration. */
  country?: string | null;
  registrationNumber?: string | null;
  approvedByUserId?: string | null;
  approvedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CryptoWhitelistCheckResult {
  isWhitelisted: boolean;
  email: string;
  merchantName?: string;
}

export interface AddWhitelistRequest {
  email: string;
  merchantName: string;
  /** ISO 3166-1 alpha-2, e.g. "SE". */
  country: string;
  /** National company registration number (or LEI). */
  registrationNumber: string;
  notes?: string;
}

export interface MerchantSignupRequest {
  email: string;
  password: string;
  name: string;
  cvr: string;
  companyName?: string;
  addressStreet?: string;
  addressNumber?: string;
  postCode?: string;
  city?: string;
  mobileNo?: string;
  countryCode?: string;
  /** The terms box was ticked; the server stores when and which version. */
  acceptedTerms: true;
  /** An earlier sign-up in the same visit that this one corrects. */
  replaces?: { email: string; password: string };
}

export type OtpType = 'sign-in' | 'email-verification' | 'forget-password' | 'change-email';

export interface SendOtpRequest {
  email: string;
  type: OtpType;
}

export interface VerifyOtpRequest {
  email: string;
  otp: string;
}

export interface ResetPasswordRequest {
  email: string;
  otp: string;
  password: string;
}

export interface User {
  id: string;
  email: string;
  name?: string;
  emailVerified: boolean;
  image?: string | null;
  cvr?: string | null;
  companyName?: string | null;
  addressStreet?: string | null;
  addressNumber?: string | null;
  postCode?: string | null;
  city?: string | null;
  mobileNo?: string | null;
  countryCode?: string | null;
  role?: string | null;
  isCryptoOnly?: boolean;
  /** Set once the merchant proved they own the CVR (or were grandfathered/whitelisted). */
  cvrVerifiedAt?: string | null;
  cvrVerificationMethod?: "virk_email" | "admin" | "whitelist" | "legacy" | "seed" | "test" | string | null;
  /** Better Auth two-factor (authenticator app) is active for this login. */
  twoFactorEnabled?: boolean | null;
  /** Team logins only: their role inside the merchant's account, and the merchant (owner) id. */
  teamRole?: TeamRole | null;
  /** Team logins only: the company requires two-factor sign-in and it is not set up yet. */
  twoFactorSetupRequired?: boolean;
  merchantId?: string | null;
  /** StarPay staff only (role "admin"): their platform role, or null without an active membership. */
  platformRole?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface Session {
  id: string;
  userId: string;
  expiresAt: string;
  token?: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/** Set while StarPay has suspended or closed the account. */
export interface AccountRestriction {
  status: "suspended" | "closed";
  reason: string;
  since: string;
}

export interface MerchantProfileResponse {
  user: User;
  session?: Session;
  restriction?: AccountRestriction | null;
}

export interface HealthCheckResponse {
  status: string;
  database?: string;
  uptime: number;
  timestamp: string;
  /** Backend version (package.json). */
  version?: string;
  environment?: string;
  startedAt?: string;
}

// ==========================================
// Quick Catalog, Categories, Taxes & Accounts
// ==========================================

export interface ProductCategory {
  id: string;
  branchId?: string | null;
  categoryCode?: string | null;
  name: string;
  slug: string;
  icon?: string | null;
  sequence: number;
  isActive: boolean;
  productCount?: number;
  createdAt?: string;
  updatedAt?: string;
  products?: Product[];
}

export interface CategoryProductsResponse {
  category: ProductCategory;
  items: Product[];
}

export interface TaxRate {
  id: string;
  name: string;
  code?: string | null;
  rate: number;
  validFrom?: string | null;
  validTo?: string | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RevenueAccount {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  branchId?: string | null;
  productCode?: string | null;
  barcode: string;
  name: string;
  unit: string;
  sequence: number;
  description: string;
  currency: string;
  salePrice: number;
  purchasePrice: number;
  taxRate: number;
  isTaxInclusive: boolean;
  isStarred: boolean;
  isActive: boolean;
  categoryId: string;
  category?: { id: string; name: string; slug: string; icon?: string | null } | null;
  taxId?: string | null;
  tax?: { id: string; name: string; code?: string | null; rate: number } | null;
  revenueAccountId?: string | null;
  revenueAccount?: { id: string; code: string; name: string } | null;
  netPrice: number;
  grossPrice: number;
  grossMarginPct: number;
  isLowMargin: boolean;
  version: number;
  syncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  /** Products added automatically with this one, same quantity (e.g. bottle deposit). */
  links?: ProductLink[];
  /** Only on GET /products/:id: the latest change and who made it. */
  lastChange?: { at: string; action: string; byName: string | null } | null;
}

export interface ProductLink {
  id: string;
  name: string;
  barcode: string;
  salePrice: number;
  isActive: boolean;
}

export type NotificationGroup = "stock" | "cash" | "registers" | "billing" | "margin";

export interface MerchantSettings {
  lowMarginPct: number;
  notificationEmails: string[];
  usesOwnerEmail: boolean;
  emailGroups: Record<NotificationGroup, boolean>;
  /** Team members must set up two-factor sign-in (owner and administrators change it). */
  requireTeam2fa: boolean;
  /** Refuse a cashier's PIN login on a register in another branch. */
  blockOtherBranchLogin: boolean;
  updatedAt: string | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ProductListSummary {
  totalActiveItems: number;
  /** Products switched off (isActive = false); they are never deleted. */
  pausedCount?: number;
  avgGrossMargin: number;
  starredCount: number;
  quickKeyLimit: number;
  lowMarginPct?: number;
}

export interface CategoryCountSummary {
  id: string;
  name: string;
  slug: string;
  sequence: number;
  count: number;
}

export interface ProductListResponse {
  items: Product[];
  pagination: PaginationMeta;
  summary: ProductListSummary;
  categoryCounts: CategoryCountSummary[];
}

export interface ProductListParams {
  q?: string;
  branchId?: string;
  categoryId?: string;
  starredOnly?: boolean;
  lowMarginOnly?: boolean;
  maxMargin?: number;
  includeInactive?: boolean;
  status?: "all" | "active" | "paused";
  sortBy?: "sequence" | "name" | "barcode" | "salePrice" | "purchasePrice" | "updatedAt";
  sortDir?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export interface ProductPayload {
  branchId?: string | null;
  productCode?: string | null;
  barcode: string;
  name: string;
  unit?: string;
  sequence?: number;
  description?: string;
  salePrice: number | string;
  purchasePrice: number | string;
  categoryId: string;
  taxId?: string | null;
  taxRate?: number | string;
  revenueAccountId?: string | null;
  isTaxInclusive?: boolean;
  isStarred?: boolean;
  isActive?: boolean;
  version?: number;
}

export type BulkUpdateOperation =
  | { type: "sale_price_percent"; percent: number }
  | { type: "sale_price_fixed"; salePrice: number | string }
  | { type: "purchase_price_percent"; percent: number }
  | { type: "category"; categoryId: string }
  | { type: "tax"; taxId?: string | null; taxRate?: number | string }
  | { type: "revenue_account"; revenueAccountId: string | null }
  | { type: "is_tax_inclusive"; isTaxInclusive: boolean }
  | { type: "is_starred"; isStarred: boolean }
  | { type: "is_active"; isActive: boolean };

export interface ProductPriceHistoryItem {
  id: number;
  productId: string;
  validFrom: string;
  validTo: string | null;
  priceExVat: number;
  priceInclVat: number;
  createdAt: string;
}

export interface ProductSyncDeltaResponse {
  items: Product[];
  sinceVersion: number;
  latestVersion: number;
  hasMore: boolean;
}

export type ProductImportDuplicateMode = "skip" | "upsert" | "fail";
export type ProductImportErrorMode = "skip_invalid" | "all_or_nothing";

export interface ProductImportRowPreview {
  rowNumber: number;
  action: "create" | "update" | "skip" | "error";
  barcode: string;
  name: string;
  category: string;
  salePrice: number | null;
  purchasePrice: number | null;
  taxRate: number;
  errors: string[];
}

export interface ProductImportResponse {
  dryRun: boolean;
  fileName: string;
  summary: {
    totalRows: number;
    toCreate?: number;
    toUpdate?: number;
    toSkip?: number;
    createdCount?: number;
    updatedCount?: number;
    skippedCount?: number;
    errorCount: number;
    categoriesToCreate?: string[];
    categoriesCreated?: string[];
  };
  rows: ProductImportRowPreview[];
}

export interface ProductExportParams extends Omit<ProductListParams, "page" | "limit"> {
  format?: "csv" | "xlsx";
  delimiter?: "comma" | "semicolon";
  scope?: "filtered" | "all" | "selected";
  ids?: string[];
}

// ==========================================
// Branches, Registers, Staff, Shifts, Ledger & Compliance
// ==========================================

export interface Branch {
  id: string;
  merchantId: string;
  name: string;
  addressStreet?: string | null;
  addressPostal?: string | null;
  addressCity?: string | null;
  phone?: string | null;
  timeZone: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PosRegister {
  id: string;
  merchantId: string;
  branchId?: string | null;
  name: string;
  terminalId: string;
  serialNumber?: string | null;
  model?: string | null;
  saftVersion: string;
  status: "online" | "offline" | "syncing";
  lastSyncedVersion: number;
  pendingQueueCount: number;
  lastHeartbeatAt: string;
}

export interface RegisterSyncStatus {
  totalRegisters: number;
  syncedRegisters: number;
  syncRatePct: number;
  queuedChanges: number;
  latestCatalogVersion: number;
  registers: PosRegister[];
}

export interface PosRole {
  id: string;
  merchantId: string;
  name: string;
  permissionsBlob: string;
  createdAt: string;
  updatedAt: string;
}

export interface PosStaffAccount {
  id: string;
  merchantId: string;
  branchId?: string | null;
  roleId?: string | null;
  username: string;
  /** Real name, listed in the SAF-T export. */
  firstName?: string | null;
  lastName?: string | null;
  active: boolean;
  /** Set after repeated failed PIN logins; the account is locked until this time. */
  lockedUntil?: string | null;
  /** The account stops working at this moment (00:00 Danish time after the last allowed day). */
  expiresAt?: string | null;
  /** Allowed weekdays as a bitmask (1 = Monday … 64 = Sunday); null = every day. */
  loginDays?: number | null;
  /** Daily login window in Danish time, "HH:MM"; both null = any time. */
  loginFrom?: string | null;
  loginTo?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Optional access limits sent when creating or editing a POS staff account. */
export interface StaffAccessLimits {
  /** Last allowed day "YYYY-MM-DD" (Danish time), or null for no end date. */
  expiresAt?: string | null;
  loginDays?: number | null;
  loginFrom?: string | null;
  loginTo?: string | null;
}

export interface PosStaffSession {
  id: string;
  merchantId: string;
  staffUserId: string;
  deviceId?: string | null;
  loginTime: string;
  logoutTime?: string | null;
  username?: string | null;
}

/** Why a cashier login was refused (errors[0].code from the server). */
export type StaffLoginRefusal =
  | "STAFF_BAD_CREDENTIALS"
  | "STAFF_LOCKED"
  | "STAFF_INACTIVE"
  | "STAFF_EXPIRED"
  | "STAFF_OUTSIDE_HOURS"
  | "STAFF_OTHER_BRANCH"
  | "REGISTER_NOT_FOUND";

/** Things that will stop the cashier at the till even though the login worked. */
export type StaffLoginWarning = "NO_ROLE" | "NO_SALE_RIGHT" | "REGISTER_OTHER_BRANCH" | "REGISTER_OFFLINE";

export interface StaffLoginResult {
  session: PosStaffSession;
  staff: PosStaffAccount;
  role: { id: string; name: string; rights: string[] } | null;
  register: { id: string; name: string; terminalId: string; branchId: string | null; lastHeartbeatAt: string | null } | null;
  warnings: StaffLoginWarning[];
}

export interface PaymentMethod {
  id: string;
  merchantId: string;
  code: string;
  description: string;
  isDigital: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CashDrawerShift {
  id: string;
  branchId?: string | null;
  staffUserId?: string | null;
  deviceId?: string | null;
  startTime: string;
  endTime?: string | null;
  openingFloat: number;
  closingCashCounted?: number | null;
  cashDifference?: number | null;
  /** Open shifts only: the cash that should be in the drawer now (float + cash sales - cash refunds). */
  expectedCash?: number | null;
}

export interface PosTransactionLine {
  id: string;
  sequenceNo: number;
  /** Set on a linked product added automatically with another line (bottle deposit). */
  parentLineId?: string | null;
  productId?: string | null;
  productCode?: string | null;
  productName: string;
  quantity: number;
  unitPriceExVat: number;
  lineDiscount: number;
  lineNetAmount: number;
  lineVatRate: number;
  lineVatAmount: number;
  lineGrossAmount: number;
  /** Sales only (detail view): units already returned and units that can still be refunded. */
  refundedQuantity?: number;
  refundableQuantity?: number;
}

export interface PosTransactionPayment {
  id: string;
  paymentMethodId?: string | null;
  amount: number;
  currency: string;
  externalReference?: string | null;
  isChange: boolean;
}

export interface PosTransaction {
  id: string;
  branchId?: string | null;
  deviceId?: string | null;
  staffUserId?: string | null;
  shiftId?: string | null;
  staffSessionId?: string | null;
  receiptNumber: number;
  transactionDatetime: string;
  netAmount: number;
  totalVatAmount: number;
  grossAmount: number;
  /** Danish cash rounding (to nearest 0.50 DKK) applied to all-cash sales. */
  rounding: number;
  /** grossAmount + rounding: what the customer actually paid. */
  amountDue: number;
  clientTransactionId?: string | null;
  /** True when the server returned an already-recorded sale for a repeated idempotency key. */
  idempotentReplay?: boolean;
  status: "completed" | "partially_refunded" | "refunded" | "voided";
  originalTransactionId?: string | null;
  customerReference?: string | null;
  /** Loyalty customer on the receipt (phase 5). */
  customerId?: string | null;
  isTraining: boolean;
  createdAt: string;
  /** Points earned (sale) or taken back (refund) when a loyalty customer is on the receipt. */
  loyalty?: { pointsEarned?: number; pointsReversed?: number };
  lines?: PosTransactionLine[];
  payments?: PosTransactionPayment[];
  /** Sales only (detail view): refund receipts issued against this sale. */
  refunds?: { id: string; receiptNumber: number; transactionDatetime: string; grossAmount: number; amountDue: number }[];
}

export interface TransactionListResponse {
  items: PosTransaction[];
  pagination: PaginationMeta;
  summary: {
    transactionCount: number;
    totalNetAmount: number;
    totalVatAmount: number;
    totalGrossAmount: number;
  };
}

export interface ElectronicJournalEvent {
  id: number;
  merchantId: string;
  branchId?: string | null;
  deviceId?: string | null;
  staffUserId?: string | null;
  staffSessionId?: string | null;
  eventDatetime: string;
  eventType: string;
  transactionId?: string | null;
  data: string | null;
  /** Hash chain fields; null for legacy events written before chaining. */
  chainSeq?: number | null;
  prevHash?: string | null;
  hash?: string | null;
}

export interface JournalVerifyResult {
  valid: boolean;
  checkedEvents: number;
  legacyUnchainedEvents: number;
  headHash?: string | null;
  brokenAt?: { id: number; chainSeq: number | null; reason: string };
}

export interface SaftExportRecord {
  id: string;
  merchantId: string;
  branchId?: string | null;
  deviceId?: string | null;
  exportType: "PERIODIC" | "ANNUAL" | "AUDIT";
  saftVersion: string;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  fileHash: string;
  filePath: string;
  summaryJson: {
    warnings?: string[];
    validation?: {
      schemaStatus: "passed" | "failed" | "unverified";
      signatureStatus: "passed" | "failed" | "unverified";
      reconciliationStatus: "passed" | "failed" | "unverified";
      validatedAt: string;
    };
    saftVersion: string;
    currency: string;
    transactionCount: number;
    netAmount: number;
    vatAmount: number;
    grossAmount: number;
  };
}

export interface ConfigAuditLog {
  id: number;
  merchantId: string;
  actorUserId?: string | null;
  /** Name (or email) of who made the change; null for system changes and tills. */
  actorName?: string | null;
  entityType: string;
  entityId: string;
  action: string;
  oldValues?: string | null;
  newValues?: string | null;
  changeDatetime: string;
}

/** Activity log filters: from/to are YYYY-MM-DD (whole Danish days). */
export interface AuditLogFilters {
  entityType?: string;
  actorUserId?: string;
  from?: string;
  to?: string;
  search?: string;
}

export interface AuditLogFacets {
  entityTypes: string[];
  actors: { id: string; name: string | null }[];
}

export interface OutboundSyncItem {
  id: number;
  merchantId: string;
  entityType: string;
  entityId: string;
  operation: string;
  payload: string;
  status: "pending" | "sent" | "failed";
  sentAt?: string | null;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Phase 2: X/Z reports, receipts and CVR ownership verification
// ---------------------------------------------------------------------------

/** Scope of a report: a register (device id) or "web" for sales recorded without a register. */
export type ReportScope = string;

export interface ReportVatLine {
  rate: number;
  net: number;
  vat: number;
  gross: number;
}

export interface ReportPaymentLine {
  code: string;
  description: string | null;
  isDigital: boolean;
  amount: number;
  count: number;
  /** Split into sales and refunds; null on Z-reports closed before this was recorded. */
  saleAmount?: number | null;
  refundAmount?: number | null;
  saleCount?: number | null;
  refundCount?: number | null;
}

export interface CashRegisterReport {
  id: string | null;
  type: "X" | "Z";
  scopeKey: string;
  scopeLabel: string | null;
  deviceId: string | null;
  branchId: string | null;
  zNumber: number | null;
  periodStart: string | null;
  periodEnd: string;
  fromReceiptNumber: number | null;
  toReceiptNumber: number | null;
  transactionCount: number;
  saleCount: number;
  refundCount: number;
  grossSales: number;
  refunds: number;
  netAmount: number;
  vatAmount: number;
  grossAmount: number;
  rounding: number;
  amountDue: number;
  trainingCount: number;
  trainingGross: number;
  vatBreakdown: ReportVatLine[];
  paymentBreakdown: ReportPaymentLine[];
  grandTotalSales: number;
  grandTotalRefunds: number;
  grandTotal: number;
  hash: string | null;
  prevHash: string | null;
  createdAt: string | null;
}

export interface ZReportListResponse {
  items: CashRegisterReport[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

/** The bookkeeping systems Z-reports can be sent to. A merchant connects one at a time. */
export type AccountingProvider = "economic" | "dinero";

/** An account and VAT code per VAT rate; keys in basis points ("2500" = 25%). */
export type AccountsByRate = Record<string, { accountNumber: number; vatCode: string | null }>;

/** e-conomic accounts the Z-reports are booked on. Only journal, sales, payments and rounding are required. */
export interface EconomicMapping {
  journalNumber: number;
  vat: AccountsByRate;
  payments: Record<string, number>;
  roundingAccount: number | null;
  /** Sales of a portal revenue account (by its code) on their own accounts. */
  revenueAccounts?: Record<string, AccountsByRate>;
  /** Set: discounts on their own account, and sales before discount. */
  discounts?: AccountsByRate | null;
  /** Set: refunds on their own account instead of netted into sales. */
  refunds?: AccountsByRate | null;
  cash?: { drawerAccount: number; cashInAccount?: number | null; cashOutAccount?: number | null; differenceAccount?: number | null } | null;
  /** VAT rounding differences between the till and e-conomic are booked on the output VAT account. */
  vatAdjustment?: { outputVatAccount: number } | null;
  inventory?: { cogsAccount: number; inventoryAccount: number; adjustmentAccount: number } | null;
}

export interface AccountingNeeded {
  vatRates: number[];
  paymentMethods: { code: string; description: string }[];
  /** The portal's revenue accounts, for sales split by them. */
  revenueAccounts?: { code: string; name: string }[];
  /** Cash is put in or taken out, or a shift ended with a difference. */
  cash?: boolean;
  /** Some products have stock tracking. */
  stock?: boolean;
}

/** How vouchers are sent. Turning on automatic sending or stock bookkeeping starts from that moment. */
export interface BookkeepingSettings {
  autoSend: boolean;
  autoSendFrom: string | null;
  /** draft: the accountant books in the bookkeeping system. book: StarPay books and checks the booking. */
  bookingMode: "draft" | "book";
  inventory: boolean;
  inventoryFrom: string | null;
}

/** What is saved. autoSendFrom: a day (YYYY-MM-DD); Z-reports made on it or later are sent automatically. */
export type BookkeepingSettingsInput = Pick<BookkeepingSettings, "autoSend" | "bookingMode" | "inventory"> & { autoSendFrom?: string };

export interface EconomicOverview {
  /** False while the StarPay server has no e-conomic app token. */
  configured: boolean;
  connection: {
    status: "active" | "revoked" | "disconnected";
    companyName: string;
    agreementNumber: number;
    /** null = e-conomic has no CVR to compare with. */
    cvrMatches: boolean | null;
    connectedAt: string;
  } | null;
  /** The other bookkeeping system while it is connected; this one can then not be connected. */
  otherProvider?: AccountingProvider | null;
  mapping: EconomicMapping | null;
  /** null while not connected. */
  settings?: BookkeepingSettings | null;
  needed: AccountingNeeded;
}

export interface EconomicOptions {
  journals: { journalNumber: number; name: string }[];
  accounts: { accountNumber: number; name: string; type: "profitAndLoss" | "status" }[];
  vatCodes: { vatCode: string; name: string; rateBps: number }[];
}

/** Dinero has no journals; otherwise the same choices as e-conomic. */
export type DineroMapping = Omit<EconomicMapping, "journalNumber">;

/** A company behind the Visma login. Dinero's API needs Pro or Total (`hasPro`). */
export interface DineroOrganization {
  id: number;
  name: string;
  cvr: string | null;
  hasPro: boolean;
}

export interface DineroOverview {
  /** False while the StarPay server has no Visma Connect client. */
  configured: boolean;
  connection: {
    status: "active" | "revoked" | "disconnected";
    companyName: string;
    organizationId: number;
    /** null = Dinero has no CVR to compare with. */
    cvrMatches: boolean | null;
    connectedAt: string;
  } | null;
  otherProvider: AccountingProvider | null;
  mapping: DineroMapping | null;
  /** null while not connected. */
  settings?: BookkeepingSettings | null;
  needed: AccountingNeeded;
  /** The Visma login opened several companies and this person has not chosen one yet. */
  organizations: DineroOrganization[] | null;
}

export interface DineroOptions {
  /** entry: sales, costs and the like; deposit: cash and bank. */
  accounts: { accountNumber: number; name: string; type: "entry" | "deposit" }[];
  vatCodes: { vatCode: string; name: string; rateBps: number }[];
}

export interface AccountingProblem {
  code:
    | "journal"
    | "vat"
    | "payment"
    | "rounding"
    | "empty"
    | "unbalanced"
    | "discount"
    | "refund"
    | "cash"
    | "currency"
    | "inventory"
    | "cost_missing"
    | "vat_difference"
    | "facts_mismatch";
  rateBps?: number;
  paymentCode?: string;
  name?: string;
  /** cash: which account is missing (drawerAccount, cashInAccount ...). */
  field?: string;
  /** cost_missing: products without a buy price, and how many more. */
  products?: string[];
  more?: number;
  /** vat_difference: øre between the receipts and the bookkeeping system. */
  diffOre?: number;
}

export type AccountingLineKind =
  | "payment"
  | "sales"
  | "discount"
  | "refund"
  | "rounding"
  | "vat_adjustment"
  | "cash_in"
  | "cash_out"
  | "cash_difference"
  | "cogs"
  | "inventory_adjustment";

/** Debit is positive, credit negative. */
export interface AccountingLine {
  kind: AccountingLineKind;
  text: string;
  rateBps: number | null;
  accountNumber: number | null;
  vatCode: string | null;
  amount: number;
}

/** Where a voucher stands in the bookkeeping system. */
export interface AccountingDelivery {
  id?: string;
  /** unknown (Dinero): an attempt may have arrived; a person must look in Dinero before sending again. blocked: the period is closed. */
  status: "sending" | "sent" | "retry" | "failed" | "unknown" | "blocked";
  /** e-conomic: create, attach (Bilag), book, verify, done. Dinero: attach (the Bilag goes first), create, book, verify, done. */
  stage?: "create" | "attach" | "book" | "verify" | "done";
  /** The voucher exists in the bookkeeping system. */
  created?: boolean;
  /** In force, and StarPay knows the voucher: sent, so it can be reversed (booked) or deleted (draft); or failed after it was created, so its draft can be deleted. */
  correctable?: boolean;
  bookingMode?: "draft" | "book";
  kind?: "original" | "reversal" | "correction";
  revision?: number;
  voucherNumber: number | null;
  /** e-conomic only. */
  journalNumber: number | null;
  /** StarPay's reference on the voucher, e.g. SP-0123456789abcdef: what to search for in the bookkeeping. */
  reference?: string;
  error: string | null;
  sentAt: string | null;
  nextAttemptAt: string | null;
  entryDate?: string | null;
  /** Set when booked on another day than the sales (closed period). */
  originalDate?: string | null;
  attachedAt?: string | null;
  /** Sent without StarPay attaching the Bilag: attach it in the bookkeeping system by hand. */
  bilagMissing?: boolean;
  bookedAt?: string | null;
  verifiedAt?: string | null;
  blocked?: { reason?: "no_year" | "year_closed" | "period_barred"; date?: string; suggestedDate?: string | null } | null;
  /** The booking differs from the voucher. */
  verification?: { problems: string[]; rows: { accountNumber: number | string; expectedOre: number; bookedOre: number; diffOre: number }[] } | null;
}

/** An earlier voucher of the same source: replaced, or a reversal. */
export interface AccountingDeliveryHistory {
  id: string;
  kind: "original" | "reversal" | "correction";
  revision: number;
  status: AccountingDelivery["status"];
  voucherNumber: number | null;
  reference: string;
  sentAt: string | null;
  supersededAt: string | null;
  reason: string | null;
}

export interface AccountingZReport {
  id: string;
  zNumber: number;
  registerName: string | null;
  createdAt: string;
  /** Days of the first and the last sale (YYYY-MM-DD); `date` is the voucher date. */
  periodFrom: string;
  date: string;
  total: number;
  lines: AccountingLine[];
  problems: AccountingProblem[];
  /** The VAT comparison per rate (as the bookkeeping system will compute it), and the totals. */
  checks?: { vat: { rateBps: number; receiptsVatOre: number; systemVatOre: number; diffOre: number; adjusted: boolean }[]; debitOre: number; creditOre: number } | null;
  delivery: AccountingDelivery | null;
  history?: AccountingDeliveryHistory[];
}

/** One day of stock adjustments (waste, counts, corrections), booked as its own voucher. */
export interface AccountingInventoryDay {
  date: string;
  movements: number;
  lines: AccountingLine[];
  problems: AccountingProblem[];
  delivery: AccountingDelivery | null;
  history: AccountingDeliveryHistory[];
}

export interface AccountingSendResult {
  status: string;
  stage?: string;
  voucherNumber: number | null;
  journalNumber: number | null;
  bookedAt?: string | null;
}

/** attention: failed, waiting for another attempt, in a closed period, or uncertain. empty: no sales to book. */
export type AccountingZReportTab = "unsent" | "draft" | "booked" | "attention" | "empty";
export type AccountingZReportCounts = Record<"all" | AccountingZReportTab, number>;

export interface AccountingZReportList {
  items: AccountingZReport[];
  /** Z-reports per tab, whichever tab was asked for. Missing from an older server. */
  counts?: AccountingZReportCounts;
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface ZReportVerifyResult {
  valid: boolean;
  checkedReports: number;
  brokenAt?: { id: string; zNumber: number; scopeKey: string; reason: string };
}

export interface ReceiptEmailResult {
  delivered: boolean;
  receiptNumber?: number;
}

export interface CvrCodeSendResult {
  sentTo: string;
  delivered: boolean;
  expiresInMinutes: number;
  /** Only present in local development when no mail server is configured. */
  devCode?: string;
}

export interface CvrCodeVerifyResult {
  verified: boolean;
  alreadyVerified?: boolean;
}

export interface UnverifiedMerchant {
  id: string;
  email: string;
  name: string | null;
  companyName: string | null;
  cvr: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Phase 3: POS device pairing
// ---------------------------------------------------------------------------

/** An unused pairing code (the code itself is never shown again). */
export interface PendingPairingCode {
  id: string;
  name: string;
  branchId: string | null;
  branchName: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface PairingCode {
  id: string;
  /** Shown once, format XXXX-XXXX. */
  code: string;
  expiresAt: string;
  expiresInMinutes: number;
  name: string;
  branchId: string | null;
}

export type PaymentIntentStatus = "pending" | "approved" | "declined" | "canceled" | "failed" | "expired";

export interface PaymentConfig {
  provider: string;
  label: string;
  simulated: boolean;
  /** False when only training card payments are possible (simulator in production). */
  liveAllowed: boolean;
  cardMethodCode: string;
  intentTtlSeconds: number;
  testAmounts?: Record<string, string>;
}

export interface PaymentIntent {
  id: string;
  kind: "sale" | "refund";
  provider: string;
  providerReference: string | null;
  registerId: string | null;
  amount: number;
  currency: string;
  status: PaymentIntentStatus;
  isTraining: boolean;
  cardBrand: string | null;
  maskedPan: string | null;
  authCode: string | null;
  failureReason: string | null;
  transactionId: string | null;
  refundedAmount: number;
  expiresAt: string;
  completedAt: string | null;
  createdAt: string;
}

export interface PairedDevice {
  id: string;
  registerId: string;
  tokenPrefix: string;
  lastUsedAt: string | null;
  lastUsedIp: string | null;
  revokedAt: string | null;
  createdAt: string;
  registerName: string;
  terminalId: string;
  branchId: string | null;
  registerStatus: string;
  active: boolean;
}

// ---------------------------------------------------------------------------
// Phase 3: sales analytics & VAT report
// ---------------------------------------------------------------------------

export type SalesGroupBy = "product" | "category" | "day" | "hour" | "staff" | "branch" | "payment";

export interface SalesAnalyticsRow {
  key: string;
  label: string;
  transactionCount: number;
  /** Product/category groupings only. */
  quantity?: number;
  /** Not present for the payment grouping. */
  netAmount?: number;
  vatAmount?: number;
  /** Payment grouping only. */
  code?: string;
  /** Not for products and categories: sales and refunds apart (refunds negative). */
  saleCount?: number;
  refundCount?: number;
  saleAmount?: number;
  refundAmount?: number;
  grossAmount: number;
}

export interface SalesAnalyticsReport {
  groupBy: SalesGroupBy;
  period: { from: string; to: string; timeZone: string };
  rows: SalesAnalyticsRow[];
  /** All groups in the period; larger than rows.length when only the largest ones are listed. */
  rowCount?: number;
  totals: { saleCount: number; refundCount: number; netAmount: number; vatAmount: number; grossAmount: number; averageSale: number };
}

export interface VatReportRate {
  rate: number;
  salesNet: number;
  salesVat: number;
  refundNet: number;
  refundVat: number;
  netAmount: number;
  vatAmount: number;
  grossAmount: number;
}

export interface VatReport {
  period: { from: string; to: string; timeZone: string };
  rates: VatReportRate[];
  totals: { netAmount: number; vatAmount: number; grossAmount: number; zeroRatedNet: number };
}

// ---------------------------------------------------------------------------
// Phase 3: team accounts
// ---------------------------------------------------------------------------

export type TeamRole = "administrator" | "manager" | "supervisor" | "accountant";

export interface TeamMember {
  id: string;
  userId: string;
  role: TeamRole;
  disabledAt: string | null;
  suspendedAt: string | null;
  accessExpiresAt: string | null;
  createdAt: string;
  name: string;
  email: string;
  twoFactorEnabled: boolean | null;
  lastLoginAt: string | null;
  active: boolean;
}

export interface TeamInvitation {
  id: string;
  email: string;
  name: string | null;
  role: TeamRole;
  expiresAt: string;
  accessExpiresAt: string | null;
  createdAt: string;
}

export interface TeamOverview {
  members: TeamMember[];
  invitations: TeamInvitation[];
}

export interface CreatedInvitation {
  id: string;
  email: string;
  name: string | null;
  role: TeamRole;
  expiresAt: string;
  accessExpiresAt: string | null;
  delivered: boolean;
  /** Local development only (no mail server). */
  devLink?: string;
}

export interface InvitationLookup {
  email: string;
  name: string | null;
  role: TeamRole;
  companyName: string | null;
  expiresAt: string;
  accessExpiresAt: string | null;
}

/* ===================== Phase 5: inventory, notifications, customers, billing ===================== */

export type StockStatus = "untracked" | "ok" | "low" | "critical" | "out";
export type StockMovementKind = "sale" | "refund" | "receive" | "adjust" | "count" | "waste";

export interface InventoryItem {
  productId: string;
  name: string;
  barcode: string;
  productCode: string | null;
  unit: string;
  categoryId: string;
  isActive: boolean;
  trackStock: boolean;
  stockQuantity: number;
  lowStockThreshold: number | null;
  /** Second, lower level (red); below the low-stock level (yellow). */
  criticalStockThreshold?: number | null;
  /** Last stock movement or stock-settings change. */
  stockUpdatedAt?: string | null;
  purchasePrice: number;
  salePrice: number;
  stockValue: number;
  status: StockStatus;
}

export interface InventoryListResponse {
  items: InventoryItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  summary: { trackedCount: number; criticalCount?: number; lowCount: number; outCount: number; stockValue: number };
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string | null;
  kind: StockMovementKind;
  quantity: number;
  balanceAfter: number;
  /** Buy price per unit excl. VAT (goods received), when one was entered. */
  unitCost?: number | null;
  reason: string | null;
  transactionId: string | null;
  createdByUserId: string | null;
  createdAt: string;
}

export interface StockMovementListResponse {
  items: StockMovement[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export type NotificationType =
  | "low_stock"
  | "critical_stock"
  | "out_of_stock"
  | "shift_difference"
  | "register_offline"
  | "trial_ending"
  | "trial_expired"
  | "invoice_issued"
  | "invoice_overdue"
  | "low_margin"
  | "team_access_expired"
  | "device_inactive"
  | "accounting_failed"
  | "accounting_disconnected";

export interface AppNotification {
  id: string;
  type: NotificationType | string;
  severity: "info" | "warning" | "critical";
  /** English fallback; the portal renders `type` + `data` in the user's language. */
  title: string;
  body: string;
  link: string | null;
  data: Record<string, string | number | null>;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResponse {
  items: AppNotification[];
  unreadCount: number;
}

export interface Customer {
  id: string;
  customerNumber: number;
  name: string;
  email: string | null;
  phone: string | null;
  notes: string;
  marketingConsent: boolean;
  marketingConsentAt: string | null;
  pointsBalance: number;
  totalSpent: number;
  visitCount: number;
  lastVisitAt: string | null;
  anonymized: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LoyaltyLedgerEntry {
  id: string;
  kind: "earn" | "reverse" | "redeem" | "adjust";
  points: number;
  balanceAfter: number;
  transactionId: string | null;
  reason: string | null;
  createdAt: string;
}

export interface CustomerDetail extends Customer {
  ledger: LoyaltyLedgerEntry[];
  receipts: { id: string; receiptNumber: number; transactionDatetime: string; amountDue: number; status: PosTransaction["status"]; isRefund: boolean }[];
}

export interface CustomerListResponse {
  items: Customer[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface LoyaltySettings {
  enabled: boolean;
  pointsPerDkk: number;
  rewardThresholdPoints: number;
  rewardDescription: string;
  updatedAt: string | null;
}

export type PlanCode = string;
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled" | "expired";
export interface PlanLimits {
  registers: number | null;
  branches: number | null;
  staff: number | null;
  teamMembers: number | null;
}

export interface BillingPlan {
  code: PlanCode;
  name: string;
  price: number;
  priceInclVat: number;
  /** Null: the plan is only sold by the month. */
  yearlyPrice: number | null;
  yearlyPriceInclVat: number | null;
  /** Per month, for each register above the included number; null: not sold. */
  extraRegisterPrice: number | null;
  features: string[];
  limits: PlanLimits;
}

export type BillingInterval = "month" | "year";

export interface Subscription {
  plan: PlanCode;
  planName: string;
  status: SubscriptionStatus;
  billingInterval: BillingInterval;
  provider: string;
  trialEndsAt: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
}

export interface BillingInvoice {
  id: string;
  invoiceNumber: string;
  plan: PlanCode;
  description: string;
  periodStart: string;
  periodEnd: string;
  net: number;
  vatRate: number;
  vat: number;
  gross: number;
  currency: string;
  status: "open" | "paid" | "void";
  issuedAt: string;
  dueAt: string;
  paidAt: string | null;
  overdue: boolean;
}

export interface BillingOverview {
  subscription: Subscription;
  active: boolean;
  limits: PlanLimits;
  usage: { registers: number; branches: number; staff: number; teamMembers: number };
  plans: BillingPlan[];
  invoices: BillingInvoice[];
  provider: { name: string; label: string; simulated: boolean };
  trialDays: number;
}
