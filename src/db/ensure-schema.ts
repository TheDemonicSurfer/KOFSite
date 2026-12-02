import { dbTarget, ensureConnection, pool } from "@/db";
import { ensureReferenceData } from "@/lib/seed";
import { classifyDbError, type DbErrorInfo } from "@/db/config";
import { addColumnSql, REQUIRED_COLUMNS } from "@/db/schema-columns";

/**
 * Add columns that older installs are missing.
 *
 * This is deliberately additive. CREATE TABLE IF NOT EXISTS is a no-op against
 * a legacy relation, so without this step the app can report "table exists"
 * while every query fails with `column "total_power" ... does not exist`.
 */
export async function addMissingColumns(): Promise<string[]> {
  const tables = Object.keys(REQUIRED_COLUMNS);
  const existing = await pool.query<{ table_name: string; column_name: string }>(
    `SELECT table_name, column_name
       FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = ANY($1::text[])`,
    [tables],
  );
  const found = new Set(existing.rows.map((r) => `${r.table_name}.${r.column_name}`));
  const added: string[] = [];

  for (const [table, columns] of Object.entries(REQUIRED_COLUMNS)) {
    for (const col of columns) {
      const key = `${table}.${col.name}`;
      if (found.has(key)) continue;
      try {
        await pool.query(addColumnSql(table, col));
        added.push(key);
        found.add(key);
        console.log(`[db] schema repair: added missing column ${key}`);
      } catch (error) {
        const info = classifyDbError(error, dbTarget);
        const wrapped = new Error(
          `Could not add missing column "${table}"."${col.name}" (${col.type}): ${info.summary}`,
        ) as Error & { dbInfo?: DbErrorInfo };
        wrapped.dbInfo = info;
        throw wrapped;
      }
    }
  }

  return added;
}

/** Missing columns that remain after the guard has tried to repair them. */
export async function missingRequiredColumns(): Promise<string[]> {
  try {
    const tables = Object.keys(REQUIRED_COLUMNS);
    const existing = await pool.query<{ table_name: string; column_name: string }>(
      `SELECT table_name, column_name
         FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND table_name = ANY($1::text[])`,
      [tables],
    );
    const found = new Set(existing.rows.map((r) => `${r.table_name}.${r.column_name}`));
    return Object.entries(REQUIRED_COLUMNS).flatMap(([table, columns]) =>
      columns.filter((c) => !found.has(`${table}.${c.name}`)).map((c) => `${table}.${c.name}`),
    );
  } catch {
    return [];
  }
}

/**
 * Runtime, idempotent schema guard.
 *
 * WHY THIS EXISTS
 * ---------------
 * Tables were previously created *only* by `drizzle-kit push` (a dev-time CLI)
 * or by `docker/init.sql` (which the official postgres image runs **only when
 * the data directory is empty**). So on any database created before a table was
 * added to `src/db/schema.ts` — a stale Docker volume, a preview DB, RDS, etc. —
 * the write queries blew up with:
 *
 *   Failed query: insert into "team_builds" (...) values (default, $1, ...)
 *
 * The guard reconciles the schema at runtime on first use, so every write path
 * works regardless of how (or whether) the database was bootstrapped.
 * DDL below mirrors `src/db/schema.ts` exactly and is `IF NOT EXISTS`, so it is
 * safe to run repeatedly.
 */

const TABLES: Array<{ name: string; ddl: string }> = [
  {
    name: "store_orders",
    ddl: `CREATE TABLE IF NOT EXISTS store_orders (
      id uuid PRIMARY KEY, owner_hash text NOT NULL, sku text NOT NULL,
      amount integer NOT NULL, currency text NOT NULL, provider text NOT NULL,
      status text NOT NULL DEFAULT 'pending', price_id text, session_id text UNIQUE,
      created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz
    )`,
  },
  {
    name: "fighters",
    ddl: `CREATE TABLE IF NOT EXISTS "fighters" (
      "id" serial PRIMARY KEY,
      "name" text NOT NULL,
      "team" text NOT NULL,
      "origin" text NOT NULL,
      "fighting_style" text NOT NULL,
      "power" integer NOT NULL DEFAULT 80,
      "speed" integer NOT NULL DEFAULT 80,
      "technique" integer NOT NULL DEFAULT 80,
      "stamina" integer NOT NULL DEFAULT 80,
      "description" text NOT NULL,
      "color" text NOT NULL DEFAULT '#dc2626',
      "debut" text NOT NULL,
      "is_boss" boolean DEFAULT false,
      "votes" integer DEFAULT 0
    )`,
  },
  {
    name: "teams",
    ddl: `CREATE TABLE IF NOT EXISTS "teams" (
      "id" serial PRIMARY KEY,
      "name" text NOT NULL,
      "members" text NOT NULL,
      "description" text NOT NULL,
      "color" text NOT NULL DEFAULT '#dc2626',
      "wins" integer DEFAULT 0
    )`,
  },
  {
    name: "games",
    ddl: `CREATE TABLE IF NOT EXISTS "games" (
      "id" serial PRIMARY KEY,
      "title" text NOT NULL,
      "year" integer NOT NULL,
      "description" text NOT NULL,
      "platform" text NOT NULL
    )`,
  },
  {
    name: "stages",
    ddl: `CREATE TABLE IF NOT EXISTS "stages" (
      "id" serial PRIMARY KEY,
      "name" text NOT NULL,
      "location" text NOT NULL,
      "description" text NOT NULL,
      "year" text NOT NULL
    )`,
  },
  {
    name: "team_builds",
    ddl: `CREATE TABLE IF NOT EXISTS "team_builds" (
      "id" serial PRIMARY KEY,
      "name" text NOT NULL,
      "fighter1" text NOT NULL,
      "fighter2" text NOT NULL,
      "fighter3" text NOT NULL,
      "total_power" integer NOT NULL,
      "created_at" timestamp DEFAULT now()
    )`,
  },
  {
    name: "app_meta",
    ddl: `CREATE TABLE IF NOT EXISTS "app_meta" (
      "key" text PRIMARY KEY,
      "value" text NOT NULL,
      "updated_at" timestamp DEFAULT now()
    )`,
  },
  {
    name: "votes",
    ddl: `CREATE TABLE IF NOT EXISTS "votes" (
      "id" serial PRIMARY KEY,
      "fighter_id" integer NOT NULL,
      "fighter_name" text NOT NULL,
      "created_at" timestamp DEFAULT now()
    )`,
  },
];

