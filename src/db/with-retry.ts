import { retryAfterRecovery } from "@/db";
import { describeDbError } from "@/db/ensure-schema";

/**
 * Run a database operation, and if it fails for a *transport* reason
 * (DNS/refused/timeout) give the connection layer one chance to adopt a working
 * host and then retry the exact same operation.
 *
 * This is what turns "Saving is unavailable right now" into a successful save
 * when DATABASE_URL simply points at the wrong hostname (e.g. `@base`).
 */
export async function withDbRetry<T>(
  label: string,
  fn: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false; error: ReturnType<typeof describeDbError>; recovered: boolean }> {
  try {
    return { ok: true, value: await fn() };
  } catch (first) {
    const info = describeDbError(first);
    const transportLevel =
      info.kind === "dns" ||
      info.kind === "refused" ||
      info.kind === "timeout" ||
      info.kind === "network";

    if (transportLevel) {
      const recovered = await retryAfterRecovery();
      if (recovered) {
        try {
          const value = await fn();
          console.log(`[${label}] succeeded after reconnecting to a reachable database host`);
          return { ok: true, value };
        } catch (retryError) {
          return { ok: false, error: describeDbError(retryError), recovered: true };
        }
      }
    }
    return { ok: false, error: info, recovered: false };
  }
}
