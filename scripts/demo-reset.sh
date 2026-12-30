#!/bin/bash
# Freundebuch demo data reset script
# This script is designed to be placed at /home/deploy-freundebuch/demo-reset.sh
# on the demo server. It wipes the whole stack including volumes, runs
# migrations, seeds the demo data, and only then starts the stack, so nobody
# can register while the database is empty.
# Triggered daily at 06:00 UTC by freundebuch-demo-reset.timer.

set -euo pipefail

COMPOSE_DIR="${COMPOSE_DIR:-/srv/demo.freundebuch.datenknoten.me}"
COMPOSE_FILE="${COMPOSE_DIR}/docker-compose.yml"

# Services to start after the wipe (the full stack of docker-compose.prod.yml)
SERVICES=("app")

cd "${COMPOSE_DIR}"

echo "[INFO] Wiping demo stack including volumes..."
docker compose -f "${COMPOSE_FILE}" down --volumes --remove-orphans

echo "[INFO] Running database migrations..."
# `compose run` starts the postgres dependency and waits for it to be healthy.
# The entrypoint of the app would migrate as well, but the seed below must not
# race it, so the migration runs to completion first.
docker compose -f "${COMPOSE_FILE}" run --rm \
    --entrypoint node \
    app \
    /app/node_modules/node-pg-migrate/bin/node-pg-migrate.js \
    --decamelize \
    --migrations-dir /app/database/dist \
    up

echo "[INFO] Seeding demo data..."
# The public demo documents this password (README.md); the seed script
# otherwise generates a random one.
docker compose -f "${COMPOSE_FILE}" run --rm \
    --entrypoint node \
    app \
    /app/apps/backend/dist/scripts/seed.js \
    --password 'DemoPassword123!'

echo "[INFO] Starting services..."
docker compose -f "${COMPOSE_FILE}" up -d "${SERVICES[@]}"

echo "[INFO] Demo reset complete."
