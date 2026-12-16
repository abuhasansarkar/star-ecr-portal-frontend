import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "../context/AuthContext";
import { ThemeProvider } from "../context/ThemeContext";
import { LanguageProvider } from "../i18n";
import { Suspense } from "react";
import RootMain from "../components/RootMain";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "StarPay - Merchant Portal",
  description: "Kasse- og betalingsportal for danske virksomheder: katalog, kasser, moms og SAF-T",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="da"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body suppressHydrationWarning className="min-h-full flex flex-col bg-background text-foreground antialiased selection:bg-accent selection:text-white">
        <Script id="starpay-theme-init" strategy="beforeInteractive">
          {`try { const saved = localStorage.getItem('starpay-theme'); const isDark = saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches); document.documentElement.classList.toggle('dark', isDark); } catch (_) {}`}
        </Script>
        <Script id="starpay-lang-init" strategy="beforeInteractive">
          {`try { const l = localStorage.getItem('starpay-lang'); if (l === 'en' || l === 'da') document.documentElement.lang = l; } catch (_) {}`}
        </Script>
        <LanguageProvider>
        <ThemeProvider>
          <AuthProvider>
            {/* Navbar is hidden on /dashboard and /admin routes — those have their own sidebar */}
            {/* <ConditionalNavbar /> */}
            <Suspense fallback={<div role="status" className="p-6">StarPay…</div>}>
              <RootMain>{children}</RootMain>
            </Suspense>
          </AuthProvider>
        </ThemeProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
