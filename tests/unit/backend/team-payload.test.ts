import { describe, expect, it } from "vitest";
import {
  cleanString,
  isSchemaDrift,
  parseBuildPayload,
  MAX_NAME_LENGTH,
} from "@/lib/team-payload";

describe("cleanString", () => {
  it("trims and caps length", () => {
    expect(cleanString("   Kyo   ", 60)).toBe("Kyo");
    expect(cleanString("x".repeat(200), 60)).toHaveLength(60);
  });
  it("strips control characters that could break Postgres text columns", () => {
    expect(cleanString("a\u0000b\u001fb\u007fc", 60)).toBe("abbc");
  });
  it("coerces numbers and rejects other types", () => {
    expect(cleanString(42, 60)).toBe("42");
    expect(cleanString(null, 60)).toBe("");
    expect(cleanString({}, 60)).toBe("");
    expect(cleanString(undefined, 60)).toBe("");
    expect(cleanString(true, 60)).toBe("");
  });
});

describe("parseBuildPayload", () => {
  const valid = {
    name: "Dream Team",
    fighter1: "Kyo Kusanagi",
    fighter2: "Iori Yagami",
    fighter3: "Terry Bogard",
    totalPower: 272,
  };

  it("accepts a well-formed team and trims everything", () => {
    const result = parseBuildPayload({ ...valid, name: "  Dream Team  " });
    expect(result.error).toBeUndefined();
    expect(result.value).toEqual({
      name: "Dream Team",
      fighter1: "Kyo Kusanagi",
      fighter2: "Iori Yagami",
      fighter3: "Terry Bogard",
      totalPower: 272,
    });
  });

  it("ignores keys the client must not be able to set (SQL-ish injections)", () => {
    const result = parseBuildPayload({
      ...valid,
      id: 999,
      createdAt: "1999-01-01",
      owner: "attacker",
    });
    expect(result.value).toEqual({
      name: "Dream Team",
      fighter1: "Kyo Kusanagi",
      fighter2: "Iori Yagami",
      fighter3: "Terry Bogard",
      totalPower: 272,
    });
    expect(result.value).not.toHaveProperty("id");
    expect(result.value).not.toHaveProperty("createdAt");
  });

  it("falls back to a useful name instead of inserting an empty string", () => {
    expect(parseBuildPayload({ ...valid, name: "" }).value?.name).toBe("Untitled Team");
    expect(parseBuildPayload({ ...valid, name: "   " }).value?.name).toBe("Untitled Team");
    expect(parseBuildPayload({ ...valid, name: 5 }).value?.name).toBe("5");
  });

  it("rejects when a fighter slot is missing or blank", () => {
    expect(parseBuildPayload({ ...valid, fighter3: "" }).error).toMatch(/three fighters/i);
    expect(parseBuildPayload({ ...valid, fighter2: "   " }).error).toMatch(/three fighters/i);
    expect(parseBuildPayload({ name: "X", fighter1: "A" }).error).toMatch(/three fighters/i);
  });

  it("clamps non-finite or out-of-range power instead of failing the insert", () => {
    expect(parseBuildPayload({ ...valid, totalPower: NaN }).value?.totalPower).toBe(0);
    expect(parseBuildPayload({ ...valid, totalPower: null }).value?.totalPower).toBe(0);
    expect(parseBuildPayload({ ...valid, totalPower: -50 }).value?.totalPower).toBe(0);
    expect(parseBuildPayload({ ...valid, totalPower: 99999 }).value?.totalPower).toBe(9999);
    expect(parseBuildPayload({ ...valid, totalPower: 271.6 }).value?.totalPower).toBe(272);
  });

  it("parses numeric strings from loose clients", () => {
    expect(parseBuildPayload({ ...valid, totalPower: "277" }).value?.totalPower).toBe(277);
    expect(parseBuildPayload({ ...valid, totalPower: "not a number" }).value?.totalPower).toBe(0);
  });

  it("rejects non-object input instead of crashing", () => {
    expect(parseBuildPayload(null).error).toBeTruthy();
    expect(parseBuildPayload(undefined).error).toBeTruthy();
    expect(parseBuildPayload("a string").error).toBeTruthy();
    expect(parseBuildPayload([]).error).toBeTruthy();
  });

  it("caps an absurdly long team name", () => {
    expect(parseBuildPayload({ ...valid, name: "n".repeat(500) }).value?.name).toHaveLength(
      MAX_NAME_LENGTH,
    );
  });
});

describe("isSchemaDrift", () => {
  it("recognises missing tables and columns by SQLSTATE", () => {
    expect(isSchemaDrift("42P01")).toBe(true);
    expect(isSchemaDrift("42703")).toBe(true);
  });
  it("recognises them by common driver message text", () => {
    expect(isSchemaDrift(undefined, 'relation "team_builds" does not exist')).toBe(true);
    expect(isSchemaDrift(undefined, 'column "total_power" of relation "team_builds" does not exist')).toBe(true);
  });
  it("does not classify permission or connection errors as schema drift", () => {
    expect(isSchemaDrift("42501", "permission denied")).toBe(false);
    expect(isSchemaDrift("ECONNREFUSED", "connect ECONNREFUSED")).toBe(false);
    expect(isSchemaDrift(undefined, "password authentication failed")).toBe(false);
  });
});
