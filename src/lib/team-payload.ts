/**
 * Shared, dependency-free validation for Team Builder payloads.
 * Kept out of the route handler so unit tests (and any future route) use the
 * exact same rules.
 */
export const MAX_NAME_LENGTH = 80;
export const MAX_FIGHTER_LENGTH = 60;

export function cleanString(value: unknown, maxLength: number): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value)
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, maxLength);
}

/** A 42P01 "undefined_table" (or a dropped column) means the schema drifted. */
export function isSchemaDrift(code?: string, message?: string): boolean {
  return (
    code === "42P01" ||
    code === "42703" ||
    /relation .* does not exist|column .* does not exist/i.test(message ?? "")
  );
}

export interface BuildPayload {
  name: string;
  fighter1: string;
  fighter2: string;
  fighter3: string;
  totalPower: number;
}

export function parseBuildPayload(raw: unknown):
  | { value: BuildPayload; error?: never }
  | { value?: never; error: string } {
  const body = (raw ?? {}) as Record<string, unknown>;

  const name = cleanString(body.name, MAX_NAME_LENGTH) || "Untitled Team";
  const fighter1 = cleanString(body.fighter1, MAX_FIGHTER_LENGTH);
  const fighter2 = cleanString(body.fighter2, MAX_FIGHTER_LENGTH);
  const fighter3 = cleanString(body.fighter3, MAX_FIGHTER_LENGTH);

  if ([fighter1, fighter2, fighter3].some((x) => x.length === 0)) {
    return {
      error: "A team needs exactly three fighters — fighter1, fighter2 and fighter3 are all required.",
    };
  }

  const parsedPower =
    typeof body.totalPower === "number"
      ? body.totalPower
      : Number.parseInt(String(body.totalPower ?? ""), 10);

  // A non-finite power (JSON `null`/`NaN` from an empty selection) used to
  // violate the NOT NULL / integer column; clamp it instead.
  const totalPower = Number.isFinite(parsedPower)
    ? Math.min(9999, Math.max(0, Math.round(parsedPower)))
    : 0;

  return { value: { name, fighter1, fighter2, fighter3, totalPower } };
}
