"use client";

import { usePathname } from "next/navigation";
import Navbar from "./Navbar";

/** Routes that use dedicated sidebar or split-screen auth shells */
const HIDDEN_NAVBAR_PREFIXES = [
  "/dashboard",
  "/admin",
  "/signup",
  "/login",
  "/forgot-password",
  "/onboarding",
  "/accept-invite",
  "/platform-invite",
];

export default function ConditionalNavbar() {
  const pathname = usePathname();
  const hideNavbar = HIDDEN_NAVBAR_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (hideNavbar) return null;
  return <Navbar />;
}
