"use client";

import React, { useState } from "react";
import { useAuth } from "@/hooks";
import { useT } from "@/i18n";
import { Button } from "@/components/ui/primitives";

/** Shown instead of the sign-in page when the server cannot be reached: the person is not signed out. */
export default function ConnectionProblem() {
  const { t } = useT();
  const { refreshUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    setBusy(true);
    try {
      await refreshUser();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6">
      <div role="alert" className="max-w-sm space-y-3 text-center">
        <h1 className="text-lg font-bold text-foreground">{t("StarPay cannot be reached")}</h1>
        <p className="text-sm text-foreground-muted">{t("Check your internet connection and try again. You are still signed in.")}</p>
        <Button onClick={retry} busy={busy} busyLabel={t("Trying again...")}>
          {t("Try again")}
        </Button>
      </div>
    </div>
  );
}
