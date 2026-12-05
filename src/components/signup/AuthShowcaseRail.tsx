"use client";

import React from "react";
import Link from "next/link";

import { useT } from "@/i18n";
const PORTAL_CAPABILITIES = [
  {
    title: "Danish CVR Verification",
    description: "Real-time Erhvervsstyrelsen Virk lookup auto-populates company name and registered address.",
    iconColor: "text-sky-400",
    icon: "✓",
  },
  {
    title: "International Merchants",
    description: "Businesses without a Danish CVR can onboard with code 00000000 after StarPay has checked and approved them.",
    iconColor: "text-amber-400",
    icon: "🌍",
  },
  {
    title: "Email OTP & Google SSO",
    description: "Verified merchant accounts with 6-digit email OTP verification and Google Workspaces sign-in.",
    iconColor: "text-emerald-400",
    icon: "🔑",
  },
  {
    title: "Unified Merchant Workspace",
    description: "Manage product catalog, categories, staff members, payments, and company operations.",
    iconColor: "text-indigo-400",
    icon: "⊞",
  },
];

export default function AuthShowcaseRail({ mode = "signup" }: { mode?: "signup" | "login" }) {
  const { t } = useT();
  const isLogin = mode === "login";

  return (
    <aside className="relative hidden lg:flex lg:w-[44%] xl:w-[42%] flex-col justify-between bg-[#070b14] text-white p-8 xl:p-11 border-r border-slate-800/80 overflow-hidden">
      <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-indigo-600/20 blur-3xl" />
      <div className="pointer-events-none absolute bottom-10 right-0 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />

      <div className="relative z-10 space-y-8 my-auto">
        <Link href="/" className="inline-flex items-center gap-3 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white font-black text-lg shadow-lg shadow-indigo-500/25 transition-transform group-hover:scale-105">
            ★
          </div>
          <div>
            <div className="text-lg font-extrabold tracking-tight text-white leading-none">StarPay</div>
            <div className="text-[10px] font-bold tracking-[0.18em] text-slate-400 uppercase mt-1">
              {t("Merchant Portal")}
            </div>
          </div>
        </Link>

        <div className="space-y-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-700/80 bg-slate-900/90 px-3 py-1 text-xs font-semibold text-slate-200">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {t("Erhvervsstyrelsen Virk API")}
          </span>

          <h2 className="text-4xl xl:text-[42px] font-extrabold tracking-tight leading-[1.08] text-white">
            {isLogin ? t("Welcome back.") : t("Accept payments.")}
            <br />
            <span className="bg-gradient-to-r from-indigo-400 via-sky-300 to-indigo-300 bg-clip-text text-transparent">
              {isLogin ? t("Manage your business.") : t("Move business forward.")}
            </span>
          </h2>

          <p className="text-sm text-slate-400 leading-relaxed max-w-md">
            {isLogin
              ? t("Sign in to manage your verified Danish merchant account, product catalog, and daily operations.") : t("Onboard your Danish business with instant CVR verification, or as an approved international merchant.")}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {PORTAL_CAPABILITIES.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-4 space-y-1.5"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <span className={item.iconColor}>{item.icon}</span>
                <span>{t(item.title)}</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{t(item.description)}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="relative z-10 pt-6 text-xs text-slate-500">
        {t("© 2026 StarPay Merchant Portal")}
      </div>
    </aside>
  );
}
