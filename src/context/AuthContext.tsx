"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  User,
  Session,
  MerchantSignupRequest,
  OtpType,
  CryptoWhitelistCheckResult,
} from "../types/api";
import { api, SESSION_EXPIRED_EVENT } from "../lib/api";
import { getErrorMessage } from "../utils/format";

import { useT } from "@/i18n";
interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  error: string | null;
  /** Resolves with twoFactorRequired when the account needs an authenticator code next. */
  signIn: (email: string, password: string) => Promise<{ twoFactorRequired: boolean }>;
  /** Completes a 2FA sign-in with an authenticator code or a backup code. */
  completeTwoFactor: (code: string, options?: { backupCode?: boolean; trustDevice?: boolean }) => Promise<void>;
  signOut: () => Promise<void>;
  signUp: (data: MerchantSignupRequest) => Promise<void>;
  sendOtp: (email: string, type: OtpType) => Promise<void>;
  verifyOtp: (email: string, otp: string) => Promise<void>;
  resetPasswordWithOtp: (email: string, otp: string, password: string) => Promise<void>;
  checkCryptoWhitelist: (email: string) => Promise<CryptoWhitelistCheckResult>;
  refreshUser: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function fetchCurrentSessionState(): Promise<{ user: User | null; session: Session | null }> {
  try {
    const sessionRes = await api.auth.getSession();
    if (!sessionRes || !sessionRes.user) {
      return { user: null, session: null };
    }

    try {
      const profileRes = await api.profile.getMe();
      if (profileRes?.data?.user) {
        return {
          user: profileRes.data.user,
          session: profileRes.data.session || sessionRes.session,
        };
      }
    } catch {
      // Fallback to basic session data if /me has a transient failure
    }

    return { user: sessionRes.user, session: sessionRes.session };
  } catch {
    return { user: null, session: null };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { t } = useT();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  // Silent refresh: keeps the current UI mounted (no global spinner) while the profile reloads.
  const refreshUser = useCallback(async () => {
    const state = await fetchCurrentSessionState();
    setUser(state.user);
    setSession(state.session);
  }, []);

  // Any authenticated API call that comes back 401 means the session cookie is gone or expired.
  // Dropping local state lets the route guards redirect to /login instead of showing broken pages.
  useEffect(() => {
    const handleExpired = () => {
      setUser(null);
      setSession(null);
      setError(t("Your session has expired. Please sign in again."));
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
  }, [t]);

  useEffect(() => {
    let active = true;
    fetchCurrentSessionState()
      .then((state) => {
        if (!active) return;
        setUser(state.user);
        setSession(state.session);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    setError(null);
    try {
      const res = await api.auth.signIn(email, password);
      if (res?.twoFactorRedirect) return { twoFactorRequired: true };
      await refreshUser();
      return { twoFactorRequired: false };
    } catch (err: unknown) {
      const msg = getErrorMessage(err, t("Failed to sign in"));
      setError(msg);
      throw err;
    }
  };

  const completeTwoFactor = async (code: string, options: { backupCode?: boolean; trustDevice?: boolean } = {}) => {
    setError(null);
    const clean = code.trim();
    if (options.backupCode) await api.auth.verifyBackupCode(clean, Boolean(options.trustDevice));
    else await api.auth.verifyTotp(clean.replace(/\s/g, ""), Boolean(options.trustDevice));
    await refreshUser();
  };

  const signOut = async () => {
    setError(null);
    try {
      await api.auth.signOut();
    } catch {
      // Clear local auth state cleanly even if the backend request fails
    } finally {
      setUser(null);
      setSession(null);
    }
  };

  const signUp = async (data: MerchantSignupRequest) => {
    setError(null);
    try {
      // Do not populate `user` in auth state until email OTP verification succeeds
      await api.merchant.signup(data);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, t("Failed to sign up"));
      setError(msg);
      throw err;
    }
  };

  const sendOtp = async (email: string, type: OtpType) => {
    setError(null);
    try {
      await api.otp.send(email, type);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, t("Failed to send OTP"));
      setError(msg);
      throw err;
    }
  };

  const verifyOtp = async (email: string, otp: string) => {
    setError(null);
    try {
      await api.otp.verify(email, otp);
      await refreshUser();
    } catch (err: unknown) {
      const msg = getErrorMessage(err, t("Failed to verify OTP"));
      setError(msg);
      throw err;
    }
  };

  const resetPasswordWithOtp = async (email: string, otp: string, password: string) => {
    setError(null);
    try {
      await api.otp.resetPasswordWithOtp(email, otp, password);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, t("Failed to reset password"));
      setError(msg);
      throw err;
    }
  };

  const checkCryptoWhitelist = async (email: string): Promise<CryptoWhitelistCheckResult> => {
    setError(null);
    try {
      const res = await api.whitelist.check(email);
      return res.data;
    } catch (err: unknown) {
      const msg = getErrorMessage(err, t("Failed to check crypto whitelist"));
      setError(msg);
      throw err;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        isLoading,
        error,
        signIn,
        completeTwoFactor,
        signOut,
        signUp,
        sendOtp,
        verifyOtp,
        resetPasswordWithOtp,
        checkCryptoWhitelist,
        refreshUser,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

/** Like useAuth, but returns null outside an AuthProvider (for shared components and tests). */
export function useOptionalAuth() {
  return useContext(AuthContext) ?? null;
}

/**
 * Supervisors record stock movements but may not change stock settings or a product's purchase
 * price (the API refuses those). Owners and other roles can.
 */
export function useCanEditStockSettings() {
  const user = useOptionalAuth()?.user;
  return !(user?.role === "team" && user?.teamRole === "supervisor");
}
