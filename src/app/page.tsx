"use client";

import Link from "next/link";
import { useAuth } from "@/hooks";

export default function HomePage() {
  const { user } = useAuth();

  return (
    <div className="flex flex-col min-h-screen bg-background relative overflow-hidden">
      {/* Background radial glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[450px] bg-accent/5 rounded-full blur-3xl pointer-events-none" />

      {/* Hero Section */}
      <section className="relative z-10 flex flex-col items-center justify-center px-4 pt-20 pb-16 sm:pt-28 sm:pb-24 text-center max-w-5xl mx-auto">
        {/* Live System Badge */}
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-4 py-1.5 text-xs font-semibold text-foreground shadow-xs backdrop-blur-sm mb-6">
          <span className="h-2 w-2 rounded-full bg-success animate-pulse" />
          <span>Official Danish Business Authority (Virk) API Integrated</span>
        </div>

        {/* Hero Title */}
        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-foreground leading-[1.08] max-w-4xl">
          The next-generation <br className="hidden sm:inline" />
          <span className="bg-gradient-to-r from-accent via-indigo-500 to-sky-500 bg-clip-text text-transparent">
            Danish Merchant Portal
          </span>
        </h1>

        {/* Subtitle */}
        <p className="mt-6 text-base sm:text-lg text-foreground-muted max-w-2xl leading-relaxed">
          Automate Danish company verification via Erhvervsstyrelsen Virk registry, onboard pre-approved
          crypto merchants, and secure transactions with enterprise Better Auth authentication.
        </p>

        {/* Action Buttons */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto">
          {user ? (
            <Link
              href="/dashboard"
              className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-accent px-8 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-accent/90 transition-all hover:shadow-md"
            >
              Open Merchant Dashboard →
            </Link>
          ) : (
            <>
              <Link
                href="/signup"
                className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-accent px-8 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-accent/90 transition-all hover:shadow-md"
              >
                Register Merchant Account →
              </Link>
              <Link
                href="/login"
                className="w-full sm:w-auto flex items-center justify-center rounded-xl border border-border bg-card px-8 py-3.5 text-sm font-semibold text-foreground hover:bg-card-hover transition-colors"
              >
                Sign In
              </Link>
            </>
          )}
        </div>

        {/* Trust Stats Bar */}
        <div className="mt-16 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-8 w-full border-y border-border py-8 text-center">
          <div>
            <div className="text-2xl sm:text-3xl font-extrabold text-foreground">8-Digit</div>
            <div className="text-xs text-foreground-muted mt-1">CVR Auto-Verification</div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-extrabold text-foreground">&lt; 300ms</div>
            <div className="text-xs text-foreground-muted mt-1">Virk Registry Response</div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-extrabold text-foreground">100%</div>
            <div className="text-xs text-foreground-muted mt-1">Active Status Validation</div>
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-extrabold text-foreground">DKK &amp; Crypto</div>
            <div className="text-xs text-foreground-muted mt-1">Dual Payment Rails</div>
          </div>
        </div>
      </section>

      {/* Feature Capabilities Grid */}
      <section className="relative z-10 max-w-6xl mx-auto px-4 py-16">
        <div className="text-center mb-12">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">
            Built for Nordic and International Businesses
          </h2>
          <p className="text-sm text-foreground-muted mt-2">
            Fully automated onboarding pipeline with strict compliance safeguards
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {/* Card 1 */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-accent/40 transition-all hover:shadow-sm space-y-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/10 text-accent text-2xl font-bold">
              🏛️
            </div>
            <h3 className="text-lg font-bold text-foreground">Live Danish CVR Sync</h3>
            <p className="text-xs text-foreground-muted leading-relaxed">
              Real-time Elasticsearch integration with Erhvervsstyrelsen distribution API. Auto-populates official company name, street address, and postal code.
            </p>
          </div>

          {/* Card 2 */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-accent/40 transition-all hover:shadow-sm space-y-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-warning/10 text-warning text-2xl font-bold">
              ⚡
            </div>
            <h3 className="text-lg font-bold text-foreground">Crypto Whitelist Bypass</h3>
            <p className="text-xs text-foreground-muted leading-relaxed">
              Authorizes international crypto merchants without Danish registration to onboard using code <code className="font-mono font-bold text-xs">00000000</code> under whitelist rules.
            </p>
          </div>

          {/* Card 3 */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-accent/40 transition-all hover:shadow-sm space-y-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-success/10 text-success text-2xl font-bold">
              🔒
            </div>
            <h3 className="text-lg font-bold text-foreground">Active Business Safeguard</h3>
            <p className="text-xs text-foreground-muted leading-relaxed">
              Detects dissolved, bankrupt, or inactive companies (status codes OPLØST, KONKURS) in real-time, blocking unauthorized onboarding attempts.
            </p>
          </div>

          {/* Card 4 */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-accent/40 transition-all hover:shadow-sm space-y-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/10 text-accent text-2xl font-bold">
              🔑
            </div>
            <h3 className="text-lg font-bold text-foreground">Email OTP &amp; Google OAuth</h3>
            <p className="text-xs text-foreground-muted leading-relaxed">
              Complete authentication flow powered by Better Auth: 6-digit email verification OTPs, password reset, and one-click Google OAuth sign-in.
            </p>
          </div>

          {/* Card 5 */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-accent/40 transition-all hover:shadow-sm space-y-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/10 text-accent text-2xl font-bold">
              🛡️
            </div>
            <h3 className="text-lg font-bold text-foreground">One Account Per Company</h3>
            <p className="text-xs text-foreground-muted leading-relaxed">
              Database-level partial unique index ensures each registered CVR can only be claimed once, preventing corporate identity theft.
            </p>
          </div>

          {/* Card 6 */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-xs hover:border-accent/40 transition-all hover:shadow-sm space-y-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/10 text-accent text-2xl font-bold">
              📊
            </div>
            <h3 className="text-lg font-bold text-foreground">Merchant Operations Portal</h3>
            <p className="text-xs text-foreground-muted leading-relaxed">
              Responsive dashboard with dark/light mode, company profile inspection, crypto whitelist controls, and transaction monitoring.
            </p>
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="relative z-10 max-w-5xl mx-auto px-4 py-16 text-center">
        <div className="rounded-3xl border border-border bg-gradient-to-b from-card to-background-subtle p-8 sm:p-12 shadow-sm space-y-6">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-foreground tracking-tight">
            Ready to start accepting payments?
          </h2>
          <p className="text-sm sm:text-base text-foreground-muted max-w-xl mx-auto">
            Join merchants verifying their Danish businesses in seconds with StarPay.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/signup"
              className="w-full sm:w-auto rounded-xl bg-accent px-8 py-3 text-sm font-semibold text-white shadow-xs hover:bg-accent/90 transition-colors"
            >
              Get Started with CVR →
            </Link>
            <Link
              href="/login"
              className="w-full sm:w-auto rounded-xl border border-border bg-card px-8 py-3 text-sm font-semibold text-foreground hover:bg-card-hover transition-colors"
            >
              Sign In to Portal
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
