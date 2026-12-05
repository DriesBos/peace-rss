#!/usr/bin/env bash
set -euo pipefail

# Komorebi Reader - daily DB backup (run by cron on the server, see docs/DEPLOYMENT.md)
# Dumps both databases on the shared Postgres:
#   - POSTGRES_DB (Miniflux tables + the app's `reader` schema)
#   - AUTH_POSTGRES_DB (Better Auth users, sessions, accounts)
PROJECT_DIR="${PROJECT_DIR:-/opt/peace-rss}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
BACKUP_DIR="${BACKUP_DIR:-${PROJECT_DIR}/backups}"
ENV_FILE="${ENV_FILE:-${PROJECT_DIR}/.env}"
KEEP="${KEEP:-14}"

# Dumps hold user data: keep them readable by their owner only.
umask 077

log() { echo "$(date -u +%FT%TZ) $*"; }

mkdir -p "${BACKUP_DIR}"
cd "${PROJECT_DIR}"

# Load env vars (POSTGRES_USER/POSTGRES_DB/AUTH_POSTGRES_DB) if present
if [ -f "${ENV_FILE}" ]; then
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

DB_USER="${POSTGRES_USER:-miniflux}"
DATABASES=("${POSTGRES_DB:-miniflux}" "${AUTH_POSTGRES_DB:-komorebi_auth}")
TS="$(date +%F_%H%M%S)"

for DB_NAME in "${DATABASES[@]}"; do
  OUT_GZ="${BACKUP_DIR}/${DB_NAME}_${TS}.sql.gz"

  # Dump and compress in one go; pipefail makes a failed pg_dump fail the script.
  docker compose -f "${COMPOSE_FILE}" exec -T postgres \
    pg_dump -U "${DB_USER}" "${DB_NAME}" | gzip > "${OUT_GZ}"

  # tail reads the whole stream, so grep -q exiting early cannot SIGPIPE gzip under pipefail
  if ! gzip -dc "${OUT_GZ}" | tail -n 5 | grep -q "PostgreSQL database dump complete"; then
    log "Backup failed: ${OUT_GZ} is empty or incomplete" >&2
    exit 1
  fi

  # Retention: keep the last ${KEEP} backups per database
  ls -1t "${BACKUP_DIR}/${DB_NAME}"_*.sql.gz 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm -f

  log "Backup complete: ${OUT_GZ} ($(du -h "${OUT_GZ}" | cut -f1))"
done
