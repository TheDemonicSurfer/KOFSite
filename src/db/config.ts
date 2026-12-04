/**
 * Database URL resolution, hostname auto-recovery, and diagnostics.
 *
 * WHY THIS EXISTS
 * ---------------
 * Both deployment options failed on save with
 *   getaddrinfo ENOTFOUND base
 * because `DATABASE_URL` pointed at a host (`base`) that does not resolve from
 * where the app runs. Telling the user "cannot create tables" was wrong, and
 * telling them to run a helper script they do not have was also wrong. So this
 * module (a) reports the real problem and (b) actually repairs it: when the
 * configured host is unusable we probe the well-known database hostnames and
 * transparently reconnect through the first one that answers.
 */

import { createConnection } from "node:net";
import { lookup } from "node:dns/promises";

export interface DbTarget {
  /** null when DATABASE_URL is missing/unparseable. */
  url: string | null;
  host?: string;
  port?: string;
  database?: string;
  user?: string;
  /** Human-readable problems with the value, safe to log. */
  problems: string[];
  source: "DATABASE_URL" | "PG* vars" | "unset";
}

function sanitize(raw: string): string {
  return raw
    .trim()
    .replace(/^["']|["']$/g, "") // accidental quotes in .env / compose
    .replace(/\s+/g, ""); // stray whitespace inside the value
}

function fromPgVars(): string | null {
  const host = process.env.PGHOST;
  if (!host) return null;
  const user = process.env.PGUSER || "postgres";
  const pass = process.env.PGPASSWORD || "";
  const port = process.env.PGPORT || "5432";
  const db = process.env.PGDATABASE || "postgres";
  const auth = pass
    ? `${encodeURIComponent(user)}:${encodeURIComponent(pass)}@`
    : `${encodeURIComponent(user)}@`;
  return `postgresql://${auth}${host}:${port}/${db}`;
}

/** Parse + normalize the configured Postgres target without throwing. */
export function resolveDatabaseUrl(): DbTarget {
  const raw = process.env.DATABASE_URL ? sanitize(process.env.DATABASE_URL) : "";
  const problems: string[] = [];
  let source: DbTarget["source"] = "DATABASE_URL";
  let candidate = raw;

  if (!candidate) {
    candidate = fromPgVars() ?? "";
    if (candidate) source = "PG* vars";
  }

  if (!candidate) {
    return {
      url: null,
      problems: [
        "DATABASE_URL is not set (and no PGHOST/PGDATABASE fallback was found).",
      ],
      source: "unset",
    };
  }

  // A missing scheme is the single most common typo: "base:5432/kof_db".
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    if (/^[a-z0-9_.-]+:\d+\//i.test(candidate)) {
      problems.push('Missing scheme; assuming "postgresql://" prefix.');
      candidate = `postgresql://${candidate}`;
    } else if (/^(postgres|postgresql|pg):/i.test(candidate)) {
      problems.push('Missing "//" after the scheme; normalized.');
      candidate = candidate.replace(/^(postgres|postgresql|pg):\/?(?!\/)/i, "postgresql://");
    } else {
      return {
        url: null,
        problems: [`DATABASE_URL is not a valid connection string: "${candidate.slice(0, 60)}"`],
        source,
      };
    }
  }

  const normalized = candidate.replace(/^(postgres|pg):\/\//i, "postgresql://");

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return {
      url: null,
      problems: [`DATABASE_URL could not be parsed: "${normalized.slice(0, 60)}"`],
      source,
    };
  }

  const host = parsed.hostname;
  if (!host) problems.push("No database host in the URL (…@:5432/db).");
  if (!parsed.pathname || parsed.pathname === "/") {
    problems.push("No database name in the URL (expected …/mydb).");
  }

  return {
    url: normalized,
    host: host || undefined,
    port: parsed.port || "5432",
    database: parsed.pathname.replace(/^\//, "") || undefined,
    user: parsed.username ? decodeURIComponent(parsed.username) : undefined,
    problems,
    source,
  };
}

/** URL with credentials removed — safe to return to a browser. */
export function redactUrl(url: string | null): string | null {
  if (!url) return null;
  return url.replace(/\/\/[^@/]*@/, "//***:***@");
}

/** Rebuild a connection string with a different host (keeping creds + db name). */
export function withHost(url: string, host: string, port?: string): string {
  const next = new URL(url);
  next.hostname = host;
  if (port) next.port = port;
  return next.toString();
}

/**
 * Hosts worth trying when the configured one cannot be reached, in priority
 * order. Covers: an explicit operator override, the compose service names,
 * Docker Desktop's gateway, and a local Postgres for bare-metal dev.
 */
export function candidateHosts(configured?: string): string[] {
  const list: Array<string | undefined> = [
    configured,
    process.env.DB_HOST,
    ...(process.env.DB_FALLBACK_HOSTS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    "postgres",
    "db",
    "database",
    "pg",
    "kof-db",
    "host.docker.internal",
    "127.0.0.1",
  ];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const h of list) {
    if (!h || seen.has(h)) continue;
    seen.add(h);
    out.push(h);
  }
  return out;
}

export type ProbeResult =
  | { ok: true; latencyMs: number }
  | { ok: false; reason: "dns" | "refused" | "timeout" | "error"; latencyMs: number };

/** DNS + TCP reachability probe with a hard timeout. Never throws. */
export async function probeHost(host: string, port: string | number, timeoutMs = 1500): Promise<ProbeResult> {
  const started = Date.now();
  const portNum = Number(port) || 5432;
  let settled = false;

  // Resolve first: a name that cannot resolve never needs a socket attempt.
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    try {
      await lookup(host);
    } catch {
      return { ok: false, reason: "dns", latencyMs: Date.now() - started };
    }
  }

  return new Promise((resolve) => {
    const done = (r: ProbeResult) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(r);
    };
    const socket = createConnection({ host, port: portNum }, () => {
      socket.setTimeout(timeoutMs);
      done({ ok: true, latencyMs: Date.now() - started });
    });
    socket.setTimeout(timeoutMs);
    socket.on("timeout", () => done({ ok: false, reason: "timeout", latencyMs: Date.now() - started }));
    socket.on("error", (err: NodeJS.ErrnoException) =>
      done({
        ok: false,
        reason: err.code === "ECONNREFUSED" ? "refused" : "error",
        latencyMs: Date.now() - started,
      }),
    );
  });
}

