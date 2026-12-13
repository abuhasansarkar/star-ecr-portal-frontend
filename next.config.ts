import type { NextConfig } from "next";
import { readFileSync } from "node:fs";

const isDev = process.env.NODE_ENV !== "production";

/** "version" from a package.json, or "unknown". */
function packageVersion(file: string): string {
  try {
    return String(JSON.parse(readFileSync(file, "utf8")).version ?? "unknown");
  } catch {
    return "unknown";
  }
}

/** Origin of the Express API, the only cross-origin endpoint the browser may call. */
function apiOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (!raw) return "";
  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
}

/**
 * Static CSP (no nonces): every page here is client-rendered and statically prerendered, so a
 * per-request nonce would force dynamic rendering everywhere. 'unsafe-inline' for scripts is
 * needed for Next's inline bootstrap and the theme-init script.
 */
function contentSecurityPolicy(): string {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https:",
    "font-src 'self' data:",
    // In dev the API host is rewritten to the browser's host at runtime, so allow any http(s)/ws origin.
    `connect-src 'self' ${isDev ? "http: https: ws: wss:" : apiOrigin()}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ];
  return directives.join("; ");
}

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy() },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (set in the Dockerfile). Left off for local
  // builds: on Windows it needs symlink privileges.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  experimental: {
    agentUpgrade: "security",
  },
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Shown under Settings → About this portal (useful when reporting a bug).
  env: {
    NEXT_PUBLIC_APP_VERSION: packageVersion("./package.json"),
    NEXT_PUBLIC_NEXT_VERSION: packageVersion("./node_modules/next/package.json"),
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
