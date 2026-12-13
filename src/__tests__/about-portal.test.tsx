import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return { ...actual, api: { health: { checkHealth: vi.fn() } } };
});

import { api } from "@/lib/api";
import AboutPortal from "@/components/dashboard/AboutPortal";

const checkHealth = api.health.checkHealth as unknown as ReturnType<typeof vi.fn>;

describe("About this portal (Settings)", () => {
  it("shows the portal and API versions and environments", async () => {
    checkHealth.mockResolvedValue({
      success: true, statusCode: 200, message: "ok",
      data: { status: "healthy", uptime: 5, timestamp: "", version: "1.0.0", environment: "development", startedAt: "2026-12-14T08:00:00Z" },
    });
    render(<AboutPortal />);
    expect(screen.getByRole("heading", { name: /about this portal/i })).toBeInTheDocument();
    expect(screen.getByTestId("portal-version")).not.toHaveTextContent("");
    expect(await screen.findByText("development")).toBeInTheDocument();
    expect(screen.getByTestId("api-version")).toHaveTextContent("1.0.0");
    expect(screen.getByRole("button", { name: "Copy version info" })).toBeInTheDocument();
  });

  it("says when the API cannot be reached", async () => {
    checkHealth.mockRejectedValue(new Error("offline"));
    render(<AboutPortal />);
    expect(await screen.findByText("Not reachable")).toBeInTheDocument();
  });
});
