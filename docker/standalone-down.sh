#!/bin/sh
# Tear down what docker/standalone-up.sh created.
#   sh docker/standalone-down.sh          # containers + network (volume is --rm, so gone)
#   KEEP_VOLUME=1 sh docker/standalone-down.sh
set -eu

DB_CONTAINER="${DB_CONTAINER:-kof-db}"
APP_CONTAINER="${APP_CONTAINER:-kof-app}"
NETWORK="${KOF_NETWORK:-kof-net}"
KEEP_VOLUME="${KEEP_VOLUME:-0}"
DB_CONTAINER_VOL="${DB_CONTAINER_VOL:-kof-db-data}"

for c in "$APP_CONTAINER" "$DB_CONTAINER"; do
  if [ "$(docker inspect -f '{{.State.Running}}' "$c" 2>/dev/null || true)" = "true" ]; then
    echo "stopping $c"
    docker stop "$c" >/dev/null 2>&1 || true
  else
    echo "$c: not running"
  fi
done

# Containers started by standalone-up.sh use --rm, so they disappear on stop.
# If you started a named volume yourself, remove it only when asked.
if [ "$KEEP_VOLUME" != "1" ]; then
  docker volume rm "$DB_CONTAINER_VOL" >/dev/null 2>&1 || true
fi

if docker network inspect "$NETWORK" >/dev/null 2>&1; then
  echo "removing network $NETWORK"
  docker network rm "$NETWORK" >/dev/null 2>&1 || true
else
  echo "network $NETWORK: not present"
fi

echo "done"
