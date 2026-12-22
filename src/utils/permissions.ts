import type { User } from "@/types/api";

/**
 * What the signed-in person may do, so the portal does not offer buttons the API refuses.
 * Mirrors ROLE_RULES in the backend's team.service.js; the API is what enforces it.
 */
export interface Permissions {
  /** Products, categories, VAT rates, revenue accounts, stock settings. */
  catalog: boolean;
  /** Branches, registers, devices, payment methods, staff, loyalty rules. */
  shop: boolean;
  /** Sales, refunds, shifts, stock movements, Z-reports. */
  sales: boolean;
  /** Create and edit customers, change points. */
  customers: boolean;
  /** Download everything stored about a customer. */
  customerData: boolean;
  /** Erase a customer's personal data. */
  eraseCustomers: boolean;
  /** Choose e-conomic or Dinero accounts and send Z-reports. */
  accounting: boolean;
  /** Connect and disconnect e-conomic or Dinero. */
  accountingConnect: boolean;
}

const all = (value: boolean): Permissions => ({ catalog: value, shop: value, sales: value, customers: value, customerData: value, eraseCustomers: value, accounting: value, accountingConnect: value });

export function permissionsFor(user: Pick<User, "role" | "teamRole"> | null | undefined): Permissions {
  if (user?.role !== "team" || user.teamRole === "administrator") return all(true);
  if (user.teamRole === "manager") return { ...all(true), eraseCustomers: false, accounting: false, accountingConnect: false };
  if (user.teamRole === "supervisor") return { ...all(false), sales: true, customers: true };
  if (user.teamRole === "accountant") return { ...all(false), accounting: true };
  return all(false);
}
