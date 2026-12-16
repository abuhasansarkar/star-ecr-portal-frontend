import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { ApiError, SESSION_EXPIRED_EVENT, api } from "@/lib/api";
import { AuthProvider, useAuth } from "@/context/AuthContext";

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "content-type": "application/json" }),
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("session expiry handling", () => {
  it("fires SESSION_EXPIRED_EVENT when a protected endpoint returns 401", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(401, { message: "Unauthorized" })));
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
    await expect(api.products.list()).rejects.toMatchObject({ statusCode: 401 });
    window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not fire it for a wrong password at sign-in (expected 401)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(401, { message: "Invalid email or password" })));
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
    await expect(api.auth.signIn("a@b.dk", "wrong")).rejects.toBeInstanceOf(ApiError);
    window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
    expect(listener).not.toHaveBeenCalled();
  });

  it("turns a hung request into a timeout ApiError instead of waiting forever", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        })
      )
    );
    vi.useFakeTimers();
    const pending = api.transactions.create({ lines: [], payments: [] });
    const assertion = expect(pending).rejects.toMatchObject({ statusCode: 0, message: expect.stringMatching(/too long/i) });
    await vi.advanceTimersByTimeAsync(31_000);
    await assertion;
  });

  it("AuthProvider signs the user out and explains why when the session expires", async () => {
    const user = { id: "u1", email: "m@shop.dk", emailVerified: true, cvr: "12345678" };
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          url.includes("/api/auth/get-session")
            ? jsonResponse(200, { user, session: { id: "s1", userId: "u1", expiresAt: "2099-01-01" } })
            : jsonResponse(200, { data: { user } })
        )
      )
    );

    function Probe() {
      const { user: current, isLoading, error } = useAuth();
      if (isLoading) return <p>loading</p>;
      return (
        <div>
          <p>{current ? `signed in as ${current.email}` : "signed out"}</p>
          {error && <p role="alert">{error}</p>}
        </div>
      );
    }

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    expect(await screen.findByText("signed in as m@shop.dk")).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    });
    await waitFor(() => expect(screen.getByText("signed out")).toBeInTheDocument());
    expect(screen.getByRole("alert")).toHaveTextContent(/session has expired/i);
  });

  it("keeps the user signed in while the server cannot be reached", async () => {
    const user = { id: "u1", email: "m@shop.dk", emailVerified: true, cvr: "12345678" };
    let down = false;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        down
          ? Promise.reject(new TypeError("Failed to fetch"))
          : Promise.resolve(url.includes("/api/auth/get-session") ? jsonResponse(200, { user, session: { id: "s1", userId: "u1", expiresAt: "2099-01-01" } }) : jsonResponse(200, { data: { user } }))
      )
    );
    function Probe() {
      const { user: current, unreachable, refreshUser } = useAuth();
      return (
        <button type="button" onClick={() => void refreshUser()}>
          {current?.email ?? "signed out"} {unreachable ? "offline" : "connected"}
        </button>
      );
    }
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    expect(await screen.findByText("m@shop.dk connected")).toBeInTheDocument();
    down = true;
    act(() => screen.getByRole("button").click());
    expect(await screen.findByText("m@shop.dk offline", undefined, { timeout: 5000 })).toBeInTheDocument();
  });
});
