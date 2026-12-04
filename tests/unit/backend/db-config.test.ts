import { afterEach, describe, expect, it } from "vitest";
import {
  candidateHosts,
  classifyDbError,
  isConnectionLevel,
  redactUrl,
  resolveDatabaseUrl,
  type DbTarget,
} from "@/db/config";

const ENV_KEYS = ["DATABASE_URL", "PGHOST", "PGUSER", "PGPASSWORD", "PGPORT", "PGDATABASE", "DB_HOST", "DB_FALLBACK_HOSTS"] as const;
const snapshot = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (snapshot[key] === undefined) delete process.env[key];
    else process.env[key] = snapshot[key];
  }
});

function target(overrides: Partial<DbTarget> = {}): DbTarget {
  return {
    url: "postgresql://app:pw@db.internal:5432/kof",
    host: "db.internal",
    port: "5432",
    database: "kof",
    user: "app",
    problems: [],
    source: "DATABASE_URL",
    ...overrides,
  };
}

describe("resolveDatabaseUrl", () => {
  it("reports a missing configuration instead of throwing", () => {
    delete process.env.DATABASE_URL; delete process.env.PGHOST;
    const result = resolveDatabaseUrl();
    expect(result.url).toBeNull();
    expect(result.problems.join(" ")).toMatch(/DATABASE_URL/i);
  });

  it("falls back to PG* variables when DATABASE_URL is absent", () => {
    delete process.env.DATABASE_URL;
    process.env.PGHOST = "pg.internal";
    process.env.PGUSER = "kof";
    process.env.PGPASSWORD = "pw";
    process.env.PGPORT = "5433";
    process.env.PGDATABASE = "kof_db";
    const result = resolveDatabaseUrl();
    expect(result.host).toBe("pg.internal");
    expect(result.port).toBe("5433");
    expect(result.database).toBe("kof_db");
    expect(result.source).toBe("PG* vars");
  });

  it("normalises a missing scheme", () => {
    process.env.DATABASE_URL = "kof.internal:5432/kof_db";
    const result = resolveDatabaseUrl();
    expect(result.url).toBe("postgresql://kof.internal:5432/kof_db");
    expect(result.problems.join()).toMatch(/scheme/i);
  });

  it("normalises the alias scheme postgres://", () => {
    process.env.DATABASE_URL = "postgres://u:p@h/kof";
    expect(resolveDatabaseUrl().url).toBe("postgresql://u:p@h/kof");
  });

  it("flags a URL with no database name", () => {
    process.env.DATABASE_URL = "postgresql://u:p@h:5432/";
    expect(resolveDatabaseUrl().problems.join()).toMatch(/database name/i);
  });

  it("strips accidental whitespace and wrapping quotes", () => {
    process.env.DATABASE_URL = '  "postgresql://u:p@h:5432/kof"  ';
    expect(resolveDatabaseUrl().url).toBe("postgresql://u:p@h:5432/kof");
  });

  it("parses user/name/host correctly for typical compose string", () => {
    process.env.DATABASE_URL = "postgresql://postgres:postgres@postgres:5432/kof_db";
    const result = resolveDatabaseUrl();
    expect(result.user).toBe("postgres");
    expect(result.host).toBe("postgres");
    expect(result.port).toBe("5432");
    expect(result.database).toBe("kof_db");
  });
});

describe("redactUrl", () => {
  it("hides credentials but keeps host and database", () => {
    expect(redactUrl("postgresql://app:pw@db.internal:5432/kof")).toBe(
      "postgresql://***:***@db.internal:5432/kof",
    );
  });
  it("returns null for null", () => expect(redactUrl(null)).toBeNull());
});

describe("candidateHosts", () => {
  it("de-duplicates while keeping configured host first", () => {
    process.env.DB_HOST = "db";
    expect(candidateHosts("db").slice(0, 2)).toEqual(["db", "db"].slice(0, 1).concat(["postgres"]));
    expect(new Set(candidateHosts("postgres")).size).toBe(candidateHosts("postgres").length);
    expect(candidateHosts("custom")[0]).toBe("custom");
  });
  it("never includes empty or whitespace alternatives", () => {
    process.env.DB_FALLBACK_HOSTS = "a, ,b ,";
    expect(candidateHosts("c")).not.toContain("");
    expect(candidateHosts("c")).toContain("a");
  });
});

describe("classifyDbError", () => {
  const t = target();
  it("does not mislabel DNS failures as permission problems", () => {
    const info = classifyDbError(new Error("getaddrinfo ENOTFOUND base"), t);
    expect(info.kind).toBe("dns");
    expect(info.summary).toMatch(/host "db\.internal"|ENOTFOUND|dns/i);
  });
  it("recognises ENOTFOUND by SQLSTATE code", () => {
    expect(classifyDbError({ code: "ENOTFOUND", message: "dns boom", hostname: "base" }, t).kind).toBe("dns");
  });
  it("recognises refused connections with actionable text", () => {
    const info = classifyDbError({ code: "ECONNREFUSED", message: "x" }, t);
    expect(info.kind).toBe("refused");
    expect(info.summary).toMatch(/nothing is listening|5432/i);
  });
  it("keeps auth failures separate from schema permissions", () => {
    expect(classifyDbError({ code: "28P01", message: "password authentication failed for user \"app\"" }, t).kind).toBe("auth");
    expect(classifyDbError({ code: "42501", message: "permission denied for table team_builds" }, t).kind).toBe("permission");
  });
  it("distinguishes a missing table from a missing column", () => {
    expect(classifyDbError({ code: "42P01", message: 'relation "team_builds" does not exist' }, t).kind).toBe("missing-table");
    expect(
      classifyDbError({ code: "42703", message: 'column "total_power" of relation "team_builds" does not exist' }, t).kind,
    ).toBe("missing-column");
  });
  it("strips Drizzle's Failed query prefix so SQL and params never leak", () => {
    const info = classifyDbError(
      new Error('Failed query: insert into "team_builds" ("id","name") values (default,$1)\nparams: secret-name'),
      t,
    );
    expect(info.detail).not.toContain("secret-name");
  });
});

describe("isConnectionLevel", () => {
  it("is true only for transport-level failures", () => {
    const t = target();
    expect(isConnectionLevel(classifyDbError({ code: "ENOTFOUND" }, t))).toBe(true);
    expect(isConnectionLevel(classifyDbError({ code: "42501", message: "permission" }, t))).toBe(false);
    expect(isConnectionLevel(classifyDbError({ code: "42703", message: 'column "x" does not exist' }, t))).toBe(false);
  });
});
