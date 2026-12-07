#!/usr/bin/env bash
set -euo pipefail

# Komorebi Reader - export confirmed newsletter subscribers as CSV (stdout).
#   local: ./scripts/export-newsletter.sh > newsletter.csv
#   prod:  COMPOSE_FILE=docker-compose.prod.yml ./scripts/export-newsletter.sh > newsletter.csv
# Run from the repo root (/opt/peace-rss on the server).
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"
ENV_FILE="${ENV_FILE:-.env}"

cd "$(dirname "$0")/.."

if [ -f "${ENV_FILE}" ]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

DB_USER="${POSTGRES_USER:-miniflux}"
DB_NAME="${AUTH_POSTGRES_DB:-komorebi_auth}"

docker compose -f "${COMPOSE_FILE}" exec -T postgres \
  psql -U "${DB_USER}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 --csv -c \
  "SELECT email, created_at, confirmed_at FROM newsletter_signups
   WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL
   ORDER BY created_at"
