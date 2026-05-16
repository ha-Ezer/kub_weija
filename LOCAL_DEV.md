# Local development (Nest + Vite + Docker)

Use this on a **new machine** so an agent (or you) can bring the stack up from zero.

## Prerequisites

- **Node.js 18+** and npm
- **Docker Desktop** (or Docker Engine + Compose v2) — for Postgres + Redis + Adminer

## One-shot bootstrap

From the **repository root**:

```bash
npm run bootstrap
```

This script:

1. Starts **Postgres** (host port **5433**), **Redis** (**6379**), and **Adminer** (**8080**) via `docker compose`
2. Waits until Postgres accepts connections
3. Creates **`backend/.env`** from **`backend/.env.example`** if it is missing
4. Runs **`npm install`** in `backend/` and `client/`
5. Runs **`npx prisma generate`**, **`npx prisma migrate deploy`**, and **`npx prisma db seed`** in `backend/`

Then start the app:

```bash
npm run dev
```

- **Web UI:** http://localhost:5173 (Vite proxies `/api` → Nest)
- **API:** http://localhost:3000/api  
- **Adminer (DB UI):** http://localhost:8080 (server `postgres`, user/db `tenancy360`, password `tenancy360`)

### If `npm run bootstrap` is not available

```bash
bash scripts/bootstrap-local.sh
```

## Day-to-day commands

| Command | Purpose |
|--------|---------|
| `npm run docker:up` | `docker compose up -d` (DB + Redis + Adminer) |
| `npm run docker:down` | Stop containers |
| `npm run dev` | Nest API (`:3000`) + Vite client (`:5173`) together |

Ensure **`backend/.env`** exists (copy from **`backend/.env.example`**) and set **`JWT_SECRET`** / **`JWT_REFRESH_SECRET`** to non-default values before any shared or production use.

## Troubleshooting

- **502 / `ERR_ABORTED` on `/api/...` from `:5173`** — Nest is not running or not on port 3000. Run `npm run dev` or start `backend` with `npm run start:dev`.
- **Prisma errors about missing columns** — run `cd backend && npx prisma migrate deploy` against the DB in `DATABASE_URL`.
- **Port 5433 already in use** — change the host port mapping in **`docker-compose.yml`** and update **`DATABASE_URL`** in **`backend/.env`** to match.
