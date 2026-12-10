import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const ok = <T,>(data: T) => Promise.resolve({ statusCode: 200, data, message: "ok", success: true });

const authState: { user: Record<string, unknown> | null } = { user: null };
vi.mock("@/context/AuthContext", () => ({
  useOptionalAuth: () => ({ user: authState.user }),
  useAuth: () => ({ user: authState.user }),
  useCanEditStockSettings: () => true,
}));
vi.mock("@/components/dashboard/TwoFactorSettings", () => ({ default: () => <div>two-factor setup</div> }));
vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, api: { settings: { get: vi.fn(), update: vi.fn() } } };
});

import { api } from "@/lib/api";
import TeamTwoFactorGate from "@/components/dashboard/TeamTwoFactorGate";
import SecurityRules from "@/components/dashboard/SecurityRules";
import type { MerchantSettings } from "@/types/api";

const m = api as unknown as { settings: { get: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> } };
const settings = (over: Partial<MerchantSettings> = {}): MerchantSettings => ({
  lowMarginPct: 60,
  notificationEmails: [],
  usesOwnerEmail: true,
  emailGroups: { stock: true, cash: true, registers: true, billing: true, margin: true },
  requireTeam2fa: false,
  blockOtherBranchLogin: false,
  updatedAt: null,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  authState.user = null;
});

describe("team two-factor gate (S2)", () => {
  it("shows only the two-factor setup while the company requires it", () => {
    authState.user = { role: "team", teamRole: "manager", companyName: "Fire ApS", twoFactorSetupRequired: true };
    render(<TeamTwoFactorGate><p>dashboard</p></TeamTwoFactorGate>);
    expect(screen.getByRole("alert")).toHaveTextContent("Fire ApS requires two-factor sign-in");
    expect(screen.getByText("two-factor setup")).toBeInTheDocument();
    expect(screen.queryByText("dashboard")).not.toBeInTheDocument();
  });

  it("shows the page once two-factor is on", () => {
    authState.user = { role: "team", teamRole: "manager", twoFactorSetupRequired: false };
    render(<TeamTwoFactorGate><p>dashboard</p></TeamTwoFactorGate>);
    expect(screen.getByText("dashboard")).toBeInTheDocument();
  });
});

describe("security rules card (S2, R6)", () => {
  it("lets the owner switch the team two-factor rule and the branch rule", async () => {
    authState.user = { role: "merchant" };
    m.settings.get.mockReturnValue(ok(settings()));
    m.settings.update.mockReturnValue(ok(settings({ requireTeam2fa: true })));
    render(<SecurityRules />);
    const twoFactor = await screen.findByRole("switch", { name: "Require two-factor sign-in for the team" });
    expect(screen.getByRole("switch", { name: "Cashiers only on their own branch" })).toHaveAttribute("aria-checked", "false");
    fireEvent.click(twoFactor);
    await waitFor(() => expect(m.settings.update).toHaveBeenCalledWith({ requireTeam2fa: true }));
    await waitFor(() => expect(twoFactor).toHaveAttribute("aria-checked", "true"));
  });

  it("hides the two-factor rule from a manager", async () => {
    authState.user = { role: "team", teamRole: "manager" };
    m.settings.get.mockReturnValue(ok(settings()));
    render(<SecurityRules />);
    await screen.findByRole("switch", { name: "Cashiers only on their own branch" });
    expect(screen.queryByRole("switch", { name: "Require two-factor sign-in for the team" })).not.toBeInTheDocument();
  });
});
