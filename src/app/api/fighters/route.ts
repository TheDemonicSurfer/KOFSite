import { NextResponse } from "next/server";
import { db, ensureConnection, getConnectionDiagnostics } from "@/db";
import { fighters, votes } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { FIGHTERS } from "@/lib/data";
import { describeDbError, ensureSchema } from "@/db/ensure-schema";
import { withDbRetry } from "@/db/with-retry";

export const dynamic = "force-dynamic";

export async function GET() {
  // One entry point for both repairs: an unreachable host, and reference data
  // that is missing or from an older revision of src/lib/data.ts.
  await ensureConnection();
  await ensureSchema();
  try {
    const rows = await db.select().from(fighters);
    if (rows.length === 0) {
      // Empty (not failing) database — say so, otherwise the UI shows the
      // static roster and everyone assumes it came from Postgres.
      return NextResponse.json({
        fighters: FIGHTERS,
        source: "static-fallback",
        note: "The fighters table is empty. Use the Seed DB button to populate it.",
      });
    }
    return NextResponse.json({ fighters: rows, source: "postgresql" });
  } catch (e) {
    const { message } = describeDbError(e);
    console.warn("[api/fighters] GET falling back to static data:", message);
    return NextResponse.json({
      fighters: FIGHTERS,
      source: "static-fallback",
      note: "Database unavailable; showing bundled data.",
    });
  }
}

export async function POST(req: Request) {
  // Creates the votes table on databases that predate it, so real votes stop
  // silently degrading to "fallback mode".
  await ensureSchema();

  let body: { fighterId?: unknown; fighterName?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "Request body must be valid JSON." }, { status: 400 });
  }

  const fighterId = Number(body?.fighterId);
  const fighterName = typeof body?.fighterName === "string" ? body.fighterName.slice(0, 60) : "";

  if (!Number.isInteger(fighterId) || fighterId <= 0) {
    return NextResponse.json(
      { ok: false, error: "fighterId must be a positive integer." },
      { status: 400 },
    );
  }

  try {
    // Confirm the fighter exists: previously a vote for an unknown id inserted
    // an orphan row and the UPDATE matched 0 rows, yet the API claimed success.
    let [target] = await db
      .select({ id: fighters.id, name: fighters.name, votes: fighters.votes })
      .from(fighters)
      .where(eq(fighters.id, fighterId));

    // Ids can legitimately differ between the DB and the bundled roster, so
    // fall back to the name before giving up. Prevents orphan votes + 404s
    // after a re-seed.
    if (!target && fighterName) {
      [target] = await db
        .select({ id: fighters.id, name: fighters.name, votes: fighters.votes })
        .from(fighters)
        .where(eq(fighters.name, fighterName));
    }

    if (!target) {
      return NextResponse.json(
        {
          ok: false,
          error: `No fighter matching id ${fighterId}${fighterName ? ` ("${fighterName}")` : ""} in the database. Try the Seed DB button.`,
        },
        { status: 404 },
      );
    }

    const write = withDbRetry("api/fighters/vote", async () => {
      await db.insert(votes).values({ fighterId: target!.id, fighterName: target!.name });
      const [row] = await db
        .update(fighters)
        .set({ votes: sql`${fighters.votes} + 1` })
        .where(eq(fighters.id, target!.id))
        .returning({ votes: fighters.votes });
      return row;
    });
    const result = await write;
    if (!result.ok) throw new Error(result.error.summary ?? result.error.message);
    const updated = result.value;

    return NextResponse.json({
      ok: true,
      // The resolved row, not whatever the client asked for, so a client whose
      // id came from the bundled roster can correct itself (requestedId is
      // returned alongside for that purpose).
      fighterId: target.id,
      requestedId: fighterId,
      resolvedByName: target.id !== fighterId,
      votes: updated?.votes ?? (target.votes ?? 0) + 1,
      message: `Vote for ${target.name} recorded in PostgreSQL`,
    });
  } catch (e) {
    // A failed vote must not be reported as a success.
    const { message, summary } = describeDbError(e);
    console.error("[api/fighters] vote not recorded:", message);
    return NextResponse.json(
      {
        ok: false,
        error: summary ?? message,
        banner: "Your vote was counted locally but not saved to the database.",
        target: `${getConnectionDiagnostics().effectiveHost ?? "?"}`,
      },
      { status: 503 },
    );
  }
}