export interface SchemaGuardResult {
  ok: boolean;
  /** Tables that were missing and have now been created. */
  created: string[];
  /** Columns added to legacy tables, e.g. "team_builds.total_power". */
  addedColumns: string[];
  /** Present only when the guard could not run. */
  error?: string;
  /** Structured detail for logs and API responses. */
  info?: DbErrorInfo;
  /** True when the guard was skipped because the DB is unreachable. */
  unreachable?: boolean;
}

let guard: Promise<SchemaGuardResult> | null = null;
/** Only successes are cached; failures are retried after this backoff. */
let lastFailureAt = 0;
let lastFailureResult: SchemaGuardResult | null = null;
const FAILURE_BACKOFF_MS = 15000;

function rememberFailure(result: SchemaGuardResult): SchemaGuardResult {
  lastFailureAt = Date.now();
  lastFailureResult = result;
  return result;
}

function rememberSuccess(result: SchemaGuardResult): SchemaGuardResult {
  lastFailureAt = 0;
  lastFailureResult = null;
  return result;
}

async function runGuard(): Promise<SchemaGuardResult> {
  const created: string[] = [];
  const addedColumns: string[] = [];

  if (!dbTarget.url) {
    return {
      ok: false,
      created,
      addedColumns,
      unreachable: true,
      error:
        "DATABASE_URL is not configured, so no schema check was possible. " +
        (dbTarget.problems[0] ?? ""),
    };
  }

  // Repair an unreachable host first (see ensureConnection): a DATABASE_URL
  // pointing at a name that does not resolve used to be reported here as a
  // table-privileges problem. Then confirm the server actually answers before
  // running any DDL.
  const conn = await ensureConnection();
  if (!conn.ok && !conn.recovery?.tried.some((t) => t.ok)) {
    // Preserve the real reason. Reporting an auth problem as "dns" is how a bad
    // password ended up described to users as "database could not be reached".
    const looksLikeAuth = /credential|password/i.test(conn.error ?? "");
    return {
      ok: false,
      created,
      addedColumns,
      unreachable: true,
      error: conn.error,
      info: {
        kind: looksLikeAuth ? "auth" : "dns",
        summary: conn.error ?? "Database unreachable",
        detail: conn.error ?? "",
        host: dbTarget.host,
      },
    };
  }

  try {
    await pool.query("select 1");
  } catch (e) {
    const info = classifyDbError(e, dbTarget);
    lastFailureAt = Date.now();
    guard = null; // never cache an unreachable-DB result
    return {
      ok: false,
      created,
      addedColumns,
      unreachable: isRetryableFailure(info),
      error: info.summary,
      info,
    };
  }

  try {
    for (const table of TABLES) {
      const existing = await pool.query(
        `SELECT 1 FROM information_schema.tables
           WHERE table_schema = current_schema() AND table_name = $1`,
        [table.name],
      );
      if (existing.rowCount === 0) {
        await pool.query(table.ddl);
        created.push(table.name);
        console.log(`[db] schema guard: created missing table "${table.name}"`);
      }
    }

    // A legacy table can exist while lacking columns the app queries/writes.
    // Repair it before touching any data.
    const repaired = await addMissingColumns();
    addedColumns.push(...repaired);

    // Defensive: if rows were ever loaded with explicit ids (a hand-run seed
    // script, a restore, etc.) the sequence can lag behind and the next insert
    // would hit a primary-key violation. Fast-forward each sequence to max(id).
    for (const table of TABLES) {
      if (table.name === "store_orders" || table.name === "app_meta") continue;
      try {
        await pool.query(
          `SELECT setval(
             pg_get_serial_sequence('${table.name}', 'id'),
             GREATEST((SELECT COALESCE(MAX("id"), 0) + 1 FROM "${table.name}"), 1),
             false
           )`,
        );
      } catch {
        // Sequence repair is best-effort; never block a request on it.
      }
    }

    if (created.length > 0) {
      console.log(`[db] schema guard reconciled ${created.length} table(s)`);
    }

    // Reference data is declared once, in src/lib/data.ts. Whenever the database
    // is empty, or holds a stale revision (its fingerprint no longer matches),
    // re-sync it here so the API, the UI and docker volumes can never disagree.
    // A failure here is not fatal: routes fall back to the bundled data.
    try {
      const result = await ensureReferenceData();
      if (result?.changed) {
        console.log(
          `[db] reference data re-synced (${result.counts.fighters} fighters, ` +
          `${result.counts.games} games) - fingerprint ` +
          `${result.fromFingerprint ?? "none"} -> ${result.toFingerprint}`,
        );
      }
    } catch (e) {
      console.warn("[db] reference data sync skipped:", (e as Error).message.split("\n")[0]);
    }

    return { ok: true, created, addedColumns };
  } catch (e) {
    const info = (e as { dbInfo?: DbErrorInfo }).dbInfo ?? classifyDbError(e, dbTarget);
    lastFailureAt = Date.now();
    guard = null;
    console.error("[db] schema guard could not run:", (e as Error).message);
    // Preserve the original message when it is already the precise diagnostic.
    const precise = (e as Error)?.message?.startsWith("Could not add missing column")
      ? (e as Error).message
      : null;
    return {
      ok: false,
      created,
      addedColumns,
      error:
        precise ??
        (info.kind === "permission"
          ? `User "${dbTarget.user ?? "?"}" cannot create tables in schema "public". ${info.summary} Grant CREATE on schema public, or run drizzle-kit push / docker/init.sql as the owner.`
          : info.kind === "missing-table"
            ? "Tables are still missing after a repair attempt. Run drizzle-kit push or apply docker/init.sql."
            : info.summary),
      info,
    };
  }
}

