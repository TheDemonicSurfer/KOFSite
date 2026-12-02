import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db, getConnectionDiagnostics } from "@/db";
import { teamBuilds } from "@/db/schema";
import { describeDbError, ensureSchema } from "@/db/ensure-schema";
import { withDbRetry } from "@/db/with-retry";

export const dynamic = "force-dynamic";

const MAX_NAME_LENGTH = 80;

function cleanString(value: unknown, maxLength: number): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value)
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, maxLength);
}

/** A 42P01 "undefined_table" (or a dropped column) means the schema drifted. */
function isSchemaDrift(code?: string, message?: string): boolean {
  return (
    code === "42P01" ||
    code === "42703" ||
    /relation .* does not exist|column .* does not exist/i.test(message ?? "")
  );
}

/**
 * Validate + whitelist the incoming payload.
 *
 * The original handler did `db.insert(teamBuilds).values(body)` with the raw
 * request body, so any extra key (or a `NaN`/`null` totalPower serialised by
 * JSON) became a failed insert. Unknown keys are ignored and every field is
 * coerced.
 */
function parseBuildPayload(raw: unknown) {
  const body = (raw ?? {}) as Record<string, unknown>;

  const name = cleanString(body.name, MAX_NAME_LENGTH) || "Untitled Team";
  const fighter1 = cleanString(body.fighter1, 60);
  const fighter2 = cleanString(body.fighter2, 60);
  const fighter3 = cleanString(body.fighter3, 60);

  const picks = [fighter1, fighter2, fighter3];
  if (picks.some((f) => f.length === 0)) {
    return {
      error:
        "A team needs exactly three fighters — fighter1, fighter2 and fighter3 are all required.",
    } as const;
  }

  const parsedPower =
    typeof body.totalPower === "number"
      ? body.totalPower
      : Number.parseInt(String(body.totalPower ?? ""), 10);

  // A non-finite power (JSON `null`/`NaN` from an empty selection) used to
  // violate the NOT NULL / integer column; clamp it to a sane value instead.
  const totalPower = Number.isFinite(parsedPower)
    ? Math.min(9999, Math.max(0, Math.round(parsedPower)))
    : 0;

  return { value: { name, fighter1, fighter2, fighter3, totalPower } } as const;
}

/**
 * The banner is the only thing a visitor sees, so it must lead with the *actual*
 * reason and then give the matching remedy. Three past bugs lived here: a DNS
 * failure described as a permissions problem, a rejected password described as
 * "database unreachable", and a wrong database name described as unreachable
 * even though the server answered.
 */
function buildBanner(
  reason: string | undefined,
  diag: ReturnType<typeof getConnectionDiagnostics>,
): string {
  const detail = (reason ?? "").replace(/\s+/g, " ").trim();
  const reached = diag.tried.some((t) => t.ok);

  const kind = /credential|password/i.test(detail)
    ? "auth"
    : /does not exist/i.test(detail)
      ? "dbname"
      : /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|unreachable|could not be reached|No database host/i.test(detail)
        ? "transport"
        : detail || reached
          ? "other"
          : "transport";

  const tried = diag.tried.length
    ? ` Tried: ${diag.tried.map((t) => `${t.host}${t.ok ? " (ok)" : ` (${t.reason})`}`).join(", ")}.`
    : "";

  switch (kind) {
    case "auth":
      return (
        "Saving is unavailable - the database rejected the configured credentials. " +
        detail +
        " Update DB_PASSWORD or the password in DATABASE_URL (see .env.example)."
      );
    case "dbname":
      return (
        `Saving is unavailable - the server at ${diag.effectiveHost ?? "?"}:${diag.port ?? 5432} ` +
        `answered, but the database name in DATABASE_URL is wrong. ${detail} Set DB_NAME ` +
        "(docker compose creates kof_db) or correct the path in DATABASE_URL."
      );
    case "transport":
      return (
        `Saving is unavailable right now - no database host answered.${tried} Run ` +
        '"docker compose up -d --build" or "sh docker/standalone-up.sh", or point ' +
        "DATABASE_URL/DB_HOST at a reachable server (see .env.example)."
      );
    default:
      return (
        "Saving is unavailable - " +
        (detail || "the database could not complete the request.") +
        (reached ? "" : tried)
      );
  }
}

