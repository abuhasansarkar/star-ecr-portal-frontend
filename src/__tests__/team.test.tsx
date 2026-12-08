import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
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
        list: vi.fn(), invite: vi.fn(), revokeInvitation: vi.fn(), updateMember: vi.fn(), updateMemberFull: vi.fn(), removeMember: vi.fn(),
        lookupInvitation: vi.fn(), acceptInvitation: vi.fn(),
      },
    },
  };
});

const authState = {
  user: { id: "owner", email: "owner@kaffe.dk", emailVerified: true, role: "merchant", teamRole: null } as { id: string; email: string; emailVerified: boolean; role: string; teamRole: string | null },
  signIn: vi.fn(),
};
vi.mock("@/hooks", () => ({ useAuth: () => authState }));

import { api, ApiError } from "@/lib/api";
import TeamPage from "@/app/dashboard/team/page";
import AcceptInvitePage from "@/app/accept-invite/page";

const t = api.team as unknown as Record<string, ReturnType<typeof vi.fn>>;

const overview = {
  members: [
    { id: "m1", userId: "u1", role: "manager", disabledAt: null, suspendedAt: null, accessExpiresAt: null, lastLoginAt: new Date(Date.now() - 3 * 3_600_000).toISOString(), createdAt: "2026-12-01T10:00:00Z", name: "Mette Leder", email: "mette@kaffe.dk", twoFactorEnabled: true, active: true },
    { id: "m2", userId: "u2", role: "supervisor", disabledAt: null, suspendedAt: "2026-12-07T09:00:00Z", accessExpiresAt: "2027-01-31T23:00:00Z", lastLoginAt: null, createdAt: "2026-12-02T10:00:00Z", name: "Sara Vagt", email: "sara@kaffe.dk", twoFactorEnabled: false, active: false },
  ],
  invitations: [{ id: "i1", email: "bo@kaffe.dk", name: "Bo Bogholder", role: "accountant", expiresAt: "2026-12-12T10:00:00Z", accessExpiresAt: null, createdAt: "2026-12-05T10:00:00Z" }],
};

beforeEach(() => {
  vi.clearAllMocks();
  authState.user.role = "merchant";
  authState.user.teamRole = null;
  searchToken = "tok_1234567890abcdefghijklmnop";
  t.list.mockReturnValue(ok(overview));
});

