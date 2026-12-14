"use client";

import { usePathname } from "next/navigation";

/** Portal routes render their own <main> inside PortalShell; a page may have only one main landmark. */
const SHELL_PREFIXES = ["/dashboard", "/admin"];

export default function RootMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const inShell = SHELL_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  return inShell ? <div className="flex-1 flex flex-col">{children}</div> : <main className="flex-1 flex flex-col">{children}</main>;
}
