import type { User } from "@/types/api";

/** Where StarPay staff start: Super Admins on the overview, everyone else in the merchant list. */
export const staffStartPage = (platformRole: string | null | undefined) => (platformRole === "super_admin" ? "/admin" : "/admin/merchants");

/** The first page after signing in. */
export const startPage = (user: Pick<User, "role" | "platformRole"> | null | undefined) => (user?.role === "admin" ? staffStartPage(user.platformRole) : "/dashboard");
