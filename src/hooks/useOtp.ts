"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { getErrorMessage } from "@/utils/format";
import type { OtpType } from "@/types/api";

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
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearError = useCallback(() => setError(null), []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startResendTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setCanResend(false);
    setResendCountdown(60);
    timerRef.current = setInterval(() => {
      setResendCountdown((prev) => {
        if (prev <= 1) {
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          setCanResend(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  const sendOtp = useCallback(
    async (email: string, type: OtpType) => {
      setError(null);
      setIsLoading(true);
      try {
        await api.otp.send(email, type);
        startResendTimer();
      } catch (err: unknown) {
        const msg = getErrorMessage(err, "Failed to send OTP");
        setError(msg);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [startResendTimer]
  );

  const verifyOtp = useCallback(async (email: string, otp: string) => {
    setError(null);
    setIsLoading(true);
    try {
      await api.otp.verify(email, otp);
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Failed to verify OTP");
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
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Invalid or expired verification code");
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
    } catch (err: unknown) {
      const msg = getErrorMessage(err, "Failed to reset password");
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
