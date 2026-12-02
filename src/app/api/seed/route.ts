import { NextResponse } from "next/server";
import { dbTarget } from "@/db";
import { ensureSchema } from "@/db/ensure-schema";
import { EXPECTED_FIGHTER_COUNT, fingerprint, referenceRowCount, syncReferenceData } from "@/lib/seed";
import { withDbRetry } from "@/db/with-retry";

export const dynamic = "force-dynamic";

/**
 * Re-sync the reference tables from src/lib/data.ts.
 *
 * This used to duplicate the seed data mapping that the app also performs at
 * boot, and to reply with a hardcoded "24 fighters, 8 teams, 12 games, 8
 * stages" string that stayed true only by luck. Both the mapping and the counts
 * now come from one place (src/lib/seed.ts), and the response reports what
 * actually landed.
 */
export async function POST() {
  const guard = await ensureSchema({ force: true });
  if (!guard.ok && guard.unreachable) {
    return NextResponse.json(
      {
        ok: false,
        error: guard.error,
        banner: "Seeding needs a reachable database — none of the candidate hosts answered.",
        target: `${dbTarget.host ?? "unset"}:${dbTarget.port ?? 5432}/${dbTarget.database ?? "?"}`,
      },
      { status: 503 },
    );
  }

  const result = await withDbRetry("api/seed", syncReferenceData);

  if (!result.ok) {
    const info = result.error;
    console.error("[api/seed] failed:", info.message);
    return NextResponse.json(
      {
        ok: false,
        error: info.summary ?? info.message,
        detail: info.message.slice(0, 200),
        banner: "Seeding failed — " + (info.summary ?? info.message).slice(0, 160),
      },
      { status: info.kind === "dns" || info.kind === "refused" ? 503 : 500 },
    );
  }

  const { counts, changed, fromFingerprint, toFingerprint } = result.value;
  return NextResponse.json({
    ok: true,
    counts,
    changed,
    fingerprint: fingerprint(),
    fromFingerprint,
    toFingerprint,
    ...(guard.created.length > 0 ? { autoCreatedTables: guard.created } : {}),
    message:
      `Reference data ${changed ? "re-synced" : "already current"} from src/lib/data.ts: ` +
      `${counts.fighters} fighters, ${counts.teams} teams, ${counts.games} games, ${counts.stages} stages.`,
  });
}

/** Read-only status so the UI can say whether it is showing live or stale data. */
export async function GET() {
  const expected = EXPECTED_FIGHTER_COUNT;
  let rows: number | null = null;
  let error: string | null = null;
  try {
    rows = await referenceRowCount();
  } catch (e) {
    error = (e as Error).message.split("\n")[0];
  }
  return NextResponse.json({
    expectedFighters: expected,
    databaseFighters: rows,
    inSync: rows !== null && rows === expected,
    localFingerprint: fingerprint(),
    ...(error ? { error } : {}),
  });
}
