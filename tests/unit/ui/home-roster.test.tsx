// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Home from "@/app/page";
import { StoreShell } from "@/components/store/StoreShell";
import { FIGHTERS } from "@/lib/data";

function jsonResponse(body: unknown) {
  return {
    ok: true,
    json: async () => body,
  } as unknown as Response;
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/api/fighters")) return jsonResponse({ fighters: FIGHTERS, source: "static-fallback" });
    if (url.includes("/api/team-builds")) return jsonResponse({ builds: [] });
    if (url.includes("/api/tech")) return jsonResponse({ postgresql: { status: "connected" } });
    if (url.includes("/api/store/catalog")) return jsonResponse({ mode: "demo", testOnly: true });
    return jsonResponse({});
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("Home page - roster", () => {
  it("renders the heading and every fighter from the archive", () => {
    render(
      <StoreShell>
        <Home />
      </StoreShell>,
    );
    expect(screen.getByRole("heading", { name: /choose your fighter/i })).toBeInTheDocument();
    const dossiers = screen.getAllByRole("button", { name: /open dossier for/i });
    expect(dossiers).toHaveLength(FIGHTERS.length);
  });

  it("filters the roster when the user types a search term", () => {
    render(
      <StoreShell>
        <Home />
      </StoreShell>,
    );
    const input = screen.getByPlaceholderText(/search fighters/i);
    fireEvent.change(input, { target: { value: "kyo" } });
    const visible = screen.getAllByRole("button", { name: /open dossier for/i });
    expect(visible.length).toBeGreaterThan(0);
    expect(visible.length).toBeLessThan(FIGHTERS.length);
    expect(visible.some((b) => b.getAttribute("aria-label")?.includes("Kyo Kusanagi"))).toBe(true);
  });

  it("shows a helpful empty state and one click to reset", () => {
    render(
      <StoreShell>
        <Home />
      </StoreShell>,
    );
    const input = screen.getByPlaceholderText(/search fighters/i);
    fireEvent.change(input, { target: { value: "zzz-nobody-has-this-name" } });
    expect(screen.getByText(/no fighter matches/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /reset the filters/i }));
    expect(
      screen.getAllByRole("button", { name: /open dossier for/i }),
    ).toHaveLength(FIGHTERS.length);
  });

  it("filter by team narrows the roster to that team's fighters only", () => {
    render(
      <StoreShell>
        <Home />
      </StoreShell>,
    );
    fireEvent.change(screen.getByLabelText(/filter by team/i), {
      target: { value: "Japan Team" },
    });
    const visible = screen.getAllByRole("button", { name: /open dossier for/i });
    const expected = FIGHTERS.filter((f) => f.team === "Japan Team").length;
    expect(visible).toHaveLength(expected);
  });

  it("opens an accessible dossier and closes it with Escape", () => {
    render(
      <StoreShell>
        <Home />
      </StoreShell>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /open dossier for Kyo Kusanagi/i }),
    );
    const dialog = screen.getByRole("dialog", { name: "Kyo Kusanagi" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("is explicit that ratings are editorial, not SNK data", () => {
    render(
      <StoreShell>
        <Home />
      </StoreShell>,
    );
    expect(screen.getAllByText(/editorial index|editorial ratings/i).length).toBeGreaterThan(0);
  });
});
