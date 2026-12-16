import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const ok = <T,>(data: T) => Promise.resolve({ statusCode: 200, data, message: "ok", success: true });

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: {
      whitelist: { list: vi.fn(), check: vi.fn(), add: vi.fn(), update: vi.fn(), remove: vi.fn() },
    },
  };
});

import { api } from "@/lib/api";
import WhitelistPage from "@/app/admin/whitelist/page";

const m = api as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>;

beforeEach(() => {
  vi.clearAllMocks();
  m.whitelist.list.mockReturnValue(ok([]));
  m.whitelist.add.mockReturnValue(ok({ id: 1 }));
});

describe("Admin international merchants", () => {
  it("requires a country code and registration number before approving", async () => {
    render(<WhitelistPage />);
    fireEvent.change(await screen.findByLabelText(/Merchant Email/), { target: { value: "finance@nordic.se" } });
    fireEvent.change(screen.getByLabelText(/Merchant \/ Business Name/), { target: { value: "Nordic Trading AB" } });
    fireEvent.change(screen.getByLabelText(/^Country/), { target: { value: "s" } });
    fireEvent.change(screen.getByLabelText(/Registration number/), { target: { value: "556677-8899" } });
    fireEvent.submit(screen.getByLabelText(/Registration number/).closest("form")!);
    expect(await screen.findByText("Enter the country as a 2-letter code, e.g. SE or DE.")).toBeInTheDocument();
    expect(m.whitelist.add).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/^Country/), { target: { value: "se" } });
    fireEvent.submit(screen.getByLabelText(/Registration number/).closest("form")!);
    await waitFor(() =>
      expect(m.whitelist.add).toHaveBeenCalledWith({ email: "finance@nordic.se", merchantName: "Nordic Trading AB", country: "SE", registrationNumber: "556677-8899", notes: undefined })
    );
  });
});
