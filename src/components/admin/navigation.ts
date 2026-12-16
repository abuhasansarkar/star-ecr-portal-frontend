/** One entry of the console menu. `href` may carry a filter; `permission` is checked again by the API. */
export interface NavLink {
  href: string;
  permission: string;
  en: string;
  da: string;
  /** Which number from /admin/support/counts is shown next to it. */
  badge?: "mine" | "unassigned";
}
export interface NavGroup {
  id: string;
  en: string;
  da: string;
  links: NavLink[];
}

export const navigation: NavGroup[] = [
  { id: "overview", en: "Overview", da: "Overblik", links: [{ href: "/admin", permission: "directory", en: "Dashboard", da: "Dashboard" }] },
  {
    id: "merchants",
    en: "Merchants",
    da: "Virksomheder",
    links: [
      { href: "/admin/merchants", permission: "directory", en: "All merchants", da: "Alle virksomheder" },
      { href: "/admin/merchants?verification=pending", permission: "directory", en: "Pending verification", da: "Afventer verificering" },
      { href: "/admin/merchants?lifecycle=active", permission: "directory", en: "Active", da: "Aktive" },
      { href: "/admin/merchants?subscription=trialing", permission: "subscriptions", en: "Trial", da: "Prøveperiode" },
      { href: "/admin/merchants?status=suspended", permission: "directory", en: "Suspended", da: "Suspenderede" },
      { href: "/admin/merchants?international=true", permission: "directory", en: "International", da: "Internationale" },
      { href: "/admin/whitelist", permission: "whitelist", en: "International approvals", da: "Internationale godkendelser" },
    ],
  },
  {
    id: "devices",
    en: "ECR devices",
    da: "Kasseapparater",
    links: [
      { href: "/admin/devices", permission: "devices", en: "All devices", da: "Alle kasser" },
      { href: "/admin/devices?connection=online", permission: "devices", en: "Online", da: "Online" },
      { href: "/admin/devices?connection=offline", permission: "devices", en: "Offline", da: "Offline" },
      { href: "/admin/devices?sync=failed", permission: "devices", en: "Sync monitoring", da: "Synkronisering" },
      { href: "/admin/devices/history", permission: "devices", en: "Device history", da: "Kassehistorik" },
    ],
  },
  {
    id: "finance",
    en: "Finance",
    da: "Økonomi",
    links: [
      { href: "/admin/finance", permission: "revenue", en: "Revenue overview", da: "Omsætning" },
      { href: "/admin/finance/subscriptions", permission: "subscriptions", en: "Subscriptions", da: "Abonnementer" },
      { href: "/admin/finance/plans", permission: "subscriptions", en: "Plans", da: "Planer" },
      { href: "/admin/invoices", permission: "invoices", en: "Invoices", da: "Fakturaer" },
      { href: "/admin/finance/overdue", permission: "invoices", en: "Overdue accounts", da: "Forfaldne konti" },
      { href: "/admin/finance/exceptions", permission: "exceptions", en: "Payment exceptions", da: "Betalingsafvigelser" },
    ],
  },
  {
    id: "compliance",
    en: "Compliance",
    da: "Compliance",
    links: [
      { href: "/admin/compliance", permission: "compliance", en: "SKAT overview", da: "SKAT-overblik" },
      { href: "/admin/compliance/cvr", permission: "verify", en: "CVR verification", da: "CVR-verificering" },
      { href: "/admin/compliance/saft", permission: "evidence", en: "SAF-T validation", da: "SAF-T-kontrol" },
      { href: "/admin/compliance/certificates", permission: "evidence", en: "Certificate status", da: "Certifikater" },
      { href: "/admin/compliance/journal", permission: "evidence", en: "Journal health", da: "Journalens tilstand" },
    ],
  },
  {
    id: "support",
    en: "Support center",
    da: "Supportcenter",
    links: [
      { href: "/admin/support", permission: "tickets", en: "All tickets", da: "Alle sager", badge: "unassigned" },
      { href: "/admin/support?view=mine", permission: "tickets", en: "My tickets", da: "Mine sager", badge: "mine" },
      { href: "/admin/support/access?status=pending", permission: "assist", en: "Access requests", da: "Adgangsanmodninger" },
      { href: "/admin/support/access?status=approved", permission: "assist", en: "Active support sessions", da: "Aktive supportsessioner" },
      { href: "/admin/support/access", permission: "assist", en: "Support history", da: "Supporthistorik" },
    ],
  },
  {
    id: "notifications",
    en: "Notifications",
    da: "Meddelelser",
    links: [
      { href: "/admin/notifications", permission: "announce", en: "Announcements", da: "Meddelelser" },
      { href: "/admin/notifications/deliveries", permission: "announce", en: "Delivery history", da: "Leveringshistorik" },
      { href: "/admin/notifications/deliveries?status=failed", permission: "announce", en: "Failed deliveries", da: "Fejlede leveringer" },
    ],
  },
  {
    id: "administration",
    en: "Administration",
    da: "Administration",
    links: [
      { href: "/admin/platform-users", permission: "staff", en: "Platform users", da: "Platformbrugere" },
      { href: "/admin/roles", permission: "staff", en: "Roles & permissions", da: "Roller og rettigheder" },
      { href: "/admin/invitations", permission: "staff", en: "Invitations", da: "Invitationer" },
      { href: "/admin/audit-logs", permission: "audit", en: "Audit logs", da: "Revisionslog" },
    ],
  },
  {
    id: "system",
    en: "System",
    da: "System",
    links: [
      { href: "/admin/settings", permission: "settings", en: "Platform settings", da: "Platformindstillinger" },
      { href: "/admin/integrations", permission: "system", en: "Integrations", da: "Integrationer" },
      { href: "/admin/jobs", permission: "system", en: "Background jobs", da: "Baggrundsjob" },
      { href: "/admin/system", permission: "system", en: "System health", da: "Systemstatus" },
    ],
  },
];

/** Where each role starts. */
export const ROLE_HOME: Record<string, string> = {
  super_admin: "/admin",
  admin: "/admin/merchants",
  support: "/admin/support",
  finance: "/admin/finance",
  compliance: "/admin/compliance",
};

/**
 * The menu entry for the current address: the same page with the most matching filters. A page without an
 * entry of its own (a merchant, a ticket) belongs to the closest entry above it.
 */
export function activeLink(links: NavLink[], pathname: string, search: URLSearchParams): NavLink | null {
  let best: { link: NavLink; score: number } | null = null;
  for (const link of links) {
    const [path, query = ""] = link.href.split("?");
    const filters = [...new URLSearchParams(query)];
    const exact = path === pathname;
    if (!exact && (path === "/admin" || !pathname.startsWith(`${path}/`))) continue;
    if (exact ? !filters.every(([key, value]) => search.get(key) === value) : filters.length > 0) continue;
    const score = path.length * 10 + (exact ? 5 : 0) + filters.length;
    if (!best || score > best.score) best = { link, score };
  }
  return best?.link ?? null;
}

/** The permission a page needs, whatever filters are set; null when no menu entry covers it. */
export function pagePermission(pathname: string): string | null {
  return activeLink(navigation.flatMap((group) => group.links).filter((link) => !link.href.includes("?")), pathname, new URLSearchParams())?.permission ?? null;
}
