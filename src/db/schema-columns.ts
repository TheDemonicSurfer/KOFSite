/**
 * Column-level schema contract, used to repair *existing* tables.
 *
 * A table created by an earlier build of this app may exist while missing a
 * column the current queries depend on:
 *
 *   column "total_power" of relation "team_builds" does not exist
 *
 * `CREATE TABLE IF NOT EXISTS` cannot fix that because the relation already
 * exists. The runtime guard must therefore also reconcile columns:
 *
 *   ALTER TABLE "team_builds" ADD COLUMN IF NOT EXISTS "total_power" ...
 *
 * This file intentionally lists only non-primary-key columns. PostgreSQL
 * backfills existing rows with the supplied default when the column is added.
 * No column is dropped, renamed, or retyped, and no user data is discarded.
 *
 * `nullable` mirrors src/db/schema.ts; a nullable spec leaves the new column
 * nullable, everything else gets a safe default and NOT NULL.
 */

export type ColumnSpec = {
  name: string;
  /** SQL type name (trusted constant, interpolated deliberately). */
  type: string;
  /** SQL literal used both for DEFAULT and backfilling existing rows. */
  fallback?: string;
  nullable?: boolean;
};

const text = (name: string, fallback = ""):
  ColumnSpec => ({ name, type: "text", fallback: `'${fallback.replace(/'/g, "''")}'` });
const requiredText = (name: string, fallback: string) => text(name, fallback);
const int = (name: string, fallback = 0): ColumnSpec => ({ name, type: "integer", fallback: String(fallback) });
const bool = (name: string, fallback: boolean): ColumnSpec => ({ name, type: "boolean", fallback: String(fallback), nullable: true });
const plainTimestamp = (name: string, nullable = true): ColumnSpec => ({ name, type: "timestamp", fallback: "now()", nullable });
const timestamptz = (name: string, nullable: boolean): ColumnSpec => ({ name, type: "timestamptz", fallback: "now()", nullable });

export const REQUIRED_COLUMNS: Record<string, ColumnSpec[]> = {
  fighters: [
    requiredText("name", "Unknown fighter"),
    requiredText("team", "Unknown team"),
    requiredText("origin", "Unknown"),
    requiredText("fighting_style", "Unknown"),
    int("power", 80),
    int("speed", 80),
    int("technique", 80),
    int("stamina", 80),
    requiredText("description", ""),
    requiredText("color", "#dc2626"),
    requiredText("debut", "KOF '94"),
    bool("is_boss", false),
    { name: "votes", type: "integer", fallback: "0", nullable: true },
  ],
  teams: [
    requiredText("name", "Unknown team"),
    requiredText("members", ""),
    requiredText("description", ""),
    requiredText("color", "#dc2626"),
    { name: "wins", type: "integer", fallback: "0", nullable: true },
  ],
  games: [
    requiredText("title", "Unknown game"),
    int("year", 1994),
    requiredText("description", ""),
    requiredText("platform", ""),
  ],
  stages: [
    requiredText("name", "Unknown stage"),
    requiredText("location", ""),
    requiredText("description", ""),
    requiredText("year", "'94"),
  ],
  team_builds: [
    requiredText("name", "Untitled Team"),
    requiredText("fighter1", ""),
    requiredText("fighter2", ""),
    requiredText("fighter3", ""),
    int("total_power", 0),
    plainTimestamp("created_at"),
  ],
  votes: [
    { name: "fighter_id", type: "integer", fallback: "0" },
    requiredText("fighter_name", "Unknown fighter"),
    plainTimestamp("created_at"),
  ],
  app_meta: [
    requiredText("value", ""),
    plainTimestamp("updated_at"),
  ],
  store_orders: [
    requiredText("owner_hash", ""),
    requiredText("sku", ""),
    int("amount", 0),
    requiredText("currency", "usd"),
    requiredText("provider", "demo"),
    requiredText("status", "pending"),
    { name: "price_id", type: "text", nullable: true },
    { name: "session_id", type: "text", nullable: true },
    timestamptz("created_at", false),
    timestamptz("completed_at", true),
  ],
};

/** PostgreSQL DDL for one missing column. All identifiers are constant strings. */
export function addColumnSql(table: string, col: ColumnSpec): string {
  if (col.nullable) return `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "${col.name}" ${col.type}`;
  const fallback = col.fallback ?? "''";
  return `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "${col.name}" ${col.type} DEFAULT ${fallback} NOT NULL`;
}

/**
 * Explicit column lists for writes that should never rely on automatic
 * introspection of the connected table. TypeScript still checks the names via
 * the callers' types.
 */
export const TEAM_BUILD_WRITE_COLUMNS = [
  "name",
  "fighter1",
  "fighter2",
  "fighter3",
  "total_power",
  "created_at",
] as const;
