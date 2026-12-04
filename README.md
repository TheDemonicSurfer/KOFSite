# The King of Fighters — Full-Stack Fan Site

## Archive Store (Stripe test integration)

Visit **`/store`** or use **Store** in the navigation. Eternal Rivals is a single mock digital product: a personal-use, 3000 × 4000 px, 300 DPI JPG for **USD $8.00**. The art gallery, persistent bag, order receipt and protected download work without accepting real money.

- **Local demo (default):** leave `STRIPE_SECRET_KEY` empty. The bag explicitly offers a local demo order without card details; this creates a `provider=demo` record, not a Stripe payment.
- **Stripe sandbox:** put a **test** secret key in the server environment as `STRIPE_SECRET_KEY`. Restart the app. No publishable key or card form is needed: the browser redirects to Stripe's hosted Checkout. Live keys are rejected; Stripe failures never turn into successful demo orders.
- **Product setup:** on the first Stripe checkout the server creates a persisted test Product and a one-time $8 Price with lookup key `kof_archive_eternal_rivals_usd_800_v1`. Subsequent checkouts reuse it. The API accepts one SKU and validates the quantity; prices never come from the browser. For a restricted test key, enable Products/Prices read/write and Checkout Sessions read/write.
- **Webhook:** forward the Stripe CLI to `/api/store/webhook` and set `STRIPE_WEBHOOK_SECRET` to the resulting signing secret. For a deployed preview, register its public HTTPS endpoint in the same test account. Subscribe to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `checkout.session.expired`. The handler verifies the raw-body signature and retrieves the session from Stripe before fulfilling it. Both webhook and return-page verification use the same idempotent order update.
- **Return URLs:** set `STORE_BASE_URL` to the public HTTPS origin when deploying behind a proxy. No success/cancel URLs are accepted from checkout JSON. All three store environment variables are passed through by Compose and the standalone helper; keep them out of client bundles and version control.

For a local Stripe test: start `stripe listen --forward-to localhost:3000/api/store/webhook`, configure its signing secret, open `/store`, add the print to your bag and choose **Checkout with Stripe**. Use `4242 4242 4242 4242`, any future expiration and any three-digit CVC **only on Stripe's test form**. Cancelling leaves the bag intact. A verified payment unlocks the private JPG; visiting a success URL does not mark an order paid.

`store_orders` is separate from archive seeding. It stores no card details or email addresses. The browser that placed the order can revisit its receipt and download the edition using its HTTP-only receipt cookie (30 days). `GET /api/store/catalog` reports only public product information and the checkout mode. The final artwork is packaged into the standalone build, not served out of `public/`.

CI runs `node tests/store-flow.mjs` against its disposable database after the production build. To run it yourself, set `STORE_TEST_DATABASE_URL` to an isolated PostgreSQL database. This suite uses Stripe's real SDK, a loopback-only mock API, and genuine test webhook signatures; it checks product/price reuse, duplicate checkout requests, unpaid and mismatched sessions, webhook replay, private downloads, expiry, and delayed webhook reconciliation. It does not contact or charge a Stripe account.

