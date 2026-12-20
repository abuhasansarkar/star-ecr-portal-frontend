"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  User,
  Session,
  MerchantSignupRequest,
  OtpType,
  CryptoWhitelistCheckResult,
  AccountRestriction,
} from "../types/api";
import { api, SESSION_EXPIRED_EVENT } from "../lib/api";
import { getErrorMessage, getErrorStatus } from "../utils/format";

import { useT } from "@/i18n";
import { permissionsFor } from "@/utils/permissions";
interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  error: string | null;
  /** The last session ended on its own (expired or signed out elsewhere). */
  sessionExpired: boolean;
  /** The server could not be reached, so it is unknown whether someone is signed in. */
  unreachable: boolean;
  /** Why this team member may not use the portal any more, or null. */
  accessDenied: string | null;
  /** StarPay has suspended or closed this merchant account, or null. */
  restriction: AccountRestriction | null;
  /** Resolves with twoFactorRequired when the account needs an authenticator code next, otherwise with who signed in. */
  signIn: (email: string, password: string) => Promise<{ twoFactorRequired: boolean; user?: User | null }>;
  /** Completes a 2FA sign-in with an authenticator code or a backup code. */
  completeTwoFactor: (code: string, options?: { backupCode?: boolean; trustDevice?: boolean }) => Promise<User | null>;
  signOut: () => Promise<void>;
  signUp: (data: MerchantSignupRequest) => Promise<void>;
  sendOtp: (email: string, type: OtpType) => Promise<void>;
  verifyOtp: (email: string, otp: string) => Promise<void>;
  resetPasswordWithOtp: (email: string, otp: string, password: string) => Promise<void>;
  checkCryptoWhitelist: (email: string) => Promise<CryptoWhitelistCheckResult>;
  /** Loads the profile again; null when nobody is signed in or the server gave no answer. */
  refreshUser: () => Promise<User | null>;
  clearError: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

type SessionState = { user: User | null; session: Session | null; accessDenied?: string; restriction?: AccountRestriction | null };

/** A failure that says nothing about the session: no connection, a timeout or a server error. */
const isOutage = (err: unknown) => {
  const status = getErrorStatus(err);
  return status === 0 || status === 429 || status >= 500;
};

/** Who is signed in, or "unreachable" when the server gave no answer. */
async function fetchCurrentSessionState(): Promise<SessionState | "unreachable"> {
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
          restriction: profileRes.data.restriction,
        };
      }
    } catch (err: unknown) {
      // Without the profile a team member looks like a new merchant (no CVR), so don't guess.
      if (isOutage(err)) return "unreachable";
      if (getErrorStatus(err) === 401) return { user: null, session: null };
      // A team member whose access was removed, paused or has ended.
      if (getErrorStatus(err) === 403 && sessionRes.user.role === "team") {
        return { user: sessionRes.user, session: sessionRes.session, accessDenied: getErrorMessage(err) };
      }
    }

    return { user: sessionRes.user, session: sessionRes.session };
  } catch (err: unknown) {
    return isOutage(err) ? "unreachable" : { user: null, session: null };
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { t } = useT();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [unreachable, setUnreachable] = useState(false);
  const [accessDenied, setAccessDenied] = useState<string | null>(null);
  const [restriction, setRestriction] = useState<AccountRestriction | null>(null);

  const clearError = useCallback(() => setError(null), []);

  // Silent refresh: keeps the current UI mounted (no global spinner) while the profile reloads.
  // While the server cannot be reached, whoever is signed in stays signed in.
  const applyState = useCallback((state: SessionState | "unreachable") => {
    setUnreachable(state === "unreachable");
    if (state === "unreachable") return;
    setUser(state.user);
    setSession(state.session);
    setAccessDenied(state.accessDenied ?? null);
    setRestriction(state.restriction ?? null);
    if (state.user) setSessionExpired(false);
  }, []);

  const refreshUser = useCallback(async () => {
    const state = await fetchCurrentSessionState();
    applyState(state);
    return state === "unreachable" ? null : state.user;
  }, [applyState]);

  // Any authenticated API call that comes back 401 means the session cookie is gone or expired.
  // Dropping local state lets the route guards redirect to /login instead of showing broken pages.
  useEffect(() => {
    const handleExpired = () => {
      setUser(null);
      setSession(null);
      setSessionExpired(true);
      setError(t("Your session has expired. Please sign in again."));
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
  }, [t]);

  useEffect(() => {
    let active = true;
    fetchCurrentSessionState()
      .then((state) => {
        if (active) applyState(state);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyState]);

  const signIn = async (email: string, password: string) => {
    setError(null);
    setSessionExpired(false);
    try {
      const res = await api.auth.signIn(email, password);
      if (res?.twoFactorRedirect) return { twoFactorRequired: true };
      return { twoFactorRequired: false, user: await refreshUser() };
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
    return refreshUser();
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
        sessionExpired,
        unreachable,
        accessDenied,
        restriction,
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

/** What the signed-in person may do (see utils/permissions). Everything, outside an AuthProvider. */
export function usePermissions() {
  return permissionsFor(useOptionalAuth()?.user);
}

/**
 * Supervisors record stock movements but may not change stock settings or a product's purchase
 * price (the API refuses those). Owners and other roles can.
 */
export function useCanEditStockSettings() {
  const user = useOptionalAuth()?.user;
  return !(user?.role === "team" && user?.teamRole === "supervisor");
}
