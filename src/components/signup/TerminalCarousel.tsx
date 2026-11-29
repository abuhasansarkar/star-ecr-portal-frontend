"use client";

import React, { useState, useEffect, useRef } from "react";

interface SlideData {
  id: string;
  tag: string;
  tagBadge: string;
  title: string;
  description: string;
  model: string;
  statusBadge: string;
  metric1: string;
  metric2: string;
  screenTitle: string;
  screenAmount: string;
  screenSub: string;
  accentColor: string;
}

const SLIDES: SlideData[] = [
  {
    id: "terminal-t3",
    tag: "T3 FLEET SYNCHRONIZATION",
    tagBadge: "Ready in 90s",
    title: "T3 Smart Terminal Provisioning",
    description:
      "Zero-touch BLE/4G pairing straight to Copenhagen cloud ledgers upon first boot.",
    model: "MODEL: T3-COPENHAGEN",
    statusBadge: "Tap to Pay Ready",
    metric1: "Dankort + Apple Pay",
    metric2: "48ms Settlement Ping",
    screenTitle: "StarPay",
    screenAmount: "DKK 349,50",
    screenSub: "GODKENDT • DANKORT",
    accentColor: "indigo",
  },
  {
    id: "cloud-clearing",
    tag: "NORDIC CLEARING RAILS",
    tagBadge: "SLA 99.998%",
    title: "Danske Bank & NemKonto Clearing",
    description:
      "Automated multi-batch SEPA and Kroner transfers routed directly to your Danish corporate IBAN.",
    model: "GATEWAY: NORDIC-DK-01",
    statusBadge: "NemKonto Linked",
    metric1: "Next-Day Payout",
    metric2: "Zero FX Markups",
    screenTitle: "StarPay Cloud",
    screenAmount: "DKK 1.482.000",
    screenSub: "BATCH SETTLED • 16:30 CET",
    accentColor: "emerald",
  },
  {
    id: "crypto-settle",
    tag: "INSTITUTIONAL LIQUIDITY",
    tagBadge: "0% Platform Fee",
    title: "Cross-Asset & Crypto Settlements",
    description:
      "Bypass legacy payment frictions with instant Bitcoin Lightning & institutional crypto liquidity.",
    model: "ROUTING: LIGHTNING-HUB",
    statusBadge: "Instant Finality",
    metric1: "Multi-Currency DKK/EUR",
    metric2: "Self-Custody Ready",
    screenTitle: "StarPay Crypto",
    screenAmount: "0.4582 BTC",
    screenSub: "INSTANT SETTLEMENT • 0% FEE",
    accentColor: "amber",
  },
];

