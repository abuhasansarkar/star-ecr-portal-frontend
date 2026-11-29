"use client";

import { usePathname } from "next/navigation";
import Navbar from "./Navbar";

/** Routes that have their own sidebar — global Navbar is hidden here */
const SIDEBAR_ROUTES = ["/dashboard", "/admin"];

export default function ConditionalNavbar() {
  const pathname = usePathname();
  const hasSidebar = SIDEBAR_ROUTES.some((prefix) => pathname.startsWith(prefix));
  if (hasSidebar) return null;
  return <Navbar />;
}