/**
 * Whether a guard failure means "the user should be able to retry later"
 * (transport/config) versus "the schema is wrong" (needs an operator).
 */
function isRetryableFailure(info?: DbErrorInfo): boolean {
  if (!info) return false;
  return info.kind === "dns" || info.kind === "refused" || info.kind === "timeout" || info.kind === "network" || info.kind === "not-configured";
}

/**
 * Ensure every table in `src/db/schema.ts` exists.
 *
 * Successes are cached for the process lifetime; failures are NOT cached, so
 * fixing DATABASE_URL or bringing the db container up recovers without a
 * restart. Consecutive failures are throttled by FAILURE_BACKOFF_MS so a
 * Docker health probe (every 30s) or a compose restart loop cannot hammer a
 * dead host. Pass `{ force: true }` to bypass both.
 */
export async function ensureSchema(options: { force?: boolean } = {}): Promise<SchemaGuardResult> {
  const run = async (): Promise<SchemaGuardResult> => {
    try {
      const result = await runGuard();
      return result.ok ? rememberSuccess(result) : rememberFailure(result);
    } catch (error) {
      // runGuard catches everything it expects; this is the last-resort net.
      const info = classifyDbError(error, dbTarget);
      return rememberFailure({
        ok: false,
        created: [],
        addedColumns: [],
        error: info.summary,
        info,
        unreachable: isRetryableFailure(info),
      });
    }
  };

  if (options.force) {
    guard = run();
    return guard;
  }
  if (guard) {
    // A database can be restored or edited after the first request. Verify the
    // column contract on every cached read; re-run the repair if it drifted.
    const missing = await missingRequiredColumns();
    if (missing.length === 0) return guard;
    console.warn(`[db] schema drift detected: ${missing.join(", ")} — repairing`);
    guard = null;
  }
  if (lastFailureAt && Date.now() - lastFailureAt < FAILURE_BACKOFF_MS && lastFailureResult) {
    // Return the SAME diagnosed error rather than erasing it with a generic
    // "retrying shortly" message. Prevents a permission/schema failure from
    // being reported as a network outage on the very next request.
    return lastFailureResult;
  }
  guard = run();
  return guard;
}

/** Narrow guard for a single table, used by the health endpoint. */
export async function tableExists(name: string): Promise<boolean> {
  try {
    const res = await pool.query(
      `SELECT 1 FROM information_schema.tables
         WHERE table_schema = current_schema() AND table_name = $1`,
      [name],
    );
    return (res.rowCount ?? 0) > 0;
  } catch {
    return false;
  }
}

/**
 * Turn a Postgres/Drizzle error into something a human can act on.
 * Delegates to classifyDbError so the whole app shares one vocabulary, and
 * strips Drizzle's `Failed query: <SQL>\nparams:` echo so responses never leak
 * queries or user data.
 */
export function describeDbError(e: unknown): {
  code?: string;
  message: string;
  kind?: DbErrorInfo["kind"];
  summary?: string;
} {
  const info = classifyDbError(e, dbTarget);
  return {
    code: info.code,
    message: info.detail || info.summary,
    kind: info.kind,
    summary: info.summary,
  };
}
