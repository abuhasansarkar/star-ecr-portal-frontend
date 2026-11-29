"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  User,
  Session,
  MerchantSignupRequest,
  OtpType,
  CryptoWhitelistCheckResult,
} from "../types/api";
import { api, ApiError } from "../lib/api";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const refreshUser = useCallback(async () => {
    try {
      setIsLoading(true);
      // 1. Check active session via native Better Auth (returns 200 with null when not signed in)
      const sessionRes = await api.auth.getSession();
      if (!sessionRes || !sessionRes.user) {
        setUser(null);
        setSession(null);
        return;
      }

      // 2. If authenticated, fetch full merchant profile with Danish CVR company data
      try {
        const profileRes = await api.profile.getMe();
        if (profileRes?.data?.user) {
          setUser(profileRes.data.user);
          setSession(profileRes.data.session || sessionRes.session);
          return;
        }
      } catch {
        // Fallback to basic session data if /me has a transient failure
      }

      setUser(sessionRes.user);
      setSession(sessionRes.session);
    } catch {
      setUser(null);
      setSession(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const signIn = async (email: string, password: string) => {
    setError(null);
    try {
      await api.auth.signIn(email, password);
      await refreshUser();
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Failed to sign in";
      setError(msg);
      throw err;
    }
  };

  const signOut = async () => {
    setError(null);
    try {
      await api.auth.signOut();
      setUser(null);
      setSession(null);
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Failed to sign out";
      setError(msg);
      throw err;
    }
  };

  const signUp = async (data: MerchantSignupRequest) => {
    setError(null);
    try {
      const response = await api.merchant.signup(data);
      if (response?.data?.user) {
        setUser(response.data.user);
      }
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Failed to sign up";
      setError(msg);
      throw err;
    }
  };

  const sendOtp = async (email: string, type: OtpType) => {
    setError(null);
    try {
      await api.otp.send(email, type);
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Failed to send OTP";
      setError(msg);
      throw err;
    }
  };

  const verifyOtp = async (email: string, otp: string) => {
    setError(null);
    try {
      await api.otp.verify(email, otp);
      await refreshUser();
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Failed to verify OTP";
      setError(msg);
      throw err;
    }
  };

  const resetPasswordWithOtp = async (email: string, otp: string, password: string) => {
    setError(null);
    try {
      await api.otp.resetPasswordWithOtp(email, otp, password);
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Failed to reset password";
      setError(msg);
      throw err;
    }
  };

  const checkCryptoWhitelist = async (email: string): Promise<CryptoWhitelistCheckResult> => {
    setError(null);
    try {
      const res = await api.whitelist.check(email);
      return res.data;
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Failed to check crypto whitelist";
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
