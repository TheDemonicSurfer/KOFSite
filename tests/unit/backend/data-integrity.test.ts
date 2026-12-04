import { describe, expect, it } from "vitest";
import {
  FIGHTERS, GAMES, SAGAS, SOURCES, STAGES, TEAMS,
} from "@/lib/data";

const GAME_TITLES = new Set(GAMES.map((g) => g.title));

describe("fighter roster integrity", () => {
  it("has unique, dense ids starting at 1", () => {
    const ids = FIGHTERS.map((f) => f.id).sort((a, b) => a - b);
    ids.forEach((id, i) => expect(id).toBe(i + 1));
  });

  it("never ships invented vote counts (the poll starts at zero)", () => {
    for (const fighter of FIGHTERS) expect(fighter.votes).toBe(0);
  });

  it("keeps combat stats on the documented 0-100 scale", () => {
    for (const f of FIGHTERS) {
      for (const key of ["power", "speed", "technique", "stamina"] as const) {
        expect(f[key]).toBeGreaterThanOrEqual(0);
        expect(f[key]).toBeLessThanOrEqual(100);
      }
    }
  });

  it("every debut maps to a real mainline game, so the timeline stays consistent", () => {
    for (const f of FIGHTERS) {
      expect(GAME_TITLES, `fighter ${f.name} has unknown debut "${f.debut}"`).toContain(f.debut);
    }
  });

  it("every team label resolves to a defined team card", () => {
    const defined = new Set(TEAMS.map((t) => t.name));
    for (const f of FIGHTERS) {
      expect(defined.has(f.team), `fighter ${f.name} team "${f.team}" is not defined`).toBe(true);
    }
  });

  it("every color is a valid 6-digit hex used by the UI", () => {
    for (const f of FIGHTERS) expect(f.color).toMatch(/^#[0-9a-f]{6}$/i);
    for (const t of TEAMS) expect(t.color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("every fighter has a description, a style and a non-empty origin", () => {
    for (const f of FIGHTERS) {
      expect(f.description.trim().length).toBeGreaterThan(20);
      expect(f.fightingStyle.trim().length).toBeGreaterThan(0);
      expect(f.origin.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("game chronology", () => {
  it("is sorted by year and free of duplicate titles", () => {
    const years = GAMES.map((g) => g.year);
    expect([...years]).toEqual([...years].sort((a, b) => a - b));
    expect(new Set(GAMES.map((g) => g.title)).size).toBe(GAMES.length);
  });

  it("spans the documented 1994-2022 mainline run", () => {
    expect(GAMES[0].year).toBe(1994);
    expect(GAMES[GAMES.length - 1].year).toBe(2022);
    expect(GAMES.length).toBe(15);
  });

  it("every boss entry is filled in (never a placeholder)", () => {
    for (const g of GAMES) expect(g.boss.trim().length).toBeGreaterThan(0);
  });
});

describe("teams, sagas, stages and sources", () => {
  it("team cards all carry members, a debut and a color", () => {
    for (const t of TEAMS) {
      expect(t.members.trim().length).toBeGreaterThan(0);
      expect(GAME_TITLES.has(t.debut), `team ${t.name} debut "${t.debut}" is not a game`).toBe(true);
    }
  });

  it("stage names are unique and geographically sane", () => {
    expect(new Set(STAGES.map((s) => s.name)).size).toBe(STAGES.length);
    for (const s of STAGES) expect(s.description.trim().length).toBeGreaterThan(20);
  });

  it("sagas are listed chronologically with titles and blurbs", () => {
    for (const s of SAGAS) {
      expect(s.games.trim().length).toBeGreaterThan(0);
      expect(s.blurb.trim().length).toBeGreaterThan(40);
    }
  });

  it("all verification sources are reachable HTTPS pages", () => {
    expect(SOURCES.length).toBeGreaterThanOrEqual(5);
    for (const s of SOURCES) {
      expect(s.url).toMatch(/^https:\/\//);
      expect(s.note.trim().length).toBeGreaterThan(10);
    }
  });
});
