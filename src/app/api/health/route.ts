import { getConnectionDiagnostics, getDbStatus } from "@/db";
import { ensureSchema, missingRequiredColumns, tableExists } from "@/db/ensure-schema";

export const dynamic = "force-dynamic";

const EXPECTED_TABLES = ["fighters", "teams", "games", "stages", "team_builds", "votes"];

/**
 * Liveness probe — always 200 while the Node process can serve traffic.
 *
 * It used to return 503 whenever a table was missing or the DB was down, which
 * made Docker's HEALTHCHECK fail and restart-loop the container (and blocked
 * `docker compose up` on `condition: service_healthy`). The web tier is healthy
 * without a database — it renders from fallback data — so liveness must not
 * depend on it. Deep database checks live in /api/health/db.
 */
export async function GET() {
  const [status, diag] = [await getDbStatus(), getConnectionDiagnostics()];

  let tables: string[] = [];
  let missing: string[] = [];
  let missingColumns: string[] = [];
  if (status.connected) {
    const results = await Promise.all(
      EXPECTED_TABLES.map(async (t) => [t, await tableExists(t)] as const),
    );
    tables = results.filter(([, ok]) => ok).map(([t]) => t);
    missing = results.filter(([, ok]) => !ok).map(([t]) => t);

    // Opportunistic repair: creates missing tables AND adds columns that older
    // installs are missing (e.g. team_builds.total_power).
    if (missing.length > 0) {
      const guard = await ensureSchema();
      if (guard.created.length > 0) {
        tables = [...tables, ...guard.created];
        missing = missing.filter((t) => !guard.created.includes(t));
      }
    } else {
      await ensureSchema();
    }
    missingColumns = await missingRequiredColumns();
  }
  const complete = status.connected && missing.length === 0 && missingColumns.length === 0;

  return Response.json(
    {
      ok: true,
      service: "kof-web",
      uptimeSeconds: Math.round(process.uptime()),
      database: {
        configured: status.configured,
        // Present when DATABASE_URL pointed at an unreachable host and we
        // reconnected through a different one — the operator must still fix it.
        ...(diag.recovered
          ? { recovered: true, configuredHost: diag.originalHost, note: "DATABASE_URL host was unreachable; reconnected via a fallback hostname." }
          : {}),
        triedHosts: diag.tried,
        connected: status.connected,
        host: status.target.host ?? null,
        port: status.target.port ?? null,
        name: status.target.database ?? null,
        source: status.target.source,
        ...(status.error ? { error: status.error.split("\n")[0].slice(0, 200) } : {}),
        ...(missing.length > 0 ? { missingTables: missing } : {}),
        ...(missingColumns.length > 0 ? { missingColumns } : {}),
        tables: tables.length ? tables : undefined,
      },
      mode: complete ? "postgresql" : "fallback",
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}
