"use client";

import { useCallback, useState } from "react";
import { CvrLookupResult } from "@/types/api";
import { api, ApiError } from "@/lib/api";

interface UseCvrReturn {
  lookupCvr: (cvr: string) => Promise<CvrLookupResult>;
  isLoading: boolean;
  error: string | null;
  clearError: () => void;
}

export function useCvr(): UseCvrReturn {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clearError = () => setError(null);

  const lookupCvr = useCallback(async (cvr: string): Promise<CvrLookupResult> => {
    setError(null);
    setIsLoading(true);
    try {
      const response = await api.cvr.lookup(cvr);
      return response.data;
    } catch (err: any) {
      const msg = err instanceof ApiError ? err.message : "Failed to lookup CVR";
      setError(msg);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    lookupCvr,
    isLoading,
    error,
    clearError,
  };
}