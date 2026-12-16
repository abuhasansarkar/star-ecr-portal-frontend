"use client";

import Link from "next/link";
import { useAuth } from "@/hooks";
import { useT } from "@/i18n";
import { formatDate } from "@/utils/format";

/** Shown on every page while StarPay has suspended or closed the account. */
export default function RestrictionNotice() {
  const { t } = useT();
  const { user, restriction } = useAuth();
  if (!restriction) return null;
  return (
    <div role="alert" className="border-b border-error/30 bg-error-subtle px-4 py-3 text-xs text-error-foreground sm:px-6 lg:px-8">
      <strong>
        {restriction.status === "closed" ? t("StarPay closed this account on {date}.", { date: formatDate(restriction.since) }) : t("StarPay suspended this account on {date}.", { date: formatDate(restriction.since) })}
      </strong>{" "}
      {t("Reason:")} {restriction.reason}{" "}
      {t("New sales and pairing are blocked. Refunds, daily closing, pending payments, history and invoices still work.")}{" "}
      {user?.role === "team" ? null : (
        <Link href="/dashboard/support" className="font-semibold underline">
          {t("Contact support")}
        </Link>
      )}
    </div>
  );
}