Stripe references: [Hosted Checkout](https://docs.stripe.com/checkout/quickstart), [fulfillment](https://docs.stripe.com/checkout/fulfillment), [test cards](https://docs.stripe.com/testing).

Next.js (App Router) + TypeScript + Tailwind + Drizzle ORM + PostgreSQL, containerised with Docker.

A fan-made KOF encyclopedia: 44 fighters, 15 teams, all 15 mainline games (1994–XV), the eight KOF '94 venues, an interactive 3v3 team builder that persists to PostgreSQL, and a sources page documenting how the facts were checked.

---

## Quickstart

### 1. Docker Compose (recommended — app + Postgres + Redis + Mongo)

```bash
docker compose up -d --build
docker compose ps          # all four services should report (healthy)
open http://localhost:3000
```

The `postgres` container runs `docker/init.sql` on first boot, which creates the tables — **schema only**. The reference data lives in one place (`src/lib/data.ts`) and is loaded by the app itself: on the first request it compares a fingerprint of that file with the value stored in `app_meta` and syncs when the database is empty or stale. So a fresh volume, an old volume and a bare `npm run dev` database all end up showing identical, current content.

Stop everything:

```bash
docker compose down        # keeps data volumes
docker compose down -v     # deletes data volumes (re-seeds on next start)
```

### 2. Plain `docker build`

```bash
docker build -t kof-website .
docker run -p 3000:3000 \
  -e DATABASE_URL=postgresql://postgres:postgres@host.docker.internal:5432/app_db \
  kof-website
```

### 3. Local development (no Docker)

```bash
npm ci
npx drizzle-kit push       # create tables from src/db/schema.ts
npm run dev                # http://localhost:3000
```

> **`package-lock.json` must be committed.** The Docker image installs with `npm ci`
> from that lockfile, so it has to be present in the build context. If it is missing
> (e.g. you only copied `package.json`), the Dockerfile falls back to `npm install`
> instead of failing — but dependencies then resolve at build time and are not pinned.
> Regenerate the lockfile with `npm install --package-lock-only`.

Reference data syncs automatically on the first request. **Sync data** in the header (or `curl -X POST localhost:3000/api/seed`) forces an immediate re-sync, and `GET /api/seed` reports whether the database matches the bundled data.

---

## Services

| Service     | Image               | Port  | Purpose                                        |
| ----------- | ------------------- | ----- | ---------------------------------------------- |
| `app`       | built `Dockerfile`  | 3000  | Next.js standalone server (`node server.js`)   |
| `postgres`  | `postgres:16-alpine`| 5432  | Relational store (Drizzle ORM)                 |
| `redis`     | `redis:7-alpine`    | 6379  | Cache / leaderboard / sessions (`REDIS_URL`)   |
| `mongo`     | `mongo:7`           | 27017 | Documents: reviews, brackets (`MONGODB_URI`)   |

## Environment variables

| Variable       | Compose value                                        |
| -------------- | ---------------------------------------------------- |
| `DATABASE_URL` | `postgresql://postgres:postgres@postgres:5432/kof_db`|
| `REDIS_URL`    | `redis://redis:6379`                                 |
| `MONGODB_URI`  | `mongodb://mongo:27017/kof_db`                       |
| `AWS_REGION`   | `us-east-1`                                          |

If `REDIS_URL` / `MONGODB_URI` are unset, `/api/tech` reports those stores as `simulated` instead of `connected` — the site degrades gracefully rather than crashing.

`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` are Compose-only knobs;
`.env.example` documents all of them. The app also reconciles the schema at runtime
(`src/db/ensure-schema.ts`), so a fresh or partially-migrated database self-heals
instead of failing writes.

---

## API routes

| Route               | Method | Description                              |
| ------------------- | ------ | ---------------------------------------- |
| `/api/health`       | GET    | Liveness (always 200 when serving; reports DB details) — used by Docker HEALTHCHECK |
| `/api/health/db`    | GET    | Readiness: 503 unless the DB is reachable **and** fully migrated |
| `/api/fighters`     | GET    | All fighters from PostgreSQL (static fallback if the DB is unreachable) |
| `/api/fighters`     | POST   | Record a vote (`votes` table + counter)  |
| `/api/team-builds`  | GET    | Saved 3v3 teams                          |
| `/api/team-builds`  | POST   | Save a 3v3 team                          |
| `/api/tech`         | GET    | Postgres/Redis/Mongo/Docker/AWS status   |
| `/api/seed`         | POST   | Re-seed all KOF data                     |

---

## CI/CD (GitHub Actions → AWS ECS)

`.github/workflows/ci.yml` runs typecheck, lint and a production build on every push, then builds and pushes the Docker image to Amazon ECR and updates the ECS Fargate service. Required repository secrets: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `ECR_REPOSITORY`, `ECS_CLUSTER`, `ECS_SERVICE`.

Target AWS topology: ECS Fargate + ALB, RDS PostgreSQL, ElastiCache Redis, DocumentDB (Mongo-compatible), S3 + CloudFront for static assets.

---

## Database host auto-recovery

`DATABASE_URL` is used as-is when it works. When it does not — a host that will
not resolve (`@base`), a closed port, or `localhost` inside a container — the app
probes the well-known database hostnames and reconnects through the first that
answers, then keeps serving from there:

```
[db] configured host "base" is not usable; trying postgres, db, database, pg, kof-db, host.docker.internal, 127.0.0.1
[db] host "base" was unreachable; reconnected via "127.0.0.1:5432" instead. Fix DATABASE_URL to remove this warning.
```

Deliberate limits, so the repair can never mask a different problem:

* **Authentication failures do not switch hosts.** A rejected password is reported
  as such — silently connecting to another server would hide a real credential bug.
* **A wrong database name is not treated as unreachable.** You get
  "the server answered, but the database name in DATABASE_URL is wrong".
* Recovery is attempted once per process (with a 20s cooldown after a failure), so
  a Docker health probe cannot hammer a dead host.
* `/api/health` stays 200 (liveness) and reports `recovered: true` and
  `configuredHost`; `/api/health/db` is the readiness endpoint and returns 503.

## Standalone helper scripts

```bash
sh docker/standalone-up.sh            # postgres (schema) + app on a shared network
sh docker/standalone-up.sh --db-only  # database only, then: DATABASE_URL=... npm run dev
sh docker/standalone-down.sh          # tear it down
```

`standalone-up.sh` creates a `kof-net` network and aliases the Postgres container as
`postgres`, which is exactly the hostname the app expects — that is why it fixes
`ENOTFOUND` cases that `docker run` alone cannot.

## Troubleshooting Docker

| Symptom | Cause | Fix |
| --- | --- | --- |
| `column "total_power" of relation "team_builds" does not exist` | An older `team_builds` table exists, but the column was added to the code later. The old error handler also mislabeled this as "a required table is missing". | The runtime guard now runs an additive `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` for every required column, preserving existing rows. Retries heal even if the column is dropped after startup. If a permission error appears, grant ALTER on the schema or run `npx drizzle-kit push`. |
| `getaddrinfo ENOTFOUND base` (or any unresolvable host) when saving a team | The host in `DATABASE_URL` does not resolve from inside the app container — a DNS/naming problem, never a table-permission one. | **The app repairs this itself**: it probes `postgres`, `db`, `database`, `pg`, `kof-db`, `host.docker.internal`, `127.0.0.1` (and port 5432) and reconnects through the first that answers, so the save succeeds. To remove the log warning, set `DB_HOST`, run `docker compose up -d --build`, or use `sh docker/standalone-up.sh`. `GET /api/health` reports `recovered: true` and the original host. |
| Site works but writes fail, `/api/tech` says everything is "connected" | The tech panel previously hardcoded Postgres status. | It now probes for real: `connected` / `unreachable` / `not-configured`, plus `missingTables`. Redis/Mongo report `simulated` unless `REDIS_URL`/`MONGODB_URI` actually accept a TCP connection. |
| Container restarts in a loop on `docker compose up` | `/api/health` returned 503 whenever the DB was down, so the Docker `HEALTHCHECK` killed a perfectly servable web process. | `/api/health` is now liveness-only (always 200 when the process serves, with DB details in the body). Use `/api/health/db` for readiness — that one returns 503 on purpose. |
| `DATABASE_URL is not configured, so no schema check was possible` | `DATABASE_URL` unset and no `PG*` variables. The app deliberately runs in static-fallback mode instead of crashing. | Set `DATABASE_URL` (see `.env.example`) or the `DB_HOST`/`DB_NAME`/… vars. |
| `Failed query: insert into "team_builds" ...` / "a required table is missing" when saving a team | The table was missing, or (more commonly) the legacy table existed but lacked `total_power`. An old classifier also called a missing column a missing table. | The API calls `ensureSchema()` (`src/db/ensure-schema.ts`), which creates any missing table from `src/db/schema.ts` on first use, re-syncs sequences, and then loads the reference data if it is missing or stale. `drizzle.config.ts` also reads `DATABASE_URL`. If you still see it, run `docker compose down -v && docker compose up -d --build`. |
| `failed to compute cache key: "/package-lock.json" not found: not found` (or `COPY failed: file not found ... package-lock.json`) | The lockfile is not in the build context — usually because it was never committed (there was no `.gitignore`, so nothing was tracked), or only `package.json` was copied over. A **literal** `COPY` source that does not exist is fatal. | The deps stage now copies the glob `package-lock.json*` and picks `npm ci` vs `npm install` at build time, so this no longer fails. To restore reproducible builds: `npm install --package-lock-only` then **commit `package-lock.json`**. Never add it to `.gitignore`. |
| `npm error ... lock file does not satisfy ...` during `docker build` | `package-lock.json` has drifted from `package.json` (a dependency was changed without re-locking) | The Dockerfile retries with `npm install`, so the build still succeeds. Then run `npm install --package-lock-only` locally and re-commit the lockfile. |
| `COPY failed: ... /app/.next/standalone: no such file or directory` | `output: "standalone"` removed from `next.config.ts` | Restore `output: "standalone"` (it is required by the Dockerfile) |
| `COPY failed: ... /app/public: no such file or directory` | `public/` directory deleted | Keep `public/robots.txt` + `public/favicon.svg` in the repo |
| `ECONNREFUSED 127.0.0.1:5432` in `app` logs | App started before Postgres was ready | Keep `depends_on.condition: service_healthy` in `docker-compose.yml` |
| `/api/health` reports `"connected": false` | `DATABASE_URL` wrong, or Postgres is down. Note this endpoint is liveness and still returns **200** so Docker does not restart-loop the app. | Check `database.triedHosts` and `database.error` in the response, then `GET /api/health/db` for the authoritative readiness verdict (503 when unusable). |
| Roster says "bundled data — database not connected" | Postgres is unreachable, so the UI renders `src/lib/data.ts` directly. | Check `/api/health` (it names the host it tried) and `/api/health/db`. Once the database answers, the data syncs itself on the next request. |
| Port already in use | Something else on 3000/5432 | Change the host-side port in `docker-compose.yml` (e.g. `"3001:3000"`) |
| Healthcheck keeps failing | App still warming up | `start_period` is already 25–30s; increase if on slow hardware |

### Legacy schema self-repair

Both Saved Teams errors come from the same root cause: a `team_builds` table
created by an earlier version had no `total_power` column. The app now reconciles
both tables and their columns at runtime:

```sql
-- The exact repair for that error:
ALTER TABLE "team_builds"
  ADD COLUMN IF NOT EXISTS "total_power" integer DEFAULT 0 NOT NULL;
```

The same additive repair runs for every required column in `fighters`,
`teams`, `games`, `stages`, `team_builds`, `votes`, `app_meta` and
`store_orders` (see `src/db/schema-columns.ts`). It is wired into the first
request, the Saved Teams read, and the save path, and re-runs if a column is
dropped after startup. Existing rows are preserved; missing `total_power`
values become `0`, which the UI displays instead of failing. The guard is
also surfaced in `/api/health` (`missingColumns`) and `/api/tech`.

## Testing

Unit tests live in `tests/unit/` and run with [Vitest](https://vitest.dev/). They are deliberately split by runtime:

```bash
npm test          # full suite, one-shot
npm run test:watch
```

| Area | File | What it covers |
| --- | --- | --- |
| Back-end | `tests/unit/backend/team-payload.test.ts` | Team-builder input validation: unknown keys stripped, control characters removed, non-finite power clamped, missing fighters rejected. |
| Back-end | `tests/unit/backend/db-config.test.ts` | Connection resolution: missing/normalized/aliased URLs, credential redaction in logs, DNS vs refused vs auth vs missing-table vs missing-column classification, and Drizzle's `Failed query: … params: …` wrapper never leaking SQL or bound parameters. |
| Back-end | `tests/unit/backend/data-integrity.test.ts` | Reference data invariants: unique ids, 0–100 stats, debuts that resolve to real mainline games, team labels that resolve to defined team cards, chronological games, HTTPS sources. |
| Front-end | `tests/unit/ui/home-roster.test.tsx` | jsdom rendering of the homepage: every fighter on the select screen, live search/team filtering, the accessible empty state + reset, and Escape-to-close dossier. |
| Front-end | `tests/unit/ui/store-shell.test.tsx` | Storefront: mock catalog disclosure, adding to localStorage-backed bag, bag restore across mounts, and an explicit unavailable state when the catalog endpoint is broken. |

Tests use `jsdom` + `@testing-library/react` for components and run in Node for everything else. CI (`.github/workflows/ci.yml`) runs them on every push and pull request after lint, before the production build. The browser-driven e2e flow (`tests/store-flow.mjs`) is a separate integration harness and is not part of `npm test`.
