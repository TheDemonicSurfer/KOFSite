import "dotenv/config";
import { defineConfig } from "drizzle-kit";

/**
 * The previous `drizzle.config.json` hardcoded
 * `postgresql://postgres:postgres@127.0.0.1:5432/app_db`, so `drizzle-kit push`
 * created tables in a *different* database than the one the app reads (in Docker
 * Compose the app uses `...@postgres:5432/kof_db`). The Team Builder's tables
 * therefore never existed where the app looked, and every insert failed.
 *
 * It now resolves the target from DATABASE_URL, exactly like the runtime does,
 * so push/migrate and the app can never drift apart again.
 */
const url =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:5432/app_db";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url },
  verbose: true,
  strict: true,
});
