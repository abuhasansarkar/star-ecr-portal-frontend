import React, { useState } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import ModalDrawer from "@/components/ui/ModalDrawer";
import { Field, Input, TransactionStatusBadge } from "@/components/ui/primitives";
import LedgerTable from "@/components/payments/LedgerTable";
import type { PosTransaction } from "@/types/api";

function DialogHarness({ nested = false }: { nested?: boolean }) {
  const [outer, setOuter] = useState(false);
  const [inner, setInner] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOuter(true)}>
        Open outer
      </button>
      <ModalDrawer open={outer} onClose={() => setOuter(false)} title="Outer dialog" subtitle="Outer subtitle">
        <label htmlFor="outer-name">Name</label>
        <input id="outer-name" />
        {nested ? (
          <button type="button" onClick={() => setInner(true)}>
            Open inner
          </button>
        ) : null}
        <ModalDrawer open={inner} onClose={() => setInner(false)} title="Inner dialog" variant="modal">
          <button type="button">Inner action</button>
        </ModalDrawer>
      </ModalDrawer>
    </div>
  );
}

describe("ModalDrawer accessibility", () => {
  it("is a labelled dialog that focuses its first field and restores focus on Escape", () => {
    render(<DialogHarness />);
    const opener = screen.getByRole("button", { name: "Open outer" });
    opener.focus();
    fireEvent.click(opener);

    const dialog = screen.getByRole("dialog", { name: "Outer dialog" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription("Outer subtitle");
    expect(screen.getByLabelText("Name")).toHaveFocus();
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).toBe("");
  });

  it("closes only the top dialog on Escape when dialogs are stacked", () => {
    render(<DialogHarness nested />);
    fireEvent.click(screen.getByRole("button", { name: "Open outer" }));
    fireEvent.click(screen.getByRole("button", { name: "Open inner" }));
    expect(screen.getByRole("dialog", { name: "Inner dialog" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Inner dialog" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Outer dialog" })).toBeInTheDocument();
    // The page stays locked while the outer dialog is still open.
    expect(document.body.style.overflow).toBe("hidden");
  });
});

describe("Field", () => {
  it("links label, hint and error to the control", () => {
    render(
      <Field label="Amount" hint="In DKK" error="Too low" required>
        <Input />
      </Field>
    );
    const input = screen.getByLabelText(/amount/i);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-required", "true");
    expect(input).toHaveAccessibleDescription("In DKK Too low");
    expect(screen.getByRole("alert")).toHaveTextContent("Too low");
  });

  it("keeps an id the control already has", () => {
    render(
      <Field label="Tender">
        <Input id="sale-tender" />
      </Field>
    );
    expect(screen.getByLabelText("Tender")).toHaveAttribute("id", "sale-tender");
  });
});

describe("TransactionStatusBadge", () => {
  it("shows the status and a training marker", () => {
    render(<TransactionStatusBadge status="partially_refunded" isTraining />);
    expect(screen.getByText("Partially refunded")).toBeInTheDocument();
    expect(screen.getByText("Training")).toBeInTheDocument();
  });
});

describe("LedgerTable", () => {
  const tx = {
    id: "t1", receiptNumber: 1001, transactionDatetime: "2026-12-05T10:00:00Z", netAmount: 33.84, totalVatAmount: 8.46,
    grossAmount: 42.3, rounding: 0.2, amountDue: 42.5, status: "completed", isTraining: false, createdAt: "",
  } as unknown as PosTransaction;

  const stubMatchMedia = (matches: boolean) =>
    vi.stubGlobal("matchMedia", (query: string) => ({ matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders a table on desktop with skeleton rows while loading", () => {
    const { rerender } = render(<LedgerTable transactions={[]} loading onOpen={() => undefined} />);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Loading...")).toBeInTheDocument();
    rerender(<LedgerTable transactions={[tx]} loading={false} onOpen={() => undefined} />);
    expect(screen.getByRole("row", { name: /open receipt 1001/i })).toBeInTheDocument();
  });

  it("renders tappable cards on phones", () => {
    stubMatchMedia(true);
    const onOpen = vi.fn();
    render(<LedgerTable transactions={[tx]} loading={false} onOpen={onOpen} />);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /open receipt 1001/i }));
    expect(onOpen).toHaveBeenCalledWith("t1");
    expect(screen.getByText(/paid 42,50 DKK/)).toBeInTheDocument();
  });

  it("shows an empty state when there are no receipts", () => {
    render(<LedgerTable transactions={[]} loading={false} onOpen={() => undefined} />);
    expect(screen.getByText("No Transactions Found")).toBeInTheDocument();
  });
});