export default function TerminalCarousel() {
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const slide = SLIDES[currentSlideIndex];

  // Auto-play logic (every 4 seconds)
  useEffect(() => {
    if (isPaused) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setCurrentSlideIndex((prev) => (prev + 1) % SLIDES.length);
    }, 4500);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPaused]);

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative rounded-2xl border border-border bg-card p-6 shadow-sm overflow-hidden transition-all"
    >
      {/* Top Header Tags */}
      <div className="flex items-center justify-between mb-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-bold tracking-wider text-accent uppercase">
            {slide.tag}
          </span>
        </div>
        <span className="rounded-full bg-accent-subtle px-2.5 py-0.5 text-[11px] font-semibold text-accent border border-accent/20">
          {slide.tagBadge}
        </span>
      </div>

      {/* Slide Title & Description */}
      <h3 className="text-xl font-bold tracking-tight text-foreground transition-all">
        {slide.title}
      </h3>
      <p className="mt-1 text-xs text-foreground-muted leading-relaxed line-clamp-2">
        {slide.description}
      </p>

      {/* Visual Terminal Hardware Mockup */}
      <div className="relative mt-5 rounded-xl border border-border bg-background-subtle p-5 flex flex-col items-center justify-center overflow-hidden min-h-[260px]">
        {/* Subtle grid pattern background */}
        <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#4f46e5_1px,transparent_1px)] [background-size:16px_16px]" />

        {/* Physical Smart Terminal Device Render */}
        <div className="relative z-10 w-56 rounded-2xl bg-zinc-950 p-3 shadow-2xl border border-zinc-700/80 transition-transform duration-500 hover:scale-[1.02]">
          {/* Top card contactless zone indicator */}
          <div className="flex items-center justify-between px-2 pb-2 text-[9px] text-zinc-500 font-mono">
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              NFC
            </span>
            <span>4G • BLE • TLS</span>
          </div>

          {/* Terminal Glass Screen */}
          <div className="rounded-xl bg-linear-to-b from-zinc-900 to-black p-3 border border-zinc-800 text-center shadow-inner">
            <div className="flex items-center justify-between text-[10px] text-zinc-400 font-semibold mb-1">
              <span className="flex items-center gap-1">
                <span className="text-accent">★</span> {slide.screenTitle}
              </span>
              <span className="text-[9px] text-zinc-500">14:32</span>
            </div>

            <div className="py-3">
              <div className="mx-auto mb-1 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 text-xs">
                ✓
              </div>
              <div className="text-lg font-mono font-bold tracking-tight text-white">
                {slide.screenAmount}
              </div>
              <div className="text-[9px] font-mono tracking-wider text-emerald-400 uppercase mt-0.5">
                {slide.screenSub}
              </div>
            </div>

            <div className="rounded-md bg-zinc-950/80 py-1 px-2 text-[9px] text-zinc-400 border border-zinc-800/80">
              TAP OR INSERT CARD
            </div>
          </div>

          {/* Physical Keypad */}
          <div className="mt-3 grid grid-cols-3 gap-1 px-1">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "✕", "0", "✓"].map((key, i) => (
              <div
                key={i}
                className={`flex h-5 items-center justify-center rounded-sm text-[10px] font-mono font-medium ${
                  key === "✓"
                    ? "bg-emerald-600/30 text-emerald-300 border border-emerald-500/40"
                    : key === "✕"
                    ? "bg-rose-600/30 text-rose-300 border border-rose-500/40"
                    : "bg-zinc-900 text-zinc-300 border border-zinc-800"
                }`}
              >
                {key}
              </div>
            ))}
          </div>

          {/* Model Footnote inside terminal */}
          <div className="mt-2 text-center text-[8px] font-mono text-zinc-600">
            STARPAY NORDIC ARCHITECTURE
          </div>
        </div>

        {/* Model & Status Badges floating below terminal */}
        <div className="mt-3 flex items-center justify-between w-full max-w-xs text-[11px] font-mono">
          <span className="font-semibold text-foreground-muted">{slide.model}</span>
          <span className="inline-flex items-center gap-1 rounded-full bg-success-subtle px-2 py-0.5 text-[10px] font-semibold text-success border border-success/20">
            <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
            {slide.statusBadge}
          </span>
        </div>
      </div>

      {/* Sub-Metrics Pill Footer */}
      <div className="mt-4 flex items-center justify-between text-xs font-medium text-foreground-muted border-t border-border pt-3">
        <span className="flex items-center gap-1.5">
          <svg className="h-3.5 w-3.5 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
          </svg>
          {slide.metric1}
        </span>
        <span className="flex items-center gap-1.5 font-mono">
          <svg className="h-3.5 w-3.5 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
          {slide.metric2}
        </span>
      </div>

      {/* Slide Navigation Dots & Controls */}
      <div className="mt-4 flex items-center justify-center gap-2">
        {SLIDES.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setCurrentSlideIndex(idx)}
            aria-label={`Go to slide ${idx + 1}`}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              idx === currentSlideIndex
                ? "w-6 bg-accent"
                : "w-1.5 bg-border hover:bg-foreground-subtle"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

