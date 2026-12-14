import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, act, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import ToastBanner from "@/components/ui/ToastBanner";

const pathname = { current: "/login" };
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/ThemeToggle", () => ({ default: () => null }));
vi.mock("@/hooks", () => ({ useAuth: () => ({ user: { cvr: "12345678" }, signOut: vi.fn() }) }));

import RootMain from "@/components/RootMain";
import Sidebar from "@/components/dashboard/Sidebar";

afterEach(() => {
  vi.useRealTimers();
});

describe("Toast messages", () => {
  it("closes a success message by itself after a few seconds", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<ToastBanner toast={{ type: "success", message: "Gemt" }} onDismiss={onDismiss} />);
    act(() => vi.advanceTimersByTime(4900));
    expect(onDismiss).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(200));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("keeps an error until the user dismisses it", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<ToastBanner toast={{ type: "error", message: "Betalingen blev afvist" }} onDismiss={onDismiss} />);
    act(() => vi.advanceTimersByTime(60_000));
    expect(onDismiss).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Betalingen blev afvist");
  });

  it("does not close while the pointer rests on it", () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(<ToastBanner toast={{ type: "info", message: "Synkroniseret" }} onDismiss={onDismiss} />);
    fireEvent.mouseEnter(screen.getByRole("status"));
    act(() => vi.advanceTimersByTime(20_000));
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it("shows long messages in full instead of cutting them off", () => {
    const long = "Payment total (100,00) is less than the amount due (100,25, including 0,25 cash rounding).";
    render(<ToastBanner toast={{ type: "error", message: long }} onDismiss={vi.fn()} />);
    const text = screen.getByText(long);
    expect(text.className).not.toContain("truncate");
  });
});

describe("Page landmarks", () => {
  it("gives standalone pages a main landmark", () => {
    pathname.current = "/login";
    render(<RootMain><p>Log ind</p></RootMain>);
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("leaves the main landmark to the portal shell on dashboard pages", () => {
    pathname.current = "/dashboard/products";
    render(<RootMain><p>Produkter</p></RootMain>);
    expect(screen.queryByRole("main")).not.toBeInTheDocument();
  });
});

describe("Mobile sidebar", () => {
  // jsdom has no media queries, so the sidebar renders in its mobile (off-canvas) mode.
  it("is hidden from keyboard and screen readers while closed off-screen", () => {
    pathname.current = "/dashboard";
    const { container, rerender } = render(<Sidebar onClose={vi.fn()} />);
    expect(container.querySelector("aside")).toHaveAttribute("inert");
    expect(screen.queryAllByRole("link")).toHaveLength(0);

    rerender(<Sidebar isOpen onClose={vi.fn()} />);
    expect(container.querySelector("aside")).not.toHaveAttribute("inert");
    expect(screen.getAllByRole("link").length).toBeGreaterThan(5);
  });

  it("closes with Escape", () => {
    const onClose = vi.fn();
    render(<Sidebar isOpen onClose={onClose} />);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
