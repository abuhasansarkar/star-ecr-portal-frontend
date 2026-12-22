import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";

const ok = <T,>(data: T) => Promise.resolve({ statusCode: 200, data, message: "ok", success: true });

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: {
      products: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), setLinks: vi.fn(), priceHistory: vi.fn() },
      categories: { list: vi.fn(), update: vi.fn(), create: vi.fn(), remove: vi.fn(), batchCreateProducts: vi.fn() },
      taxes: { list: vi.fn() },
      revenueAccounts: { list: vi.fn() },
      branches: { list: vi.fn() },
      registers: { syncStatus: vi.fn() },
      settings: { get: vi.fn(), update: vi.fn(), testEmail: vi.fn() },
    },
  };
});
const routerPush = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: routerPush }), usePathname: () => "/dashboard" }));
vi.mock("@/components/ThemeToggle", () => ({ default: () => null }));
vi.mock("@/hooks", () => ({
  useAuth: () => ({ user: { id: "u", name: "Ejer", email: "owner@example.dk", role: "merchant", cvr: "12345678" }, signOut: vi.fn() }),
}));

import { api, ApiError } from "@/lib/api";
import Sidebar from "@/components/dashboard/Sidebar";
import ProductsPage from "@/app/dashboard/products/page";
import CategoriesPage from "@/app/dashboard/categories/page";
import ProductFormDrawer from "@/components/catalog/ProductFormDrawer";
import type { Product, ProductCategory } from "@/types/api";

const m = api as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>;

const product = (over: Partial<Product> = {}): Product => ({
  id: "p1", barcode: "5701", name: "Cola 0,5 l", unit: "pcs", sequence: 1, description: "", currency: "DKK",
  salePrice: 25, purchasePrice: 8, taxRate: 25, isTaxInclusive: true, isStarred: false, isActive: true,
  categoryId: "c1", netPrice: 20, grossPrice: 25, grossMarginPct: 60, isLowMargin: false, version: 3,
  createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-07T09:30:00Z", links: [], ...over,
});
const category = (over: Partial<ProductCategory> = {}): ProductCategory =>
  ({ id: "c1", name: "Drikke", slug: "drikke", sequence: 1, isActive: true, products: [], ...over }) as ProductCategory;

beforeEach(() => {
  vi.clearAllMocks();
  m.products.list.mockReturnValue(ok({ items: [product()], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 }, summary: { totalActiveItems: 1, avgGrossMargin: 60, starredCount: 0, quickKeyLimit: 20, lowMarginPct: 45 }, categoryCounts: [] }));
  m.products.get.mockReturnValue(ok(product({ lastChange: { at: "2026-12-07T09:30:00Z", action: "update", byName: "Mette" } })));
  m.categories.list.mockReturnValue(ok([category()]));
  m.taxes.list.mockReturnValue(ok([{ id: "t1", name: "Moms", rate: 25, isDefault: true, isActive: true }]));
  m.revenueAccounts.list.mockReturnValue(ok([]));
  m.branches.list.mockReturnValue(ok([]));
  m.registers.syncStatus.mockReturnValue(ok({ registers: [], totalRegisters: 0 }));
});

describe("Sidebar (item 1)", () => {
  it("lists Categories before Products", () => {
    // Open: jsdom has no media queries, so the sidebar counts as the (closed, hidden) mobile drawer.
    render(<Sidebar isOpen />);
    const labels = screen.getAllByRole("link").map((a) => a.textContent ?? "");
    const cat = labels.findIndex((l) => l.includes("Categories"));
    const prod = labels.findIndex((l) => l.includes("Products Catalog"));
    expect(cat).toBeGreaterThan(-1);
    expect(cat).toBeLessThan(prod);
  });
});

