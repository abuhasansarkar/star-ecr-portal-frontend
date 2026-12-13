import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import Pagination, { pageItems } from "@/components/ui/Pagination";

describe("Pagination", () => {
  it("lists the first, last and nearby pages with gaps", () => {
    expect(pageItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageItems(1, 20)).toEqual([1, 2, 3, 4, null, 20]);
    expect(pageItems(10, 20)).toEqual([1, null, 9, 10, 11, null, 20]);
    expect(pageItems(20, 20)).toEqual([1, null, 17, 18, 19, 20]);
  });

  it("shows the range, moves between pages and changes the page size", () => {
    const onPage = vi.fn();
    const onLimit = vi.fn();
    render(<Pagination page={2} totalPages={5} total={230} limit={50} onPageChange={onPage} onLimitChange={onLimit} />);
    expect(screen.getByTestId("pagination-range")).toHaveTextContent("Showing 51–100 of 230");
    const nav = screen.getByRole("navigation", { name: "Pagination" });
    expect(within(nav).getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(within(nav).getByRole("button", { name: "Next page" }));
    expect(onPage).toHaveBeenLastCalledWith(3);
    fireEvent.click(within(nav).getByRole("button", { name: "Last page" }));
    expect(onPage).toHaveBeenLastCalledWith(5);
    fireEvent.click(within(nav).getByRole("button", { name: "Page 4" }));
    expect(onPage).toHaveBeenLastCalledWith(4);
    fireEvent.change(within(nav).getByRole("combobox"), { target: { value: "100" } });
    expect(onLimit).toHaveBeenCalledWith(100);
  });

  it("steps back when the current page no longer exists", () => {
    const onPage = vi.fn();
    render(<Pagination page={3} totalPages={2} total={60} limit={50} onPageChange={onPage} />);
    expect(onPage).toHaveBeenCalledWith(2);
  });

  it("shows the count on a single page without page buttons, and nothing when empty", () => {
    const { rerender } = render(<Pagination page={1} totalPages={1} total={12} limit={50} onPageChange={vi.fn()} />);
    expect(screen.getByText("Showing 1–12 of 12")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument();
    rerender(<Pagination page={1} totalPages={0} total={0} limit={50} onPageChange={vi.fn()} />);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
});
