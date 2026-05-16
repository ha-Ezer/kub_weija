#!/usr/bin/env bash
# Start Postgres + Redis (+ Adminer) and wait until Postgres accepts connections.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is not installed or not on PATH. Install Docker Desktop and retry." >&2
  exit 1
fi

docker compose up -d

echo "Waiting for Postgres (tenancy360 @ localhost:5433)..."
for i in $(seq 1 60); do
  if docker compose exec -T postgres pg_isready -U tenancy360 >/dev/null 2>&1; then
    echo "Postgres is ready."
    exit 0
  fi
  sleep 1
done

echo "Postgres did not become ready within 60s. Check: docker compose logs postgres" >&2
exit 1
