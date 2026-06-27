#!/usr/bin/env bash
# First-time (or fresh clone) setup: Docker services, .env, npm installs, Prisma migrate + seed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

bash "$ROOT/scripts/docker-up.sh"

if [[ ! -f backend/.env ]]; then
  cp backend/.env.example backend/.env
  echo "Created backend/.env from backend/.env.example"
  echo "Set JWT_SECRET and JWT_REFRESH_SECRET to random strings before sharing this machine."
fi

echo "npm install (root, backend, client)..."
npm install
(cd backend && npm install)
(cd client && npm install)

echo "Prisma generate, migrate deploy, seed..."
(cd backend && npx prisma generate && npx prisma migrate deploy && npx prisma db seed)

echo ""
echo "Bootstrap complete."
echo "  Start app:  npm run dev"
echo "  Web:        http://localhost:5173"
echo "  API:        http://localhost:3000/api"
echo "  Adminer:    http://localhost:8080"
