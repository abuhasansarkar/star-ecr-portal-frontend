export interface ApiResponse<T = any> {
  statusCode: number;
  data: T;
  message: string;
  success: boolean;
}

export interface ApiErrorResponse {
  statusCode: number;
  message: string;
  errors?: any[];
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
  id: string;
  email: string;
  merchantName: string;
  notes?: string | null;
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
  role?: string | null;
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

export interface MerchantProfileResponse {
  user: User;
  session?: Session;
}

export interface HealthCheckResponse {
  status: string;
  uptime: number;
  timestamp: string;
}

