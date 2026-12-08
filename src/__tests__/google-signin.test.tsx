import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/login",
  useSearchParams: () => search,
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    getApiBaseUrl: vi.fn(() => "http://localhost:5000"),
    api: { ...actual.api, auth: { ...actual.api.auth, socialSignIn: vi.fn() } },
  };
});

const authState = { user: null, isLoading: false, error: null, signIn: vi.fn(), completeTwoFactor: vi.fn() };
vi.mock("@/hooks", () => ({
  useAuth: () => authState,
  useOtp: () => ({
    sendOtp: vi.fn(), verifyOtp: vi.fn(), isLoading: false, error: null, canResend: false, resendCountdown: 0,
    startResendTimer: vi.fn(), clearError: vi.fn(),
  }),
}));
vi.mock("@/components/ThemeToggle", () => ({ default: () => null }));

import { api, getApiBaseUrl } from "@/lib/api";
import LoginPage from "@/app/login/page";
import SocialLoginButtons from "@/components/signup/SocialLoginButtons";
import { googleHostMismatch, oauthErrorMessage, samePageOnHost } from "@/utils/googleSignIn";
import type { Translate } from "@/i18n";

const socialSignIn = api.auth.socialSignIn as unknown as ReturnType<typeof vi.fn>;
const apiBase = getApiBaseUrl as unknown as ReturnType<typeof vi.fn>;
const en: Translate = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => String(v?.[k] ?? ""));
const googleUrl = (returnTo: string) =>
  `https://accounts.google.com/o/oauth2/v2/auth?client_id=x&redirect_uri=${encodeURIComponent(`${returnTo}/api/auth/callback/google`)}&state=s`;

beforeEach(() => {
  vi.clearAllMocks();
  search = new URLSearchParams();
  apiBase.mockReturnValue("http://localhost:5000");
});

describe("Google sign-in helpers", () => {
  it("turns Better Auth error codes into plain messages", () => {
    expect(oauthErrorMessage("state_mismatch", en)).toMatch(/timed out or was started twice/);
    expect(oauthErrorMessage("please_restart_the_process", en)).toMatch(/try again/);
    expect(oauthErrorMessage("access_denied", en)).toMatch(/cancelled/);
    expect(oauthErrorMessage("account_not_linked", en)).toMatch(/not linked to Google/);
    expect(oauthErrorMessage("something_new", en)).toBe("Google sign-in failed (something_new). Please try again.");
  });

  it("spots a portal opened under another host than Google returns to", () => {
    expect(googleHostMismatch(googleUrl("http://localhost:5000"), "http://localhost:5000")).toBeNull();
    expect(googleHostMismatch(googleUrl("http://localhost:5000"), "http://127.0.0.1:5000")).toEqual({ returnHost: "localhost", apiHost: "127.0.0.1" });
    expect(googleHostMismatch(googleUrl("http://localhost:5000"), "http://192.168.1.20:5000")).toEqual({ returnHost: "localhost", apiHost: "192.168.1.20" });
    expect(googleHostMismatch("not a url", "http://localhost:5000")).toBeNull();
    expect(samePageOnHost("http://127.0.0.1:3000/signup?x=1", "localhost")).toBe("http://localhost:3000/signup?x=1");
  });
});

describe("Google sign-in button", () => {
  it("sends an errorCallbackURL on the portal login page", async () => {
    socialSignIn.mockResolvedValue({ statusCode: 200, data: undefined, url: googleUrl("http://localhost:5000") });
    render(<SocialLoginButtons actionLabel="Continue" />);
    fireEvent.click(screen.getByRole("button", { name: /continue with google/i }));
    await waitFor(() => expect(socialSignIn).toHaveBeenCalled());
    const [provider, callbackURL, errorCallbackURL] = socialSignIn.mock.calls[0];
    expect(provider).toBe("google");
    expect(callbackURL).toBe(`${window.location.origin}/onboarding/cvr`);
    expect(errorCallbackURL).toBe(`${window.location.origin}/login`);
  });

  it("stops and explains when Google would return to another host", async () => {
    apiBase.mockReturnValue("http://127.0.0.1:5000");
    socialSignIn.mockResolvedValue({ url: googleUrl("http://localhost:5000") });
    render(<SocialLoginButtons actionLabel="Continue" />);
    fireEvent.click(screen.getByRole("button", { name: /continue with google/i }));
    expect(await screen.findByText(/does not work from this address/i)).toBeInTheDocument();
    expect(screen.getByText(/sends you back to localhost, but this page is open at 127\.0\.0\.1/i)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /open the portal at localhost instead/i });
    expect(link.getAttribute("href")).toContain("//localhost");
    // The button is usable again (no redirect happened).
    expect(screen.getByRole("button", { name: /continue with google/i })).not.toBeDisabled();
  });
});

describe("Login page after a failed Google sign-in", () => {
  it("shows a friendly message for ?error=state_mismatch", () => {
    search = new URLSearchParams("error=state_mismatch");
    render(<LoginPage />);
    expect(screen.getByRole("alert")).toHaveTextContent(/timed out or was started twice/i);
  });

  it("shows nothing without an error", () => {
    render(<LoginPage />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
