import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { appMeta, fighters, games, stages, teams } from "@/db/schema";
import { FIGHTERS, GAMES, STAGES, TEAMS } from "@/lib/data";

/**
 * Reference-data synchronisation.
 *
 * Before this, the roster existed twice: once in `src/lib/data.ts` (used by the
 * UI and the seed route) and once as rows inside `docker/init.sql`. The two
 * drifted, which is how a deployed database could show a fighter with an
 * invented origin while the site's own data said otherwise.
 *
 * Now `src/lib/data.ts` is the only source. This module compares a fingerprint of
 * that file with the value stored in `app_meta` and re-loads the reference tables
 * when they are empty or stale. User-generated rows (`team_builds`, `votes`) are
 * never destroyed.
 *
 * Implementation note: `db.execute()` with the node-postgres driver resolves to
 * the driver's result object (`{ rows, rowCount, ... }`), NOT an array of rows.
 * Reading `result[0]` therefore yielded `undefined`, and every count silently
 * became 0 — which made this module re-seed on every request. Counting through
 * the query builder keeps types honest and removes that whole class of bug.
 */

const FINGERPRINT_KEY = "kof_reference_data_fingerprint";

export function fingerprint(): string {
  const source = JSON.stringify({ FIGHTERS, TEAMS, GAMES, STAGES });
  let h1 = 0x811c9dc5;
  let h2 = 0x1000193;
  for (let i = 0; i < source.length; i++) {
    const c = source.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c + i, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16)}-${h2.toString(16)}-${source.length}`;
}

async function readStoredFingerprint(): Promise<string | null> {
  try {
    const rows = await db
      .select({ value: appMeta.value })
      .from(appMeta)
      .where(eq(appMeta.key, FINGERPRINT_KEY))
      .limit(1);
    return rows[0]?.value ?? null;
  } catch {
    // Databases created before app_meta existed: treat as "never seeded".
    return null;
  }
}

async function writeStoredFingerprint(value: string): Promise<void> {
  const now = new Date();
  await db
    .insert(appMeta)
    .values({ key: FINGERPRINT_KEY, value, updatedAt: now })
    .onConflictDoUpdate({ target: appMeta.key, set: { value, updatedAt: now } });
}

async function countOf(table: typeof fighters | typeof teams | typeof games | typeof stages) {
  const rows = await db.select({ n: sql<number>`count(*)::int` }).from(table as typeof fighters);
  return Number(rows[0]?.n ?? 0);
}

/** Replace the four reference tables with the contents of src/lib/data.ts. */
export async function syncReferenceData(): Promise<{
  counts: Record<string, number>;
  changed: boolean;
  fromFingerprint: string | null;
  toFingerprint: string;
}> {
  const to = fingerprint();
  const from = await readStoredFingerprint();

  await db.delete(fighters);
  await db.delete(teams);
  await db.delete(games);
  await db.delete(stages);

  // Restart the sequences so ids stay 1..N and match the bundled roster. Without
  // this, a second re-seed put rows at id 49..72 while the UI's fallback data was
  // still keyed 1..24, and every id-based vote pointed at a row that did not exist.
  for (const t of ["fighters", "teams", "games", "stages"]) {
    await db.execute(sql.raw(`SELECT setval(pg_get_serial_sequence('${t}', 'id'), 1, false)`));
  }

  await db.insert(fighters).values(
    FIGHTERS.map((x) => ({
      name: x.name,
      team: x.team,
      origin: x.origin,
      fightingStyle: x.fightingStyle,
      power: x.power,
      speed: x.speed,
      technique: x.technique,
      stamina: x.stamina,
      description: x.description,
      color: x.color,
      debut: x.debut,
      isBoss: x.isBoss,
      votes: x.votes,
    })),
  );

  await db.insert(teams).values(
    TEAMS.map((x) => ({
      name: x.name,
      members: x.members,
      // The column keeps a debut prefix so the stored row is self-describing;
      // `wins` stays at its default because no source defines tournament tallies.
      description: `${x.debut} · ${x.description}`,
      color: x.color,
    })),
  );

  await db.insert(games).values(
    GAMES.map((x) => ({
      title: x.title,
      year: x.year,
      description: `${x.saga} · ${x.description} Systems: ${x.system}. Final boss: ${x.boss}.`,
      platform: x.platform,
    })),
  );

  await db.insert(stages).values(
    STAGES.map((x) => ({
      name: x.name,
      location: x.location,
      description: x.description,
      year: x.year,
    })),
  );

  // Prune votes whose fighter disappeared from the reference set. This is a
  // targeted DELETE, not a truncate: votes cast for fighters that still exist
  // (and every saved team) survive a re-sync.
  try {
    await db.execute(sql`DELETE FROM votes WHERE fighter_id NOT IN (SELECT id FROM fighters)`);
  } catch {
    /* votes table may not exist yet; nothing to prune */
  }

  await writeStoredFingerprint(to);

  const counts = {
    fighters: await countOf(fighters),
    teams: await countOf(teams),
    games: await countOf(games),
    stages: await countOf(stages),
  };

  return { counts, changed: from !== to, fromFingerprint: from, toFingerprint: to };
}

/** How many reference fighters are currently loaded? */
export async function referenceRowCount(): Promise<number> {
  return countOf(fighters);
}

/**
 * Re-sync only when the tables are empty or hold a different revision of the
 * bundled data (an old Docker volume, or a deploy shipped before the latest
 * corrections). Returns null when nothing needed changing.
 */
export async function ensureReferenceData() {
  const count = await referenceRowCount();
  const stored = await readStoredFingerprint();
  if (count > 0 && stored === fingerprint()) return null;
  return syncReferenceData();
}

/** Canonical fighter count, for consistency checks elsewhere. */
export const EXPECTED_FIGHTER_COUNT = FIGHTERS.length;