export async function GET() {
  const guard = await ensureSchema();

  if (!guard.ok) {
    // The page must still load without a database: show an empty list and say
    // why, instead of erroring.
    const diag = getConnectionDiagnostics();
    return NextResponse.json({
      builds: [],
      source: "unavailable",
      degraded: true,
      note: guard.error,
      tried: diag.tried,
    });
  }

  try {
    const rows = await db.select().from(teamBuilds).orderBy(desc(teamBuilds.createdAt));
    return NextResponse.json({
      builds: rows,
      source: "postgresql",
      ...(guard.created.length > 0 ? { schemaRepaired: guard.created } : {}),
      ...(guard.addedColumns.length > 0 ? { addedColumns: guard.addedColumns } : {}),
    });
  } catch (e) {
    const { message, summary } = describeDbError(e);
    console.error("[api/team-builds] GET failed:", message);
    return NextResponse.json({
      builds: [],
      source: "unavailable",
      degraded: true,
      note: summary ?? message,
    });
  }
}

export async function POST(req: Request) {
  let parsed: unknown;
  try {
    parsed = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const payload = parseBuildPayload(parsed);
  if ("error" in payload) {
    return NextResponse.json({ ok: false, error: payload.error }, { status: 400 });
  }

  // Repair the host and make sure the table exists before writing (self-healing
  // on stale volumes, fresh RDS instances, or any database that predates this
  // feature).
  let guard = await ensureSchema();
  if (!guard.ok) {
    // One forced pass: ensureSchema has already retried the connection once, so
    // this is the "still nothing worked" branch.
    guard = await ensureSchema({ force: true });
  }
  if (!guard.ok) {
    const diag = getConnectionDiagnostics();
    console.error("[api/team-builds] skipping insert:", guard.error);
    return NextResponse.json(
      {
        ok: false,
        error: guard.error,
        banner: buildBanner(guard.error, diag),
        detail: guard.info?.detail,
        target: `${diag.effectiveHost ?? "unset"}:${diag.port ?? 5432}/${diag.database ?? "?"}`,
        candidates: diag.candidates,
        retryable: Boolean(guard.unreachable),
      },
      { status: guard.unreachable ? 503 : 500 },
    );
  }

  const insert = () => db.insert(teamBuilds).values(payload.value).returning();

  // A transport hiccup should not cost the user their team: withDbRetry adopts a
  // reachable host and replays the insert once before giving up.
  const result = await withDbRetry("api/team-builds", insert);
  if (result.ok) {
    const [row] = result.value;
    return NextResponse.json({
      ok: true,
      build: row,
      ...(guard.created.length ? { schemaRepaired: guard.created } : {}),
      ...(guard.addedColumns.length ? { addedColumns: guard.addedColumns } : {}),
    }, { status: 201 });
  }

  const { error: first } = result;

  // If the table vanished between the guard and the insert (a migration racing
  // this request), recreate it and replay the insert once.
  if (isSchemaDrift(first.code, first.message)) {
    await ensureSchema({ force: true });
    const again = await withDbRetry("api/team-builds/retry", insert);
    if (again.ok) {
      const [row] = again.value;
      console.log("[api/team-builds] recovered after repairing schema");
      return NextResponse.json({ ok: true, build: row, schemaRepaired: true }, { status: 201 });
    }
    return NextResponse.json(
      { ok: false, error: again.error.message, banner: `Team was not saved: ${(again.error.summary ?? again.error.message).slice(0, 240)}` },
      { status: 500 },
    );
  }

  console.error("[api/team-builds] POST failed:", first.message, first.code ?? "");
  return NextResponse.json(
    {
      ok: false,
      error: first.message,
      banner: `Team was not saved: ${(first.summary ?? first.message).slice(0, 240)}`,
      retryable: result.recovered,
    },
    { status: first.kind === "dns" || first.kind === "refused" || first.kind === "timeout" ? 503 : 500 },
  );
}
