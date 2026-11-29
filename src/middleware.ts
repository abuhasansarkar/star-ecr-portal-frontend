import { NextResponse } from "next/server";

/**
 * Pass-through middleware. Authentication and CVR gating are handled
 * client-side by AuthContext and DashboardLayout, which have direct
 * access to the Express backend session on port 5000.
 */
export function middleware() {
  return NextResponse.next();
}
