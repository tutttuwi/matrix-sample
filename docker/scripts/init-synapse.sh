#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DOCKER_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

cd "${DOCKER_DIR}"

COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-matrix-sample}"
compose() {
  docker compose -p "${COMPOSE_PROJECT_NAME}" --env-file .env "$@"
}

if [ ! -f .env ]; then
  echo "Copying docker/.env.example to docker/.env"
  cp .env.example .env
fi

echo "Starting infrastructure services..."
compose up -d postgres redis keycloak

echo "Waiting for PostgreSQL..."
until compose exec -T postgres pg_isready -U synapse -d synapse >/dev/null 2>&1; do
  sleep 2
done

echo "Waiting for Keycloak..."
until curl -fsS http://localhost:8080/realms/matrix-sample/.well-known/openid-configuration >/dev/null 2>&1; do
  sleep 3
done

if [ ! -f synapse/signing.key ]; then
  echo "Generating Synapse signing key..."
  compose run --rm --no-deps \
    -e SYNAPSE_SERVER_NAME=localhost \
    -e SYNAPSE_REPORT_STATS=no \
    synapse generate
fi

if [ ! -f synapse/homeserver.yaml ]; then
  echo "Error: synapse/homeserver.yaml is missing."
  exit 1
fi

echo "Starting Synapse..."
compose up -d synapse

echo "Waiting for Synapse..."
until curl -fsS http://localhost:8008/_matrix/client/versions >/dev/null 2>&1; do
  sleep 3
done

echo "Synapse is ready at http://localhost:8008"