describe("Team page", () => {
  it("lists members with status, access end and last login, and pending invitations by name", async () => {
    render(<TeamPage />);
    const mette = (await screen.findByText("Mette Leder")).closest("tr")!;
    expect(within(mette).getByText("Active")).toBeInTheDocument();
    expect(within(mette).getByText("3 h ago")).toBeInTheDocument();
    const sara = screen.getByText("Sara Vagt").closest("tr")!;
    expect(within(sara).getByText("Suspended")).toBeInTheDocument();
    expect(within(sara).getByText("Until 31.01.2027")).toBeInTheDocument();
    expect(within(sara).getByText("Never")).toBeInTheDocument();
    expect(screen.getByText("Bo Bogholder")).toBeInTheDocument();
    expect(screen.getByText(/bo@kaffe\.dk/)).toBeInTheDocument();
  });

  it("asks for the name, then confirms name, email, role and access end before sending", async () => {
    t.invite.mockReturnValue(ok({ id: "i2", email: "new@kaffe.dk", name: "Ny Person", role: "accountant", expiresAt: "", accessExpiresAt: null, delivered: false, devLink: "http://localhost:3000/accept-invite?token=abc" }));
    render(<TeamPage />);
    await screen.findByText("Mette Leder");
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@kaffe.dk" } });
    fireEvent.click(screen.getByRole("button", { name: /send invitation/i }));
    expect(await screen.findByText("Enter the person's name.")).toBeInTheDocument();
    expect(t.invite).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Ny Person" } });
    fireEvent.click(screen.getByRole("radio", { name: /accountant/i }));
    fireEvent.change(screen.getByLabelText("Access until (optional)"), { target: { value: "2030-06-30" } });
    fireEvent.click(screen.getByRole("button", { name: /send invitation/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Ny Person")).toBeInTheDocument();
    expect(within(dialog).getByText("new@kaffe.dk")).toBeInTheDocument();
    expect(within(dialog).getByText("Accountant")).toBeInTheDocument();
    expect(within(dialog).getByText("Until 30.06.2030")).toBeInTheDocument();
    expect(t.invite).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: /send invitation/i }));
    // 30 June ends at 00:00 on 1 July in Danish summer time (UTC+2).
    await waitFor(() =>
      expect(t.invite).toHaveBeenCalledWith({ name: "Ny Person", email: "new@kaffe.dk", role: "accountant", accessExpiresAt: "2030-06-30T22:00:00.000Z" })
    );
    expect(await screen.findByTestId("dev-invite-link")).toHaveTextContent("accept-invite?token=abc");
  });

  it("edits role and access end, suspends, enables and removes from the edit dialog", async () => {
    t.updateMemberFull.mockReturnValue(ok({ id: "m1", role: "supervisor", accessExpiresAt: null, suspendedAt: null }));
    t.removeMember.mockReturnValue(ok({ removed: true }));
    render(<TeamPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit Mette Leder" }));
    let dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Role"), { target: { value: "supervisor" } });
    fireEvent.change(within(dialog).getByLabelText("Access until"), { target: { value: "2030-01-15" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    // 15 January ends at 00:00 on 16 January in Danish winter time (UTC+1).
    await waitFor(() => expect(t.updateMemberFull).toHaveBeenCalledWith("m1", { role: "supervisor", accessExpiresAt: "2030-01-15T23:00:00.000Z" }));

    fireEvent.click(await screen.findByRole("button", { name: "Edit Mette Leder" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Suspend" }));
    await waitFor(() => expect(t.updateMemberFull).toHaveBeenCalledWith("m1", { suspended: true }));

    fireEvent.click(await screen.findByRole("button", { name: "Edit Sara Vagt" }));
    dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/suspended since/i)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Enable" }));
    await waitFor(() => expect(t.updateMemberFull).toHaveBeenCalledWith("m2", { suspended: false }));

    fireEvent.click(await screen.findByRole("button", { name: "Edit Mette Leder" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(t.removeMember).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: /remove access/i }));
    await waitFor(() => expect(t.removeMember).toHaveBeenCalledWith("m1"));
  });

  it("lets an administrator manage everyone except administrators", async () => {
    authState.user.role = "team";
    authState.user.teamRole = "administrator";
    t.list.mockReturnValue(ok({
      ...overview,
      members: [...overview.members, { ...overview.members[0], id: "m3", userId: "u3", role: "administrator", name: "Ada Admin", email: "ada@kaffe.dk" }],
      invitations: [...overview.invitations, { ...overview.invitations[0], id: "i9", email: "ny.admin@kaffe.dk", name: "Ny Admin", role: "administrator" }],
    }));
    render(<TeamPage />);
    await screen.findByText("Ada Admin");
    expect(screen.queryByRole("radio", { name: /^administrator/i })).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /manager/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Ada Admin" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Owner only")).toHaveLength(2); // Ada's row and the administrator invitation
    fireEvent.click(screen.getByRole("button", { name: "Edit Mette Leder" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(within(dialog).getByLabelText("Role")).queryByRole("option", { name: "Administrator" })).not.toBeInTheDocument();
  });

  it("is not available to other team logins", () => {
    authState.user.role = "team";
    authState.user.teamRole = "manager";
    render(<TeamPage />);
    expect(screen.getByText(/only the account owner and administrators/i)).toBeInTheDocument();
    expect(t.list).not.toHaveBeenCalled();
  });
});

describe("Accept invitation page", () => {
  it("creates the login and signs in", async () => {
    t.lookupInvitation.mockReturnValue(ok({ email: "bo@kaffe.dk", name: "Bo Bogholder", role: "accountant", companyName: "Kaffe ApS", expiresAt: "" }));
    t.acceptInvitation.mockReturnValue(ok({ email: "bo@kaffe.dk", role: "accountant" }));
    authState.signIn.mockResolvedValue({ twoFactorRequired: false });
    render(<AcceptInvitePage />);
    expect(await screen.findByRole("heading", { name: /join kaffe aps/i })).toBeInTheDocument();
    // The name the owner typed is filled in.
    await waitFor(() => expect(screen.getByLabelText(/your name/i)).toHaveValue("Bo Bogholder"));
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
