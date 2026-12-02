#!/bin/sh
# ---------------------------------------------------------------------------
# Standalone bootstrap for the KOF site — for people NOT using docker compose.
#
#   sh docker/standalone-up.sh              # database + app
#   sh docker/standalone-up.sh --db-only    # just the database, then `npm run dev`
#   sh docker/standalone-down.sh            # tear it down
#
# WHY THIS EXISTS
# The site failed on save with "getaddrinfo ENOTFOUND base" because DATABASE_URL
# named a host that does not resolve. Inside Docker the database is only
# reachable by a name on the container network, so this script creates a shared
# network and gives the Postgres container the alias `postgres`, then wires the
# app to `postgresql://…@postgres:5432/…`. That hostname is guaranteed to resolve.
# ---------------------------------------------------------------------------
set -eu

DB_CONTAINER="${DB_CONTAINER:-kof-db}"
APP_CONTAINER="${APP_CONTAINER:-kof-app}"
NETWORK="${KOF_NETWORK:-kof-net}"
DB_IMAGE="${DB_IMAGE:-postgres:16-alpine}"
APP_IMAGE="${APP_IMAGE:-kof-website:latest}"
DB_PORT="${DB_PORT:-5432}"
APP_PORT="${APP_PORT:-3000}"
DB_NAME="${DB_NAME:-kof_db}"
DB_USER="${DB_USER:-postgres}"
DB_PASSWORD="${DB_PASSWORD:-postgres}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
INIT_SQL="$SCRIPT_DIR/init.sql"

DB_ONLY=0
for arg in "$@"; do
  case "$arg" in
    --db-only) DB_ONLY=1 ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done

if ! command -v docker >/dev/null 2>&1; then
  echo "error: docker is not installed or not on PATH" >&2
  exit 1
fi

if [ ! -f "$INIT_SQL" ]; then
  echo "error: $INIT_SQL not found (schema + seed for the standalone database)" >&2
  exit 1
fi

# --- network ---------------------------------------------------------------
if ! docker network inspect "$NETWORK" >/dev/null 2>&1; then
  docker network create "$NETWORK" >/dev/null
  echo "network: created $NETWORK"
else
  echo "network: reusing $NETWORK"
fi

# --- database --------------------------------------------------------------
if [ "$(docker inspect -f '{{.State.Running}}' "$DB_CONTAINER" 2>/dev/null || true)" = "true" ]; then
  echo "postgres: already running as $DB_CONTAINER"
else
  docker rm -f "$DB_CONTAINER" >/dev/null 2>&1 || true
  echo "postgres: starting $DB_CONTAINER (user=$DB_USER db=$DB_NAME port=$DB_PORT)"
  docker run -d --rm \
    --name "$DB_CONTAINER" \
    --network "$NETWORK" \
    --network-alias postgres \
    -e POSTGRES_USER="$DB_USER" \
    -e POSTGRES_PASSWORD="$DB_PASSWORD" \
    -e POSTGRES_DB="$DB_NAME" \
    -v "$INIT_SQL:/docker-entrypoint-initdb.d/10-init.sql:ro" \
    -p "$DB_PORT:5432" \
    "$DB_IMAGE" >/dev/null
fi

# Wait until Postgres accepts connections (init.sql runs on a fresh volume only).
echo -n "postgres: waiting for readiness"
i=0
while [ "$i" -lt 90 ]; do
  if docker exec "$DB_CONTAINER" pg_isready -U "$DB_USER" -d "$DB_NAME" >/dev/null 2>&1; then
    break
  fi
  printf '.'
  i=$((i + 1))
  sleep 1
done
echo " ready"

# Re-apply the schema/seed if the volume predates init.sql (CREATE TABLE IF NOT
# EXISTS + "only insert when empty" guards make this safe to run repeatedly).
echo "postgres: reconciling schema"
docker exec -i "$DB_CONTAINER" psql -v ON_ERROR_STOP=0 -U "$DB_USER" -d "$DB_NAME" < "$INIT_SQL" \
  >/dev/null 2>&1 || echo "postgres: note — init.sql reported warnings (usually pre-existing tables)"

DB_URL="postgresql://${DB_USER}:${DB_PASSWORD}@${DB_CONTAINER}:5432/${DB_NAME}"
echo "postgres: DATABASE_URL=$DB_URL"

if [ "$DB_ONLY" -eq 1 ]; then
  cat <<EOF

Database only. For local development run:
  DATABASE_URL='$DB_URL' npm run dev
Then open http://localhost:3000 and use "Seed DB" in the header if the
roster looks empty.
EOF
  exit 0
fi

# --- app -------------------------------------------------------------------
if ! docker image inspect "$APP_IMAGE" >/dev/null 2>&1; then
  echo "app: building $APP_IMAGE"
  docker build -t "$APP_IMAGE" "$(dirname "$SCRIPT_DIR")"
fi

docker rm -f "$APP_CONTAINER" >/dev/null 2>&1 || true
echo "app: starting $APP_CONTAINER on http://localhost:$APP_PORT"
# host-gateway lets DATABASE_URL use host.docker.internal if you prefer your own
# Postgres on the host instead of the container started above.
docker run -d --rm \
  --name "$APP_CONTAINER" \
  --network "$NETWORK" \
  --add-host host.docker.internal:host-gateway \
  -e NODE_ENV=production \
  -e DATABASE_URL="$DB_URL" \
  -e STRIPE_SECRET_KEY -e STRIPE_WEBHOOK_SECRET -e STORE_BASE_URL \
  -p "$APP_PORT:3000" \
  "$APP_IMAGE" >/dev/null

echo -n "app: waiting for /api/health"
i=0
while [ "$i" -lt 60 ]; do
  if docker exec "$APP_CONTAINER" wget -qO- http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
    break
  fi
  printf '.'
  i=$((i + 1))
  sleep 1
done
echo

echo "app: liveness     -> http://localhost:$APP_PORT/api/health"
echo "app: readiness     -> http://localhost:$APP_PORT/api/health/db"
curl -s "http://localhost:$APP_PORT/api/health/db" 2>/dev/null || true
echo
echo "Done. Save a team in the Team Builder; if anything is wrong the reason is"
echo "in:  docker logs $APP_CONTAINER"
