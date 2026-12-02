import { dbTarget } from "@/db";
import { ensureSchema, missingRequiredColumns, tableExists } from "@/db/ensure-schema";

export const dynamic = "force-dynamic";

/**
 * Readiness probe: does the app have a usable, fully-populated database?
 * Returns 503 when it does not, so it can be wired into an ALB target group or
 * a deploy gate — unlike /api/health, which is liveness only.
 */
export async function GET() {
  const guard = await ensureSchema();

  if (guard.ok) {
    const [missingColumns, tableChecks] = await Promise.all([
      missingRequiredColumns(),
      Promise.all(["fighters", "teams", "games", "stages", "team_builds", "votes"].map(async (t) => [t, await tableExists(t)] as const)),
    ]);
    const missingTables = tableChecks.filter(([, ok]) => !ok).map(([t]) => t);
    if (missingTables.length === 0 && missingColumns.length === 0) {
      return Response.json(
        {
          ok: true,
          ready: true,
          target: `${dbTarget.host}:${dbTarget.port}/${dbTarget.database}`,
          repairs: { tables: guard.created, columns: guard.addedColumns },
          ...(guard.created.length + guard.addedColumns.length > 0
            ? { repaired: { tables: guard.created, columns: guard.addedColumns } }
            : {}),
        },
        { status: 200, headers: { "cache-control": "no-store" } },
      );
    }
    return Response.json(
      {
        ok: false,
        ready: false,
        reason: "schema-incomplete",
        missingTables,
        missingColumns,
        detail: "The schema repair did not complete; the database user may not be allowed to CREATE/ALTER tables.",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  if (!dbTarget.url) {
    return Response.json(
      {
        ok: false,
        ready: false,
        reason: "not-configured",
        hint: "Set DATABASE_URL, e.g. postgresql://user:pass@host:5432/dbname",
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  if (!guard.ok) {
    return Response.json(
      {
        ok: false,
        ready: false,
        reason: guard.unreachable ? "database-unreachable" : "schema-incomplete",
        target: `${dbTarget.host}:${dbTarget.port}/${dbTarget.database}`,
        detail: guard.error,
        ...(guard.info ? { code: guard.info.code, kind: guard.info.kind } : {}),
      },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }

  return Response.json(
    {
      ok: true,
      ready: true,
      target: `${dbTarget.host}:${dbTarget.port}/${dbTarget.database}`,
      ...(guard.created.length > 0 ? { autoCreated: guard.created } : {}),
    },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
}
