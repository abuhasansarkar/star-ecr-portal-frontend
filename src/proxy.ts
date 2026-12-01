import { NextResponse } from "next/server";

/**
 * Pass-through proxy. Authentication and CVR gating are handled
 * client-side by AuthContext and DashboardLayout, which have direct
 * access to the Express backend session.
 */
export function proxy() {
  return NextResponse.next();
}
