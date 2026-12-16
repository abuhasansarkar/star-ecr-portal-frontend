/**
 * SKAT fiscal records signed on the till (Topwise T1). Request types follow
 * starpay-skat-backend-postgres-guide.md, section 2, and are shared with the till app.
 * Amounts are decimal strings with exactly 4 decimals, because that text is what the till signs.
 */
export type SkatTransactionType = "SALE" | "RETURN" | "TRAINING" | "COPY";
export type SkatLineType = "SALE" | "RETURN" | "DISCOUNT" | "DEPOSIT";
export type SkatTaxCode = "S" | "E" | "Z"; // S = 25% Standard Moms, E = Exempt, Z = Zero-rated / Pant
export type SkatPaymentSaftCode = "CASH" | "CARD" | "MOBILE" | "VOUCHER" | "OTHER";
export type SkatSignatureAlgorithm = "SHA256withRSA" | "SHA256withECDSA";
export type SkatEventType =
  | "NO_SALE_DRAWER_OPEN"
  | "VOID_TRANSACTION"
  | "PRICE_OVERRIDE"
  | "MANUAL_DISCOUNT"
  | "RECEIPT_REPRINT"
  | "X_REPORT"
  | "TRAINING_MODE_ON"
  | "TRAINING_MODE_OFF"
  | "OFFLINE_MODE_START"
  | "OFFLINE_MODE_END"
  | "SYSTEM_CLOCK_CHANGE"
  | "REGISTER_STARTUP"
  | "REGISTER_SHUTDOWN";
export type SkatAuditCategory =
  | "CERTIFICATE_REGISTERED"
  | "CERTIFICATE_ROTATED"
  | "MERCHANT_CVR_SNAPSHOT"
  | "REGISTER_INITIALIZED"
  | "SOFTWARE_VERSION_UPDATE"
  | "TAX_RATE_CONFIG_CHANGE"
  | "SIGNATURE_CHAIN_GAP_ALERT";

export interface SkatTransactionLinePayload {
  lineNumber: number;
  lineType: SkatLineType;
  productId?: string | null;
  productCode: string;
  productName: string;
  revenueAccountCode: string;
  quantity: string; // Decimal string e.g. "2.0000"
  unitPrice: string; // Decimal string e.g. "40.0000"
  isTaxInclusive: boolean;
  taxCode: SkatTaxCode;
  vatRate: string; // Decimal string e.g. "25.0000"
  discountAmount: string; // Decimal string e.g. "0.0000"
  lineNetAmount: string;
  lineVatAmount: string;
  lineGrossAmount: string;
}

export interface SkatTransactionPaymentPayload {
  paymentSequence: number;
  paymentMethodId?: string | null;
  paymentMethodCode: string;
  paymentTypeSaftCode: SkatPaymentSaftCode;
  currencyCode: string;
  amount: string;
  tenderedAmount: string;
  changeAmount: string;
  roundingAmount: string;
  externalReference?: string | null;
  paymentIntentId?: string | null;
}

export interface SkatCreateTransactionRequest {
  clientTransactionId: string;
  merchantId: string;
  branchId: string;
  deviceId: string;
  staffUserId?: string | null;
  shiftId?: string | null;
  staffSessionId?: string | null;
  customerId?: string | null;
  customerReference?: string | null;

  sequenceNumber: number;
  receiptNumber: string; // e.g. "ECR1-000001"
  zReportNumber: number;

  transactionType: SkatTransactionType;
  isTraining: boolean;
  ecrTransactionAt: string; // ISO-8601 UTC timestamp

  currencyCode: string;
  totalNetAmount: string;
  totalVatAmount: string;
  totalGrossAmount: string;

  signature: string;
  previousSignature: string;
  signatureAlgorithm: SkatSignatureAlgorithm;
  certificateSerialNumber: string;
  softwareVersion: string;

  lines: SkatTransactionLinePayload[];
  payments: SkatTransactionPaymentPayload[];
}

export interface SkatCreateJournalEventRequest {
  clientEventId: string;
  merchantId: string;
  branchId: string;
  deviceId: string;
  staffUserId?: string | null;
  eventSequenceNumber: number;
  eventNumberFormatted: string;
  eventType: SkatEventType;
  ecrEventAt: string;
  /** Whole numbers only: send amounts as decimal strings. */
  eventPayload: Record<string, unknown>;
  signature: string;
  previousSignature: string;
  certificateSerialNumber: string;
  softwareVersion: string;
}

export interface SkatCreateZReportRequest {
  clientZReportId: string;
  merchantId: string;
  branchId: string;
  deviceId: string;
  staffUserId?: string | null;
  zReportNumber: number;
  zReportFormatted: string;
  periodStartAt: string;
  periodEndAt: string;
  ecrGeneratedAt: string;
  startTransactionSeq?: number | null;
  endTransactionSeq?: number | null;
  transactionCount: number;
  returnCount: number;
  voidCount: number;
  drawerOpenCount: number;
  periodNetSales: string;
  periodVatSales: string;
  periodGrossSales: string;
  periodGrossReturns: string;
  periodRoundingTotal: string;
  grandTotalGrossSales: string;
  grandTotalGrossReturns: string;
  grandTotalNetCumulative: string;
  vatBreakdown: Record<string, unknown>[];
  paymentBreakdown: Record<string, unknown>[];
  cashDrawerSummary: Record<string, unknown>;
  signature: string;
  previousSignature: string;
  certificateSerialNumber: string;
  softwareVersion: string;
}

// ---------------------------------------------------------------------------
// Stored records, as the portal reads them
// ---------------------------------------------------------------------------

interface SkatStored {
  id: string;
  registerName: string | null;
  registerPrefix: string | null;
}

export type SkatTransaction = SkatStored & { syncedAt: string } & Omit<SkatCreateTransactionRequest, "lines" | "payments">;
export type SkatJournalEvent = SkatStored & { syncedAt: string } & SkatCreateJournalEventRequest;
export type SkatZReport = SkatStored & { syncedAt: string } & SkatCreateZReportRequest;

export type SkatTransactionDetail = Omit<SkatTransaction, "registerName" | "registerPrefix"> & {
  lines: (SkatTransactionLinePayload & { id: string })[];
  payments: (SkatTransactionPaymentPayload & { id: string })[];
};

export interface SkatAuditLog extends SkatStored {
  merchantId: string;
  branchId: string | null;
  deviceId: string | null;
  actorUserId: string | null;
  auditCategory: SkatAuditCategory;
  recordedAt: string;
  certificateSerialNumber: string | null;
  certificatePublicKeyPem: string | null;
  certificateValidFrom: string | null;
  certificateValidTo: string | null;
  merchantCvr: string | null;
  merchantCompanyName: string | null;
  branchAddressSnapshot: Record<string, unknown> | null;
  auditDetails: Record<string, unknown>;
}

export interface SkatList<T> {
  items: T[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface SkatListParams {
  page?: number;
  limit?: number;
  deviceId?: string;
}

export interface SkatChainResult {
  valid: boolean;
  checked: number;
  brokenAt: {
    sequence: number;
    number: string;
    reason: "SEQUENCE_GAP" | "CHAIN_BROKEN" | "INVALID_SIGNATURE";
  } | null;
}

export interface SkatVerifyResult {
  valid: boolean;
  registers: {
    deviceId: string;
    registerName: string;
    registerPrefix: string | null;
    transactions: SkatChainResult;
    events: SkatChainResult;
    zReports: SkatChainResult;
  }[];
}
