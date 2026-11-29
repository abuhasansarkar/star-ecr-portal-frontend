"use client";

import React, { useState } from "react";

interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label?: string;
  error?: string;
  showStrength?: boolean;
}

export default function PasswordInput({
  label = "Password",
  error,
  showStrength = false,
  value = "",
  className = "",
  id = "password",
  ...props
}: PasswordInputProps) {
  const [showPassword, setShowPassword] = useState(false);

  const pwdString = typeof value === "string" ? value : "";

  // Password requirements calculation
  const hasMinLength = pwdString.length >= 8;
  const hasNumber = /\d/.test(pwdString);
  const hasLetter = /[a-zA-Z]/.test(pwdString);
  const hasSpecial = /[^a-zA-Z0-9]/.test(pwdString);

  const score = [hasMinLength, hasNumber, hasLetter, hasSpecial].filter(Boolean).length;

  const strengthLabel =
    pwdString.length === 0
      ? ""
      : score <= 1
      ? "Weak"
      : score === 2
      ? "Fair"
      : score === 3
      ? "Good"
      : "Strong";

  const strengthColor =
    score <= 1
      ? "bg-error"
      : score === 2
      ? "bg-warning"
      : score === 3
      ? "bg-accent"
      : "bg-success";

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-foreground">
          {label}
        </label>
      )}

      <div className="relative">
        <input
          {...props}
          id={id}
          type={showPassword ? "text" : "password"}
          value={value}
          className={`w-full px-4 py-3 pr-12 rounded-xl border bg-background text-foreground placeholder-foreground-muted focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent disabled:opacity-50 transition-all text-sm ${
            error ? "border-error focus:ring-error/20 focus:border-error" : "border-border"
          } ${className}`}
        />

        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          tabIndex={-1}
          aria-label={showPassword ? "Hide password" : "Show password"}
          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-foreground-muted hover:text-foreground p-1 rounded-md transition-colors"
        >
          {showPassword ? (
            /* Eye Off Icon */
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
            </svg>
          ) : (
            /* Eye Icon */
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
          )}
        </button>
      </div>

      {showStrength && pwdString.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-foreground-muted">Password strength:</span>
            <span className={`font-semibold ${score <= 1 ? "text-error" : score === 2 ? "text-warning" : "text-success"}`}>
              {strengthLabel}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5 h-1.5 w-full bg-border rounded-full overflow-hidden">
            <div className={`h-full ${score >= 1 ? strengthColor : "bg-transparent"}`} />
            <div className={`h-full ${score >= 2 ? strengthColor : "bg-transparent"}`} />
            <div className={`h-full ${score >= 3 ? strengthColor : "bg-transparent"}`} />
            <div className={`h-full ${score >= 4 ? strengthColor : "bg-transparent"}`} />
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-foreground-muted pt-0.5">
            <span className={hasMinLength ? "text-success font-medium" : ""}>
              {hasMinLength ? "✓" : "○"} 8+ chars
            </span>
            <span className={hasLetter ? "text-success font-medium" : ""}>
              {hasLetter ? "✓" : "○"} letters
            </span>
            <span className={hasNumber ? "text-success font-medium" : ""}>
              {hasNumber ? "✓" : "○"} numbers
            </span>
            <span className={hasSpecial ? "text-success font-medium" : ""}>
              {hasSpecial ? "✓" : "○"} symbols
            </span>
          </div>
        </div>
      )}

      {error && <p className="text-xs font-medium text-error mt-1" role="alert">{error}</p>}
    </div>
  );
}

