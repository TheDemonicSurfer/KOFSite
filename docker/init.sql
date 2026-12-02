/* ---------------------------------------------------------------------------
 * The King of Fighters — PostgreSQL bootstrap
 *
 * Mounted by docker-compose.yml at /docker-entrypoint-initdb.d/10-init.sql and
 * also applied by docker/standalone-up.sh on every run.
 *
 * SCHEMA ONLY — BY DESIGN.
 * The reference data (fighters, teams, games, stages) lives in exactly one
 * place: src/lib/data.ts. On boot the app compares a fingerprint of that file
 * with the value stored in app_meta and loads it into these tables when they are
 * empty or stale (see src/lib/seed.ts).
 *
 * Previously the rows were duplicated here, and the two copies drifted: this
 * file said Luong was Korean and debuted in '94, while the site's data had
 * corrected it to Team Kim in KOF XIV. Duplicated truth is how that happened.
 * --------------------------------------------------------------------------- */

CREATE TABLE IF NOT EXISTS fighters (
  id             serial PRIMARY KEY,
  name           text NOT NULL,
  team           text NOT NULL,
  origin         text NOT NULL,
  fighting_style text NOT NULL,
  power          integer NOT NULL DEFAULT 80,
  speed          integer NOT NULL DEFAULT 80,
  technique      integer NOT NULL DEFAULT 80,
  stamina        integer NOT NULL DEFAULT 80,
  description    text NOT NULL,
  color          text NOT NULL DEFAULT '#dc2626',
  debut          text NOT NULL,
  is_boss        boolean DEFAULT false,
  votes          integer DEFAULT 0
);

CREATE TABLE IF NOT EXISTS teams (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  members     text NOT NULL,
  description text NOT NULL,
  color       text NOT NULL DEFAULT '#dc2626',
  wins        integer DEFAULT 0
);

CREATE TABLE IF NOT EXISTS games (
  id          serial PRIMARY KEY,
  title       text NOT NULL,
  year        integer NOT NULL,
  description text NOT NULL,
  platform    text NOT NULL
);

CREATE TABLE IF NOT EXISTS stages (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  location    text NOT NULL,
  description text NOT NULL,
  year        text NOT NULL
);

-- User-generated: teams saved from the Team Builder.
CREATE TABLE IF NOT EXISTS team_builds (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  fighter1    text NOT NULL,
  fighter2    text NOT NULL,
  fighter3    text NOT NULL,
  total_power integer NOT NULL,
  created_at  timestamp DEFAULT now()
);

-- User-generated: one row per vote cast in the roster.
CREATE TABLE IF NOT EXISTS votes (
  id           serial PRIMARY KEY,
  fighter_id   integer NOT NULL,
  fighter_name text NOT NULL,
  created_at   timestamp DEFAULT now()
);

-- Bookkeeping: which revision of src/lib/data.ts is loaded.
CREATE TABLE IF NOT EXISTS app_meta (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  updated_at timestamp DEFAULT now()
);

-- Store orders are independent of roster seeding; no customer card data is stored.
CREATE TABLE IF NOT EXISTS store_orders (
  id uuid PRIMARY KEY, owner_hash text NOT NULL, sku text NOT NULL,
  amount integer NOT NULL, currency text NOT NULL, provider text NOT NULL,
  status text NOT NULL DEFAULT 'pending', price_id text, session_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz
);

CREATE INDEX IF NOT EXISTS fighters_name_idx      ON fighters (name);
CREATE INDEX IF NOT EXISTS votes_fighter_id_idx   ON votes (fighter_id);
CREATE INDEX IF NOT EXISTS team_builds_power_idx  ON team_builds (total_power DESC);
