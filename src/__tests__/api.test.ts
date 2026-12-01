import { describe, it, expect, vi, afterEach } from "vitest";
import { ApiError, api, getApiBaseUrl } from "@/lib/api";

describe("api client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("returns configured API base URL in default jsdom environment", () => {
    expect(getApiBaseUrl()).toMatch(/^https?:\/\//);
  });

  it("throws ApiError with parsed backend message on non-OK JSON response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ message: "Invalid CVR number" }),
      })
    );

    await expect(api.cvr.lookup("123")).rejects.toMatchObject({
      name: "ApiError",
      statusCode: 400,
      message: "Invalid CVR number",
    });
  });

  it("retries GET requests once on transient network failure and throws ApiError(0) if still unreachable", async () => {
    const mockFetch = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", mockFetch);

    await expect(api.health.checkHealth()).rejects.toBeInstanceOf(ApiError);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });
});
