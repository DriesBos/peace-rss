#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="${PROJECT_DIR:-/opt/peace-rss}"
GIT_REMOTE="${GIT_REMOTE:-origin}"
DEPLOY_REF="${DEPLOY_REF:-origin/main}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.prod.yml}"
HEALTHCHECK_URL="${HEALTHCHECK_URL:-}"
# Frontend image the deploy workflow built for this commit (ghcr.io/...:<sha>).
FRONTEND_IMAGE="${FRONTEND_IMAGE:-}"
HEALTHCHECK_RETRIES="${HEALTHCHECK_RETRIES:-12}"
HEALTHCHECK_INTERVAL="${HEALTHCHECK_INTERVAL:-5}"

if [ ! -d "${PROJECT_DIR}" ]; then
  echo "Project directory not found: ${PROJECT_DIR}" >&2
  exit 1
fi

cd "${PROJECT_DIR}"

if [ ! -d .git ]; then
  echo "Not a git checkout: ${PROJECT_DIR}" >&2
  exit 1
fi

if [ ! -f "${COMPOSE_FILE}" ]; then
  echo "Compose file not found: ${PROJECT_DIR}/${COMPOSE_FILE}" >&2
  exit 1
fi

echo "Fetching latest refs from ${GIT_REMOTE}..."
git fetch --prune "${GIT_REMOTE}"

echo "Checking out ${DEPLOY_REF}..."
git checkout --detach "${DEPLOY_REF}"

echo "Validating Docker Compose configuration..."
docker compose -f "${COMPOSE_FILE}" config >/dev/null

if [ -n "${FRONTEND_IMAGE}" ]; then
  export FRONTEND_IMAGE
  # Pull it on its own so a missing image or registry login fails the deploy
  # instead of quietly running the old one. One-time setup: docs/DEPLOYMENT.md.
  echo "Pulling frontend image ${FRONTEND_IMAGE}..."
  docker pull "${FRONTEND_IMAGE}"

  echo "Pulling base images..."
  docker compose -f "${COMPOSE_FILE}" pull --ignore-buildable

  echo "Starting updated services..."
  docker compose -f "${COMPOSE_FILE}" up -d --no-build --remove-orphans
else
  # No prebuilt image (a manual run of this script): build on the VPS.
  echo "No FRONTEND_IMAGE given; building the frontend on this server."
  export FRONTEND_IMAGE="peace-rss-frontend:local"

  echo "Pulling base images..."
  docker compose -f "${COMPOSE_FILE}" pull --ignore-buildable

  echo "Starting updated services..."
  docker compose -f "${COMPOSE_FILE}" up -d --build --remove-orphans
fi

echo "Current service status:"
docker compose -f "${COMPOSE_FILE}" ps

# Each deploy adds a new frontend image (and build cache on a VPS build); without this
# the VPS disk filled to ~78% (Dec 2026). Only removes images no container
# uses and build cache older than 3 days, so volumes and backups are safe.
echo "Pruning unused Docker images and old build cache..."
docker image prune -af >/dev/null || true
docker builder prune -af --filter until=72h >/dev/null || true

if [ -n "${HEALTHCHECK_URL}" ]; then
  echo "Running health check: ${HEALTHCHECK_URL}"

  for attempt in $(seq 1 "${HEALTHCHECK_RETRIES}"); do
    if curl -4 -fsS "${HEALTHCHECK_URL}" >/dev/null; then
      echo "Health check passed on attempt ${attempt}."
      exit 0
    fi

    if [ "${attempt}" -lt "${HEALTHCHECK_RETRIES}" ]; then
      sleep "${HEALTHCHECK_INTERVAL}"
    fi
  done

  echo "Health check failed after ${HEALTHCHECK_RETRIES} attempts." >&2
  exit 1
fi

echo "Deploy completed."
