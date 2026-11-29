"use client";

import React from "react";

export interface Step {
  id: string;
  label: string;
  description: string;
}

interface StepsIndicatorProps {
  steps: readonly Step[] | Step[];
  currentStep: string;
  className?: string;
}

export default function StepsIndicator({ steps, currentStep, className = "" }: StepsIndicatorProps) {
  const currentIndex = steps.findIndex((s) => s.id === currentStep);

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {steps.map((step, index) => (
        <React.Fragment key={step.id}>
          <div className="flex flex-col items-center">
            <div
              className={`relative flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold transition-all ${
                index < currentIndex
                  ? "bg-success text-white shadow-xs"
                  : index === currentIndex
                  ? "bg-accent text-white ring-4 ring-accent/20 shadow-xs"
                  : "bg-border text-foreground-muted"
              }`}
            >
              {index < currentIndex ? (
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                index + 1
              )}
            </div>
            <span className={`mt-1.5 text-xs font-medium ${index <= currentIndex ? "text-foreground" : "text-foreground-muted"}`}>
              {step.label}
            </span>
          </div>
          {index < steps.length - 1 && (
            <div
              className={`flex-1 h-0.5 rounded mx-2 transition-colors ${
                index < currentIndex ? "bg-success" : "bg-border"
              }`}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );
}