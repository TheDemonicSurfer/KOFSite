// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StoreShell } from "@/components/store/StoreShell";
import { EditionHero, ProductEdition } from "@/components/store/EditionShop";

const BAG_KEY = "kof-archive-bag-v1";

function jsonResponse(body: unknown) {
  return { ok: true, json: async () => body } as unknown as Response;
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/store/catalog")) {
      return jsonResponse({ product: { sku: "KOF-ER-001", unitAmount: 800 }, mode: "demo", testOnly: true });
    }
    return jsonResponse({});
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("Store front-end", () => {
  it("shows the mock product, its price and the demo-mode disclosure", async () => {
    render(
      <StoreShell>
        <EditionHero archive /><ProductEdition />
      </StoreShell>,
    );
    expect(screen.getByRole("heading", { name: /eternal rivals/i })).toBeInTheDocument();
    expect(screen.getAllByText(/\$8\.00/).length).toBeGreaterThan(0);
    expect((await screen.findAllByText(/demo checkout/i)).length).toBeGreaterThan(0);
  });

  it("adds the print to the persistent bag and stores it in localStorage", async () => {
    render(
      <StoreShell>
        <EditionHero archive /><ProductEdition />
      </StoreShell>,
    );
    fireEvent.click(screen.getByRole("button", { name: /add to bag/i }));
    const stored = localStorage.getItem(BAG_KEY);
    expect(stored).not.toBeNull();
    expect(JSON.parse(stored!).sku).toBe("KOF-ER-001");
    expect(await screen.findByText(/complete demo order/i)).toBeInTheDocument();
  });

  it("restores a saved bag on mount without duplicating items", async () => {
    localStorage.setItem(
      BAG_KEY,
      JSON.stringify({ sku: "KOF-ER-001", id: "11111111-1111-4111-8111-111111111111" }),
    );
    render(
      <StoreShell>
        <EditionHero archive /><ProductEdition />
      </StoreShell>,
    );
    // bag was recovered: the CTA already reflects the filled bag
    expect(await screen.findByRole("button", { name: /view in bag/i })).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(BAG_KEY)!).id).toBe(
      "11111111-1111-4111-8111-111111111111",
    );
  });

  it("announces a broken catalog as unavailable instead of a fake checkout mode", async () => {
    localStorage.setItem(
      BAG_KEY,
      JSON.stringify({ sku: "KOF-ER-001", id: "11111111-1111-4111-8111-111111111111" }),
    );
    vi.mocked(globalThis.fetch).mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/store/catalog")) {
        return { ok: false, status: 500, json: async () => ({}) } as unknown as Response;
      }
      return jsonResponse({});
    });
    render(
      <StoreShell>
        <EditionHero archive />
        <ProductEdition />
      </StoreShell>,
    );
    // closed dialog is display:none in jsdom, so open the bag to test its contents
    fireEvent.click(screen.getByRole("button", { name: /open shopping bag/i }));
    expect((await screen.findAllByText(/status unavailable/i)).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /checkout/i })).toBeDisabled();
  });
});
