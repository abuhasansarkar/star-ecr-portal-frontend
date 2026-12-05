import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const push = vi.fn();
let searchToken = "tok_1234567890abcdefghijklmnop";
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(searchToken ? `token=${searchToken}` : ""),
  usePathname: () => "/dashboard/team",
}));

const ok = <T,>(data: T) => Promise.resolve({ statusCode: 200, data, message: "ok", success: true });

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: {
      team: {
        list: vi.fn(), invite: vi.fn(), revokeInvitation: vi.fn(), updateMember: vi.fn(), removeMember: vi.fn(),
        lookupInvitation: vi.fn(), acceptInvitation: vi.fn(),
      },
    },
  };
});

const authState = {
  user: { id: "owner", email: "owner@kaffe.dk", emailVerified: true, role: "merchant" } as { id: string; email: string; emailVerified: boolean; role: string },
  signIn: vi.fn(),
};
vi.mock("@/hooks", () => ({ useAuth: () => authState }));

import { api, ApiError } from "@/lib/api";
import TeamPage from "@/app/dashboard/team/page";
import AcceptInvitePage from "@/app/accept-invite/page";

const t = api.team as unknown as Record<string, ReturnType<typeof vi.fn>>;

const overview = {
  members: [
    { id: "m1", userId: "u1", role: "manager", disabledAt: null, createdAt: "2026-12-01T10:00:00Z", name: "Mette Leder", email: "mette@kaffe.dk", twoFactorEnabled: true, active: true },
  ],
  invitations: [{ id: "i1", email: "bo@kaffe.dk", role: "accountant", expiresAt: "2026-12-12T10:00:00Z", createdAt: "2026-12-05T10:00:00Z" }],
};

beforeEach(() => {
  vi.clearAllMocks();
  authState.user.role = "merchant";
  searchToken = "tok_1234567890abcdefghijklmnop";
  t.list.mockReturnValue(ok(overview));
});

describe("Team page", () => {
  it("lists members and pending invitations, and invites with a role", async () => {
    t.invite.mockReturnValue(ok({ id: "i2", email: "new@kaffe.dk", role: "accountant", expiresAt: "", delivered: false, devLink: "http://localhost:3000/accept-invite?token=abc" }));
    render(<TeamPage />);
    expect(await screen.findByText("Mette Leder")).toBeInTheDocument();
    expect(screen.getByText("bo@kaffe.dk")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@kaffe.dk" } });
    fireEvent.click(screen.getByRole("radio", { name: /accountant/i }));
    fireEvent.click(screen.getByRole("button", { name: /send invitation/i }));
    await waitFor(() => expect(t.invite).toHaveBeenCalledWith({ email: "new@kaffe.dk", role: "accountant" }));
    expect(await screen.findByTestId("dev-invite-link")).toHaveTextContent("accept-invite?token=abc");
  });

  it("changes a role and removes access after confirmation", async () => {
    t.updateMember.mockReturnValue(ok({ id: "m1", role: "accountant" }));
    t.removeMember.mockReturnValue(ok({ removed: true }));
    render(<TeamPage />);
    fireEvent.change(await screen.findByLabelText(/role for mette leder/i), { target: { value: "accountant" } });
    await waitFor(() => expect(t.updateMember).toHaveBeenCalledWith("m1", "accountant"));

    fireEvent.click(screen.getByRole("button", { name: /^remove$/i }));
    expect(t.removeMember).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /remove access/i }));
    await waitFor(() => expect(t.removeMember).toHaveBeenCalledWith("m1"));
  });

  it("is not available to team logins", () => {
    authState.user.role = "team";
    render(<TeamPage />);
    expect(screen.getByText(/only the account owner/i)).toBeInTheDocument();
    expect(t.list).not.toHaveBeenCalled();
  });
});

describe("Accept invitation page", () => {
  it("creates the login and signs in", async () => {
    t.lookupInvitation.mockReturnValue(ok({ email: "bo@kaffe.dk", role: "accountant", companyName: "Kaffe ApS", expiresAt: "" }));
    t.acceptInvitation.mockReturnValue(ok({ email: "bo@kaffe.dk", role: "accountant" }));
    authState.signIn.mockResolvedValue({ twoFactorRequired: false });
    render(<AcceptInvitePage />);
    expect(await screen.findByRole("heading", { name: /join kaffe aps/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/your name/i), { target: { value: "Bo Bogholder" } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: "Account2026pass" } });
    fireEvent.change(screen.getByLabelText(/repeat password/i), { target: { value: "Account2026pass" } });
    fireEvent.click(screen.getByRole("button", { name: /create login/i }));
    await waitFor(() => expect(t.acceptInvitation).toHaveBeenCalledWith({ token: searchToken, name: "Bo Bogholder", password: "Account2026pass" }));
    expect(authState.signIn).toHaveBeenCalledWith("bo@kaffe.dk", "Account2026pass");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
  });

  it("checks the password before calling the server", async () => {
    t.lookupInvitation.mockReturnValue(ok({ email: "bo@kaffe.dk", role: "accountant", companyName: "Kaffe ApS", expiresAt: "" }));
    render(<AcceptInvitePage />);
    await screen.findByRole("heading", { name: /join/i });
    fireEvent.change(screen.getByLabelText(/your name/i), { target: { value: "Bo" } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: "Account2026pass" } });
    fireEvent.change(screen.getByLabelText(/repeat password/i), { target: { value: "Different2026" } });
    fireEvent.click(screen.getByRole("button", { name: /create login/i }));
    expect(await screen.findByText(/do not match/i)).toBeInTheDocument();
    expect(t.acceptInvitation).not.toHaveBeenCalled();
  });

  it("explains an expired or used link", async () => {
    t.lookupInvitation.mockRejectedValue(new ApiError(410, "This invitation has expired. Ask for a new one."));
    render(<AcceptInvitePage />);
    expect(await screen.findByText(/has expired/i)).toBeInTheDocument();
  });
});
