import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import * as schema from "@/db/schema";
import {
  candidateHosts,
  recoverDatabaseHost,
  resolveDatabaseUrl,
  type DbTarget,
  type HostRecovery,
} from "@/db/config";

/**
 * Lazily-created, self-healing database client.
 *
 * Two failure modes are handled here:
 *  1. `DATABASE_URL` missing/malformed must NOT crash the process. Previously a
 *     throw at import time took down every route (including /api/health), so
 *     Docker restarted the container forever instead of showing a reason.
 *  2. `DATABASE_URL` pointing at an unresolvable host (e.g. `@base`, or
 *     `localhost` inside a container). Reads/writes used to fail with
 *     "getaddrinfo ENOTFOUND base" and the UI blamed the table schema. Now we
 *     probe the well-known database hostnames and reconnect through whichever
 *     one answers, transparently.
 */

/** Live, mutable view of the effective target (updated if we recover). */
export const dbTarget: DbTarget = resolveDatabaseUrl();

let currentPool: Pool | null = null;
let currentDb: NodePgDatabase<typeof schema> | null = null;
let recovery: HostRecovery | null = null;
let lastFailure: string | null = null;
let connectAttempted = false;
let connectFailed = false;
let lastRecoveryAt = 0;

/** Cooldown so a health probe loop cannot hammer dead hosts. */
const RECOVERY_COOLDOWN_MS = 20000;

function poolConfig(connectionString: string): PoolConfig {
  return {
    connectionString,
    // Fail fast: the request path reports the error instead of hanging for 30s.
    connectionTimeoutMillis: 5000,
    query_timeout: 15000,
    idleTimeoutMillis: 30000,
    max: 5,
  };
}

function buildPool(connectionString: string): Pool {
  const p = new Pool(poolConfig(connectionString));
  p.on("error", (err) => {
    lastFailure = err.message;
    console.error("[db] idle client error:", err.message);
  });
  return p;
}

export function missingUrlMessage(): string {
  return (
    "DATABASE_URL is not configured. " +
    (dbTarget.problems[0] ? dbTarget.problems[0] + " " : "") +
    "Set it in .env (see .env.example) or pass DB_HOST."
  );
}

function rebuild(connectionString: string): void {
  const old = currentPool;
  currentPool = buildPool(connectionString);
  currentDb = drizzle(currentPool, { schema });
  if (old) {
    // End the stale pool asynchronously; never block or throw from a request.
    void old.end().catch(() => undefined);
  }
}

/** Pool for low-level queries. Throws a clear message when unconfigured. */
export function getPool(): Pool | null {
  if (!dbTarget.url) return null;
  if (!currentPool) rebuild(dbTarget.url);
  return currentPool;
}

export const pool = new Proxy({} as Pool, {
  get(_t, prop) {
    const p = getPool();
    if (!p) throw new Error(missingUrlMessage());
    const value = (p as unknown as Record<string | symbol, unknown>)[prop as string];
    return typeof value === "function"
      ? (value as (...a: unknown[]) => unknown).bind(p)
      : value;
  },
});

/**
 * Drizzle client. A Proxy so that a host recovery (which swaps the pool) is
 * picked up by every caller, including modules that captured `db` at import.
 */
export const db = new Proxy({} as NodePgDatabase<typeof schema>, {
  get(_t, prop) {
    const p = getPool();
    if (!p) throw new Error(missingUrlMessage());
    if (!currentDb) currentDb = drizzle(p, { schema });
    const value = (currentDb as unknown as Record<string | symbol, unknown>)[prop as string];
    return typeof value === "function"
      ? (value as (...a: unknown[]) => unknown).bind(currentDb)
      : value;
  },
});

/**
 * Ensure a usable connection, repairing an unreachable host if needed.
 * Safe to call at the top of every route: it probes at most once, and retries
 * no more often than RECOVERY_COOLDOWN_MS.
 */
