"use client";

import { useEffect } from "react";

const APP_NAME = "StarPay";

/** Sets the browser tab title to "<title> · StarPay" (already translated by the caller). */
export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    if (!title) return;
    document.title = `${title} · ${APP_NAME}`;
  }, [title]);
}