describe("Products page (items 2 and 5)", () => {
  it("has no Tax / Incl. column", async () => {
    render(<ProductsPage />);
    await screen.findByText("Cola 0,5 l");
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers.some((h) => /Tax|Incl/.test(h ?? ""))).toBe(false);
    expect(screen.queryByRole("button", { name: /^Incl$|^Excl$/ })).not.toBeInTheDocument();
  });

  it("shows the merchant's low-margin level and lets the owner change it", async () => {
    m.settings.update.mockReturnValue(ok({ lowMarginPct: 35, notificationEmails: [], usesOwnerEmail: true, emailGroups: {}, updatedAt: null }));
    render(<ProductsPage />);
    expect(await screen.findByText("Low-margin alert below 45%")).toBeInTheDocument();
    expect(screen.getByText("Low Margin (<45%)")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    fireEvent.change(screen.getByLabelText("Low-margin level (%)"), { target: { value: "35" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(m.settings.update).toHaveBeenCalledWith({ lowMarginPct: 35 }));
    expect(await screen.findByText("Low-margin alert below 35%")).toBeInTheDocument();
  });
});

describe("Product form (items 3, 4 and 6)", () => {
  const renderDrawer = (p: Product | null = product()) =>
    render(
      <ProductFormDrawer open onClose={vi.fn()} product={p} categories={[category()]} taxes={[]} revenueAccounts={[]} branches={[]} onSaved={vi.fn()} />
    );

  it("puts the product name first, then barcode, sequence and unit", () => {
    renderDrawer(null);
    const ids = Array.from(document.querySelectorAll("#product-editor-form input")).map((el) => el.id);
    expect(ids.slice(0, 4)).toEqual(["productformdrawer-name", "productformdrawer-barcode", "productformdrawer-sequence", "productformdrawer-unit"]);
    expect(screen.getByLabelText("Unit")).toHaveAttribute("maxLength", "8");
    expect(screen.getByLabelText("Sequence")).toHaveAttribute("max", "9999");
  });

  it("refuses a price above 9999.99 before calling the API", async () => {
    renderDrawer();
    fireEvent.change(screen.getByLabelText(/Sale price/), { target: { value: "10000" } });
    fireEvent.submit(document.getElementById("product-editor-form")!);
    expect(await screen.findByText("Prices can be at most 9999.99 DKK (e.g. 1234.00).")).toBeInTheDocument();
    expect(m.products.update).not.toHaveBeenCalled();
  });

  it("reads Danish prices: 42,50 is never saved as 4250", async () => {
    m.products.update.mockReturnValue(ok(product()));
    renderDrawer();
    fireEvent.change(screen.getByLabelText(/Sale price/), { target: { value: "1.234,50" } });
    fireEvent.change(screen.getByLabelText(/Purchase price/), { target: { value: "42,50" } });
    fireEvent.submit(document.getElementById("product-editor-form")!);
    await waitFor(() => expect(m.products.update).toHaveBeenCalledWith("p1", expect.objectContaining({ salePrice: 1234.5, purchasePrice: 42.5 })));
  });

  it("shows who updated the product last next to Price History", async () => {
    renderDrawer();
    expect(await screen.findByTestId("product-last-updated")).toHaveTextContent("Mette");
  });

  it("links a deposit product and saves the links with the product", async () => {
    const pant = product({ id: "p2", name: "Pant A", barcode: "9001", salePrice: 1 });
    m.products.list.mockReturnValue(ok({ items: [pant], pagination: { page: 1, limit: 8, total: 1, totalPages: 1 }, summary: {}, categoryCounts: [] }));
    m.products.update.mockReturnValue(ok(product()));
    m.products.setLinks.mockReturnValue(ok(product({ links: [{ id: "p2", name: "Pant A", barcode: "9001", salePrice: 1, isActive: true }] })));
    renderDrawer();
    fireEvent.change(screen.getByLabelText("Search product to link"), { target: { value: "pant" } });
    fireEvent.click(await screen.findByRole("button", { name: /Pant A/ }));
    const list = screen.getByRole("list", { name: "Linked products" });
    expect(within(list).getByText("Pant A")).toBeInTheDocument();
    fireEvent.submit(document.getElementById("product-editor-form")!);
    await waitFor(() => expect(m.products.setLinks).toHaveBeenCalledWith("p1", ["p2"]));
  });
});

describe("Categories page (item 7)", () => {
  it("toggles active/inactive on the card and keeps delete inside Edit", async () => {
    m.categories.update.mockReturnValue(ok(category({ isActive: false })));
    render(<CategoriesPage />);
    const toggle = await screen.findByRole("switch", { name: "Drikke is active" });
    expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    await waitFor(() => expect(m.categories.update).toHaveBeenCalledWith("c1", { isActive: false }));
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(await screen.findByRole("button", { name: "Delete category" })).toBeInTheDocument();
  });

  it("shows a duplicate category name error inside the New Product Category box", async () => {
    m.categories.create.mockRejectedValue(new ApiError(409, "A category with this name already exists."));
    render(<CategoriesPage />);
    fireEvent.click((await screen.findAllByRole("button", { name: "+ New Category" }))[0]);
    const dialog = await screen.findByRole("dialog", { name: "New Product Category" });
    fireEvent.change(within(dialog).getByLabelText("Category Name *"), { target: { value: "Drikke" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save Category" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("A category with this name already exists.");
  });

  it("labels the batch columns, limits barcodes to 20 characters and says how to add a row", async () => {
    render(<CategoriesPage />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Batch Products" }));
    const dialog = await screen.findByRole("dialog");
    for (const h of ["Barcode *", "Product name *", "Sale price (incl. VAT)", "Purchase price", "FAV"]) {
      expect(within(dialog).getAllByText(h).length).toBeGreaterThan(0);
    }
    expect(within(dialog).getAllByLabelText("Barcode *")[0]).toHaveAttribute("maxLength", "20");
    expect(within(dialog).getByRole("button", { name: "+ Add another product" })).toBeInTheDocument();
  });

  it("reads Danish prices in the batch form and refuses a price that is not a number", async () => {
    m.categories.batchCreateProducts.mockReturnValue(ok({ created: 1, products: [] }));
    render(<CategoriesPage />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Batch Products" }));
    const dialog = await screen.findByRole("dialog");
    const type = (label: string, value: string) => fireEvent.change(within(dialog).getAllByLabelText(label).find((el) => el.tagName === "INPUT")!, { target: { value } });
    type("Barcode *", "5799");
    type("Product name *", "Kage");
    type("Sale price (incl. VAT)", "42,50");
    type("Purchase price", "ti");
    fireEvent.submit(dialog.querySelector("form")!);
    expect(await screen.findByText("Purchase price must be a valid non-negative number.")).toBeInTheDocument();
    expect(m.categories.batchCreateProducts).not.toHaveBeenCalled();
    type("Purchase price", "10,25");
    fireEvent.submit(dialog.querySelector("form")!);
    await waitFor(() => expect(m.categories.batchCreateProducts).toHaveBeenCalledWith("c1", [expect.objectContaining({ salePrice: 42.5, purchasePrice: 10.25 })]));
  });

  it("opens the product editor when a product in a category is clicked", async () => {
    m.categories.list.mockReturnValue(ok([category({ products: [product()] } as Partial<ProductCategory>)]));
    render(<CategoriesPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Cola 0,5 l/ }));
    await waitFor(() => expect(m.products.get).toHaveBeenCalledWith("p1"));
    expect(await screen.findByDisplayValue("Cola 0,5 l")).toBeInTheDocument();
  });
});

describe("Paused products", () => {
  it("lists paused products by default and filters to paused only", async () => {
    m.products.list.mockReturnValue(ok({
      items: [product(), product({ id: "p2", name: "Gammel kage", isActive: false })],
      pagination: { page: 1, limit: 50, total: 2, totalPages: 1 },
      summary: { totalActiveItems: 1, pausedCount: 1, avgGrossMargin: 60, starredCount: 0, quickKeyLimit: 20, lowMarginPct: 45 }, categoryCounts: [],
    }));
    render(<ProductsPage />);
    expect(await screen.findByText("Gammel kage")).toBeInTheDocument();
    expect(m.products.list).toHaveBeenCalledWith(expect.objectContaining({ status: "all" }));
    fireEvent.click(screen.getByRole("button", { name: "Paused (1)" }));
    await waitFor(() => expect(m.products.list).toHaveBeenLastCalledWith(expect.objectContaining({ status: "paused", page: 1 })));
  });

  it("marks paused products on the categories page", async () => {
    m.categories.list.mockReturnValue(ok([category({ products: [product({ isActive: false })] } as Partial<ProductCategory>)]));
    render(<CategoriesPage />);
    const row = await screen.findByRole("button", { name: /Cola 0,5 l/ });
    expect(within(row).getByText("Paused")).toBeInTheDocument();
  });
});

describe("Linked products and the VAT change rule (items 7 and 8)", () => {
  it("shows a green dot for products with linked products and a grey one otherwise", async () => {
    m.products.list.mockReturnValue(ok({
      items: [product({ links: [{ id: "p9", name: "Pant A", barcode: "9", salePrice: 1, isActive: true }] }), product({ id: "p2", name: "Fanta", links: [] })],
      pagination: { page: 1, limit: 50, total: 2, totalPages: 1 },
      summary: { totalActiveItems: 2, avgGrossMargin: 60, starredCount: 0, quickKeyLimit: 20, lowMarginPct: 45 }, categoryCounts: [],
    }));
    render(<ProductsPage />);
    expect(await screen.findByRole("img", { name: "Linked: Pant A" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "No linked products" })).toBeInTheDocument();
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(expect.arrayContaining(["FAV ★", "Linked"]));
    expect(headers.indexOf("Linked")).toBe(headers.indexOf("Product") + 1);
  });

  it("asks for a Z-report when the tax of a product sold in the open shift is changed", async () => {
    m.products.update.mockRejectedValue(new ApiError(409, "Run a Z-report first.", [
      { code: "TAX_CHANGE_NEEDS_Z_REPORT", currentTax: "MOMS25", productIds: ["p1"], registers: [{ scopeKey: "reg1", deviceId: "reg1", name: "Kasse 1" }] },
    ]));
    render(
      <ProductFormDrawer open onClose={vi.fn()} product={product({ taxId: "t1" } as Partial<Product>)} categories={[category()]}
        taxes={[{ id: "t1", name: "Moms", rate: 25, isDefault: true, isActive: true }, { id: "t0", name: "Momsfri", rate: 0, isDefault: false, isActive: true }] as never}
        revenueAccounts={[]} branches={[]} onSaved={vi.fn()} />
    );
    expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Tax"), { target: { value: "t0" } });
    fireEvent.submit(document.getElementById("product-editor-form")!);
    expect(await screen.findByText("Run a Z-report before changing the tax rate")).toBeInTheDocument();
    expect(screen.getByText(/current open shift \(MOMS25\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Go to Z-Report" }));
    expect(routerPush).toHaveBeenCalledWith("/dashboard/reports?scope=reg1");
  });
});