export async function ensureConnection(
  options: { force?: boolean } = {},
): Promise<{ ok: boolean; error?: string; recovery: HostRecovery | null }> {
  if (!dbTarget.url) {
    return { ok: false, error: missingUrlMessage(), recovery: null };
  }

  // Remembered outcome of the previous attempt: a *successful* connection is
  // never re-probed, and a failed one is retried only after the cooldown, so a
  // Docker health loop cannot hammer a dead host.
  if (!options.force && connectAttempted) {
    if (!connectFailed) return { ok: true, recovery };
    if (Date.now() - lastRecoveryAt < RECOVERY_COOLDOWN_MS) {
      return { ok: false, error: lastFailure ?? "Database unreachable", recovery };
    }
  }

  connectAttempted = true;
  lastRecoveryAt = Date.now();

  const host = dbTarget.host;
  // Fast path: an explicitly reachable configured host needs no probing.
  if (await configuredHostWorks()) {
    connectFailed = false;
    return { ok: true, recovery };
  }

  // An authentication failure means the host is right and the password is not.
  // Switching hosts there would mask a credentials problem (or, worse, connect
  // to a different database that happens to accept them), so stop and report.
  if (lastFailure && /password authentication failed|28P01|no pg_hba.conf entry/i.test(lastFailure)) {
    connectFailed = true;
    return {
      ok: false,
      recovery: null,
      error:
        `Postgres rejected the credentials for host "${host}". The host resolves — ` +
        `fix DB_PASSWORD / the password in DATABASE_URL. (Host fallback is skipped ` +
        `for authentication errors on purpose.)`,
    };
  }

  console.warn(
    `[db] configured host "${host}" is not usable; trying ${candidateHosts(host)
      .filter((h) => h !== host)
      .join(", ")}`,
  );

  const found = await recoverDatabaseHost(dbTarget);
  recovery = found;
  lastFailure = found?.tried.some((t) => t.ok)
    ? null
    : `No database host reachable (tried: ${found?.tried.map((t) => `${t.host}:${t.reason}`).join(", ") ?? host})`;

  if (found && found.fellBack) {
    // Adopt the working host for this process: update the live target and swap
    // the pool so every subsequent query (and every error message) is accurate.
    Object.assign(dbTarget, { url: found.url, host: found.host, port: found.port });
    rebuild(found.url);
    try {
      const p = getPool();
      await p?.query("select 1");
      lastFailure = null;
      console.log(`[db] recovered: now connected via "${found.host}:${found.port}"`);
      connectFailed = false;
      return { ok: true, recovery: found };
    } catch (e) {
      const message = (e as Error).message;
      lastFailure = message;
      connectFailed = true;
      return { ok: false, error: message, recovery: found };
    }
  }

  connectFailed = true;
  return { ok: false, error: lastFailure ?? "Database unreachable", recovery: found };
}

async function configuredHostWorks(): Promise<boolean> {
  try {
    const p = getPool();
    if (!p) return false;
    await p.query("select 1");
    return true;
  } catch (e) {
    lastFailure = (e as Error).message;
    return false;
  }
}

/**
 * Called by routes after a query fails with a transport error: gives the app a
 * second chance to adopt a working host, so the *user's* action succeeds rather
 * than only producing a nicer error message.
 */
export async function retryAfterRecovery(): Promise<boolean> {
  const before = dbTarget.host;
  const res = await ensureConnection({ force: true });
  return res.ok && dbTarget.host !== before;
}

export interface DbStatus {
  configured: boolean;
  connected: boolean;
  error?: string;
  target: {
    host?: string;
    port?: string;
    database?: string;
    source: DbTarget["source"];
  };
  recovered?: boolean;
  originalHost?: string;
  tried?: HostRecovery["tried"];
}

export async function getDbStatus(): Promise<DbStatus> {
  const snapshot = () => ({
    host: dbTarget.host,
    port: dbTarget.port,
    database: dbTarget.database,
    source: dbTarget.source,
  });

  if (!dbTarget.url) {
    return { configured: false, connected: false, error: missingUrlMessage(), target: snapshot() };
  }

  try {
    const p = getPool();
    await p?.query("select 1");
    lastFailure = null;
    return {
      configured: true,
      connected: true,
      target: snapshot(),
      ...(recovery?.fellBack ? { recovered: true, originalHost: recovery.originalHost } : {}),
    };
  } catch (e) {
    const message = (e as Error).message;
    lastFailure = message;
    return {
      configured: true,
      connected: false,
      error: message,
      target: snapshot(),
      ...(recovery ? { tried: recovery.tried } : {}),
    };
  }
}

export function getConnectionDiagnostics() {
  return {
    configured: Boolean(dbTarget.url),
    effectiveHost: dbTarget.host ?? null,
    port: dbTarget.port ?? null,
    database: dbTarget.database ?? null,
    source: dbTarget.source,
    recovered: recovery?.fellBack ?? false,
    originalHost: recovery?.originalHost ?? null,
    tried: recovery?.tried ?? [],
    candidates: candidateHosts(dbTarget.host),
    lastFailure,
    problems: dbTarget.problems,
  };
}
