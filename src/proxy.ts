import { NextResponse } from "next/server";

/**
 * Pass-through proxy. Authentication and CVR gating are handled client-side by AuthContext and
 * the dashboard/admin layouts, because the Better Auth session cookie belongs to the API origin
 * and is not visible to this server. Security headers are set in next.config.ts.
 */
export function proxy() {
  return NextResponse.next();
}

export const config = {
  // Skip static assets and prefetches; the proxy has no work to do for them.
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
