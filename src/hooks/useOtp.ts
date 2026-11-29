"use client";

import { useCallback, useState } from "react";
import { api, ApiError } from "@/lib/api";

type OtpType = "sign-in" | "email-verification" | "forget-password" | "change-email";

interface UseOtpReturn {
  sendOtp: (email: string, type: OtpType) => Promise<void>;
  verifyOtp: (email: string, otp: string) => Promise<void>;
  verifyResetCode: (email: string, otp: string) => Promise<boolean>;
  resetPasswordWithOtp: (email: string, otp: string, password: string) => Promise<void>;
  isLoading: boolean;
  error: string | null;
  clearError: () => void;
  canResend: boolean;
  resendCountdown: number;
  startResendTimer: () => void;
}

export function useOtp(): UseOtpReturn {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canResend, setCanResend] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  const clearError = () => setError(null);

  const startResendTimer = useCallback(() => {
    setCanResend(false);
    setResendCountdown(60);
    const timer = setInterval(() => {
      setResendCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setCanResend(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  const sendOtp = useCallback(async (email: string, type: OtpType) => {
    setError(null);
    setIsLoading(true);
    try {
      await api.otp.send(email, type);
      startResendTimer();
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Failed to send OTP";
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, [startResendTimer]);

  const verifyOtp = useCallback(async (email: string, otp: string) => {
    setError(null);
    setIsLoading(true);
    try {
      await api.otp.verify(email, otp);
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Failed to verify OTP";
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const verifyResetCode = useCallback(async (email: string, otp: string) => {
    setError(null);
    setIsLoading(true);
    try {
      const res = await api.otp.verifyResetCode(email, otp);
      return res?.data?.valid ?? true;
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Invalid or expired verification code";
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const resetPasswordWithOtp = useCallback(async (email: string, otp: string, password: string) => {
    setError(null);
    setIsLoading(true);
    try {
      await api.otp.resetPasswordWithOtp(email, otp, password);
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Failed to reset password";
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    sendOtp,
    verifyOtp,
    verifyResetCode,
    resetPasswordWithOtp,
    isLoading,
    error,
    clearError,
    canResend,
    resendCountdown,
    startResendTimer,
  };
}