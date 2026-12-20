import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }), usePathname: () => "/login", useSearchParams: () => new URLSearchParams() }));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      auth: {
        ...actual.api.auth,
        enableTwoFactor: vi.fn(),
        verifyTotp: vi.fn(),
        disableTwoFactor: vi.fn(),
        generateBackupCodes: vi.fn(),
      },
    },
  };
});

const authState = {
  user: null as null | { id: string; email: string; emailVerified: boolean; twoFactorEnabled: boolean },
  isLoading: false,
  error: null,
  signIn: vi.fn(),
  completeTwoFactor: vi.fn(),
  refreshUser: vi.fn(),
};
vi.mock("@/hooks", () => ({
  useAuth: () => authState,
  useOtp: () => ({
    sendOtp: vi.fn(), verifyOtp: vi.fn(), isLoading: false, error: null, canResend: false, resendCountdown: 0,
    startResendTimer: vi.fn(), clearError: vi.fn(),
  }),
}));

// The login page shows a theme toggle; its context is irrelevant here.
vi.mock("@/components/ThemeToggle", () => ({ default: () => null }));

import { api, ApiError } from "@/lib/api";
import LoginPage from "@/app/login/page";
import TwoFactorSettings from "@/components/dashboard/TwoFactorSettings";

const authApi = api.auth as unknown as Record<string, ReturnType<typeof vi.fn>>;

beforeEach(() => {
  vi.clearAllMocks();
  authState.user = null;
});

describe("Login with two-factor", () => {
  const fillAndSubmit = () => {
    fireEvent.change(screen.getByLabelText(/work email/i), { target: { value: "owner@kaffe.dk" } });
    fireEvent.change(document.getElementById("password") as HTMLInputElement, { target: { value: "Secret#2026" } });
    fireEvent.click(screen.getByRole("button", { name: /sign in →/i }));
  };

  it("asks for an authenticator code instead of entering the dashboard", async () => {
    authState.signIn.mockResolvedValue({ twoFactorRequired: true });
    authState.completeTwoFactor.mockResolvedValue(undefined);
    render(<LoginPage />);
    fillAndSubmit();
    expect(await screen.findByRole("heading", { name: /two-factor verification/i })).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/authentication code/i), { target: { value: "12 34ab56" } });
    fireEvent.click(screen.getByLabelText(/trust this browser/i));
    fireEvent.click(screen.getByRole("button", { name: /verify and sign in/i }));
    await waitFor(() => expect(authState.completeTwoFactor).toHaveBeenCalledWith("123456", { backupCode: false, trustDevice: true }));
    expect(push).toHaveBeenCalledWith("/dashboard");
  });

  it("accepts a backup code and shows server errors", async () => {
    authState.signIn.mockResolvedValue({ twoFactorRequired: true });
    authState.completeTwoFactor.mockRejectedValueOnce(new ApiError(401, "Invalid backup code"));
    render(<LoginPage />);
    fillAndSubmit();
    fireEvent.click(await screen.findByRole("button", { name: /use a backup code/i }));
    fireEvent.change(screen.getByLabelText(/backup code/i), { target: { value: "abcde-fghij" } });
    fireEvent.click(screen.getByRole("button", { name: /verify and sign in/i }));
    expect(await screen.findByText(/invalid backup code/i)).toBeInTheDocument();
    expect(authState.completeTwoFactor).toHaveBeenCalledWith("abcde-fghij", { backupCode: true, trustDevice: false });
  });

  it("goes straight to the dashboard when 2FA is off", async () => {
    authState.signIn.mockResolvedValue({ twoFactorRequired: false });
    render(<LoginPage />);
    fillAndSubmit();
    await waitFor(() => expect(push).toHaveBeenCalledWith("/dashboard"));
  });

  it.each([
    ["super_admin", "/admin"],
    ["admin", "/admin/merchants"],
    ["support", "/admin/merchants"],
    ["finance", "/admin/merchants"],
    ["compliance", "/admin/merchants"],
  ])("takes %s straight to %s, with and without an authenticator code", async (platformRole, start) => {
    const staff = { role: "admin", platformRole };
    authState.signIn.mockResolvedValue({ twoFactorRequired: false, user: staff });
    const { unmount } = render(<LoginPage />);
    fillAndSubmit();
    await waitFor(() => expect(push.mock.calls).toEqual([[start]]));
    unmount();
    push.mockClear();
    authState.signIn.mockResolvedValue({ twoFactorRequired: true });
    authState.completeTwoFactor.mockResolvedValue(staff);
    render(<LoginPage />);
    fillAndSubmit();
    fireEvent.change(await screen.findByLabelText(/authentication code/i), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: /verify and sign in/i }));
    await waitFor(() => expect(push.mock.calls).toEqual([[start]]));
  });
});

describe("Two-factor settings", () => {
  it("sets up an authenticator app: setup key, backup codes, confirm code", async () => {
    authState.user = { id: "u", email: "owner@kaffe.dk", emailVerified: true, twoFactorEnabled: false };
    authApi.enableTwoFactor.mockResolvedValue({
      method: "totp",
      totpURI: "otpauth://totp/StarPay:owner%40kaffe.dk?secret=JBSWY3DPEHPK3PXP&issuer=StarPay",
      backupCodes: ["aaaaa-11111", "bbbbb-22222"],
    });
    authApi.verifyTotp.mockResolvedValue({});
    render(<TwoFactorSettings />);
    fireEvent.click(screen.getByRole("button", { name: /set up two-factor login/i }));
    fireEvent.change(screen.getByLabelText(/current password/i), { target: { value: "Secret#2026" } });
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));

    expect(await screen.findByTestId("totp-secret")).toHaveTextContent("JBSW Y3DP EHPK 3PXP");
    expect(authApi.enableTwoFactor).toHaveBeenCalledWith("Secret#2026");
    expect(screen.getByText("aaaaa-11111")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/code from the app/i), { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: /turn on two-factor login/i }));
    await waitFor(() => expect(authApi.verifyTotp).toHaveBeenCalledWith("654321"));
    expect(authState.refreshUser).toHaveBeenCalled();
  });

  it("turns 2FA off with the password", async () => {
    authState.user = { id: "u", email: "owner@kaffe.dk", emailVerified: true, twoFactorEnabled: true };
    authApi.disableTwoFactor.mockResolvedValue({ status: true });
    render(<TwoFactorSettings />);
    expect(screen.getByText("On")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /turn off/i }));
    fireEvent.change(screen.getByLabelText(/current password/i), { target: { value: "Secret#2026" } });
    fireEvent.click(screen.getByRole("button", { name: /turn off two-factor login/i }));
    await waitFor(() => expect(authApi.disableTwoFactor).toHaveBeenCalledWith("Secret#2026"));
  });

  it("shows an error for a wrong password", async () => {
    authState.user = { id: "u", email: "owner@kaffe.dk", emailVerified: true, twoFactorEnabled: false };
    authApi.enableTwoFactor.mockRejectedValue(new ApiError(400, "Invalid password"));
    render(<TwoFactorSettings />);
    fireEvent.click(screen.getByRole("button", { name: /set up two-factor login/i }));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(await screen.findByText(/invalid password/i)).toBeInTheDocument();
  });
});