export interface HostRecovery {
  url: string;
  host: string;
  port: string;
  /** True when we moved away from the host in DATABASE_URL. */
  fellBack: boolean;
  originalHost?: string;
  /** What we tried, for the UI/logs. */
  tried: Array<{ host: string; ok: boolean; reason?: string }>;
}

/**
 * Find a usable database host. Returns null only when *nothing* answered, in
 * which case the caller keeps the configured URL and reports every attempt.
 */
export async function recoverDatabaseHost(target: DbTarget): Promise<HostRecovery | null> {
  if (!target.url) return null;
  const configuredPort = target.port ?? "5432";
  const hosts = candidateHosts(target.host);
  const ports = configuredPort === "5432" ? ["5432"] : [configuredPort, "5432"];
  const tried: HostRecovery["tried"] = [];
  let port = configuredPort;

  for (const host of hosts) {
    let res = await probeHost(host, port);
    if (!res.ok && ports.length > 1) {
      // A wrong port in DATABASE_URL is as common as a wrong hostname.
      const alt = await probeHost(host, "5432");
      if (alt.ok) {
        port = "5432";
        res = alt;
      }
    }
    tried.push({ host: port === "5432" && host !== target.host ? `${host}:5432` : host, ok: res.ok, ...(res.ok ? {} : { reason: res.reason }) });
    if (res.ok) {
      // Adopt the connection when EITHER the host or the port had to change —
      // "…@127.0.0.1:5999/app_db" against a server on 5432 is a port bug, and
      // it still needs to be reported as a repair.
      const fellBack = host !== target.host || port !== configuredPort;
      if (fellBack) {
        const why =
          host !== target.host
            ? `host "${target.host}" was unreachable`
            : `port ${configuredPort} was not accepting connections`;
        console.warn(
          `[db] ${why}; reconnected via "${host}:${port}" instead. ` +
            `Fix DATABASE_URL to remove this warning.`,
        );
      }
      return {
        url: withHost(target.url, host, port),
        host,
        port,
        fellBack,
        originalHost: target.host,
        tried,
      };
    }
  }

  console.error(
    `[db] no database host reachable. tried: ${tried.map((t) => `${t.host}(${t.reason})`).join(", ")}`,
  );
  return { url: target.url, host: target.host ?? "", port, fellBack: false, originalHost: target.host, tried };
}

export interface DbErrorInfo {
  kind:
    | "dns"
    | "refused"
    | "timeout"
    | "auth"
    | "permission"
    | "missing-table"
    | "missing-column"
    | "network"
    | "not-configured"
    | "unknown";
  code?: string;
  /** One-line, operator-actionable, no secrets. */
  summary: string;
  /** Safe detail for logs only. */
  detail: string;
  host?: string;
}

/**
 * Classify a Postgres/driver error. Never blame table permissions for a
 * transport failure — that is what produced the misleading
 * "The database user cannot create tables (getaddrinfo ENOTFOUND base)".
 */
