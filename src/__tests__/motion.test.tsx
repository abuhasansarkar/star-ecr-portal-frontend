import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, act } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import ModalDrawer from "@/components/ui/ModalDrawer";
import ToastBanner from "@/components/ui/ToastBanner";
import { EXIT_MS } from "@/components/ui/presence";

function setMotion(reduced: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduced && query.includes("reduce"),
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
  vi.useRealTimers();
  // jsdom has no matchMedia: put that back so other tests close dialogs at once.
  delete (window as { matchMedia?: unknown }).matchMedia;
});

describe("Slide in / slide out", () => {
  it("keeps a closed drawer on screen for its exit animation, showing its last content", () => {
    vi.useFakeTimers();
    setMotion(false);
    const { rerender } = render(
      <ModalDrawer open onClose={vi.fn()} title="Kaffe">
        <p>Stock for Kaffe</p>
      </ModalDrawer>
    );
    const dialog = screen.getByRole("dialog", { name: "Kaffe" });
    expect(dialog).toHaveClass("sp-drawer");
    expect(dialog).toHaveAttribute("data-state", "open");

    // The page clears the selected record while closing: the drawer still shows the old content.
    rerender(
      <ModalDrawer open={false} onClose={vi.fn()} title="">
        <p>Nothing</p>
      </ModalDrawer>
    );
    const closing = screen.getByRole("dialog", { name: "Kaffe" });
    expect(closing).toHaveAttribute("data-state", "closed");
    expect(screen.getByText("Stock for Kaffe")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(EXIT_MS + 10);
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes at once when the user prefers reduced motion", () => {
    setMotion(true);
    const { rerender } = render(<ModalDrawer open variant="modal" onClose={vi.fn()} title="Bekræft">x</ModalDrawer>);
    expect(screen.getByRole("dialog")).toHaveClass("sp-modal");
    rerender(<ModalDrawer open={false} variant="modal" onClose={vi.fn()} title="Bekræft">x</ModalDrawer>);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("slides a dismissed message away with its text intact", () => {
    vi.useFakeTimers();
    setMotion(false);
    const { rerender } = render(<ToastBanner toast={{ type: "success", message: "Saved" }} onDismiss={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveAttribute("data-state", "open");
    rerender(<ToastBanner toast={null} onDismiss={vi.fn()} />);
    expect(screen.getByText("Saved").closest("[data-state]")).toHaveAttribute("data-state", "closed");
    act(() => {
      vi.advanceTimersByTime(EXIT_MS + 10);
    });
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });
});