export function classifyDbError(e: unknown, target: DbTarget): DbErrorInfo {
  interface PgLike {
    code?: string;
    message?: string;
    detail?: string;
    syscall?: string;
    hostname?: string;
    port?: string | number;
    errno?: string;
  }
  const err = (e ?? {}) as PgLike & { error?: PgLike; cause?: PgLike };
  const pg: PgLike = err.error ?? err.cause ?? err;
  const code = pg.code ?? err.code;
  const raw = (pg.message ?? err.message ?? "unknown database error").trim();
  // Drizzle wraps driver failures as "Failed query: <sql>\nparams: <values>".
  // Neither the SQL text nor the bound parameters may reach logs, health
  // responses or UI banners, so the raw wrapper is discarded wholesale.
  const isDrizzleWrapper = /^Failed query:/i.test(raw);
  const queryFree = isDrizzleWrapper
    ? "The database rejected the query (details in the server logs)"
    : raw;
  const message = queryFree.split("\n")[0].trim() || raw;
  const host = pg.hostname ?? target.host;
  const base = { code, detail: queryFree.slice(0, 400), host };
  const port = pg.port ?? target.port ?? "5432";

  const dnsHint =
    `Postgres DNS lookup failed for host "${host}". This is a hostname/network issue, ` +
    `not a table-permission issue. Bring up the Docker database so the name resolves: ` +
    `"docker compose up -d --build", or "sh docker/standalone-up.sh". For an external ` +
    `database, set DATABASE_URL to a host reachable from the app container (inside a ` +
    `container "localhost" is the container itself — use the service name, or ` +
    `host.docker.internal for a database on the host). The app already auto-retried the ` +
    `well-known names: ${candidateHosts(host).join(", ")}.`;

  if (code === "ENOTFOUND" || /ENOTFOUND/i.test(raw)) {
    return { kind: "dns", summary: dnsHint, ...base };
  }
  if (code === "EAI_AGAIN") {
    return { kind: "dns", summary: `DNS temporarily failing for "${host}". ${dnsHint}`, ...base };
  }
  if (code === "ECONNREFUSED") {
    return {
      kind: "refused",
      summary: `Nothing is listening on ${host}:${port}. Start the database (docker compose up -d postgres) or publish its port.`,
      ...base,
    };
  }
  if (code === "ETIMEDOUT" || /timeout/i.test(raw)) {
    return { kind: "timeout", summary: `Timed out reaching ${host}:${port}. Check firewall/security-group rules.`, ...base };
  }
  if (code === "28P01" || /password authentication failed/i.test(raw)) {
    return { kind: "auth", summary: `Postgres rejected the credentials for user "${target.user ?? "?"}". Check DB_PASSWORD / the password in DATABASE_URL.`, ...base };
  }
  if (code === "3D000" || (/does not exist/i.test(raw) && /database/i.test(raw))) {
    return { kind: "unknown", summary: `Database "${target.database ?? "?"}" does not exist on ${host}. Create it or fix the path in DATABASE_URL.`, ...base };
  }
  if (code === "42501" || /permission denied/i.test(raw)) {
    return { kind: "permission", summary: `User "${target.user ?? "?"}" lacks permission on this schema (GRANT needed).`, ...base };
  }
  if (code === "42703" || /column .* does not exist/i.test(raw)) {
    // `column "total_power" of relation "team_builds" does not exist` is a
    // schema-drift problem, not a missing table.
    const match = raw.match(/column "([^"]+)" of relation "([^"]+)"/i)
      ?? raw.match(/column ["']?([\w.]+)["']? of relation ["']?([\w.]+)["']?/i);
    const column = match?.[1] ?? "unknown";
    const table = match?.[2] ?? "unknown";
    return {
      kind: "missing-column",
      summary: `The database column "${column}" on table "${table}" is missing or out of date. The app adds missing columns automatically; if this persists, its database user may not be allowed to run ALTER TABLE.`,
      ...base,
    };
  }
  if (code === "42P01" || /relation .* does not exist/i.test(raw)) {
    const table = raw.match(/relation "([^"]+)"/i)?.[1];
    return {
      kind: "missing-table",
      summary: table
        ? `The required table "${table}" is missing from the connected database.`
        : "A required table is missing from the connected database.",
      ...base,
    };
  }
  if (code === "ECONNRESET" || code === "EPIPE" || code === "ENETUNREACH" || code === "EHOSTUNREACH") {
    return { kind: "network", summary: `Network error talking to ${host}:${port}.`, ...base };
  }
  return { kind: "unknown", summary: message.slice(0, 200), ...base };
}

export function isConnectionLevel(info: DbErrorInfo): boolean {
  return info.kind === "dns" || info.kind === "refused" || info.kind === "timeout" || info.kind === "network";
}
