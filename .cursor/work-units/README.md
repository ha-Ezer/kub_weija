# Tenancy 360 — Work Units Master Document

## Project Overview

Transform KUB Weija (single-property room management) into **Tenancy 360** (multi-tenant property operations platform with vacancy marketplace).

**Branch:** `tenancy-360`  
**Repo:** `/Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija`

---

## Architecture Summary

### Current State (KUB Weija)
- Express + PostgreSQL + JWT auth
- Single property with rooms
- Simple `is_admin` boolean for roles
- Vanilla JS frontend (`web/`) + React client (`client/`)

### Target State (Tenancy 360)
- NestJS + PostgreSQL + Prisma
- Multi-tenant: Organizations → Properties → Rooms → Tenancies
- 6 roles: super_admin, property_owner, property_manager, tenant, real_estate_agent, public
- React frontend (from Figma export at `~/Downloads/Untitled (2) 2`)
- Vacancy bidding marketplace

---

## Work Unit Execution Order

Execute work units **in order**. Each unit lists its prerequisites.

### Phase 1: Foundation (WU-001 to WU-010)
| ID | Title | Est. Time |
|----|-------|-----------|
| WU-001 | Project restructure & NestJS setup | 2-3 hrs |
| WU-002 | Prisma schema - core tables | 2-3 hrs |
| WU-003 | Database migration & Docker setup | 1-2 hrs |
| WU-004 | Auth module - JWT + refresh tokens | 2-3 hrs |
| WU-005 | Google OAuth integration | 1-2 hrs |
| WU-006 | Users & organizations module | 2-3 hrs |
| WU-007 | Invitation system | 2-3 hrs |
| WU-008 | Properties CRUD module | 2-3 hrs |
| WU-009 | Rooms CRUD module | 2-3 hrs |
| WU-010 | Data migration from existing DB | 1-2 hrs |

### Phase 2: Tenants & Operations (WU-011 to WU-017)
| ID | Title | Est. Time |
|----|-------|-----------|
| WU-011 | Tenancies module | 2-3 hrs |
| WU-012 | Tenant invitation flow | 1-2 hrs |
| WU-013 | Tickets module - CRUD | 2-3 hrs |
| WU-014 | Ticket comments & attachments | 1-2 hrs |
| WU-015 | Notifications module - email | 2-3 hrs |
| WU-016 | Announcements module | 1-2 hrs |
| WU-017 | Audit logging | 1-2 hrs |

### Phase 3: Agent Marketplace (WU-018 to WU-023)
| ID | Title | Est. Time |
|----|-------|-----------|
| WU-018 | Vacancies & ready-to-rent | 1-2 hrs |
| WU-019 | Bidding system | 2-3 hrs |
| WU-020 | Vacancy ads & winner selection | 2-3 hrs |
| WU-021 | Public vacancy API | 1-2 hrs |
| WU-022 | Agent dashboard API | 1-2 hrs |
| WU-023 | Background jobs (BullMQ) | 2-3 hrs |

### Phase 4: Frontend & Polish (WU-024 to WU-030)
| ID | Title | Est. Time |
|----|-------|-----------|
| WU-024 | Frontend setup - copy Figma export | 1-2 hrs |
| WU-025 | Auth pages - login/register | 2-3 hrs |
| WU-026 | Dashboard & navigation | 2-3 hrs |
| WU-027 | Properties & rooms UI | 3-4 hrs |
| WU-028 | Tickets Kanban board | 2-3 hrs |
| WU-029 | Agent vacant rooms & bidding UI | 2-3 hrs |
| WU-030 | Final integration & testing | 2-3 hrs |

---

## Key Constants & Configuration

### Database
- **Railway Postgres URL:** Use existing `DATABASE_URL` from `.env`
- **Local Docker:** `postgresql://tenancy360:tenancy360@localhost:5432/tenancy360`

### JWT
- Access token expiry: 15 minutes
- Refresh token expiry: 7 days
- Secret: Generate new `JWT_SECRET` and `JWT_REFRESH_SECRET`

### Roles
```typescript
enum Role {
  SUPER_ADMIN = 'super_admin',
  PROPERTY_OWNER = 'property_owner',
  PROPERTY_MANAGER = 'property_manager',
  TENANT = 'tenant',
  REAL_ESTATE_AGENT = 'real_estate_agent',
}
```

### Currency Configuration
Currency is per-organization. Default: GHS (Ghanaian Cedi).
```typescript
enum Currency {
  GHS = 'GHS',  // Ghanaian Cedi
  USD = 'USD',
  EUR = 'EUR',
  GBP = 'GBP',
}
```

### Tenancy Status Thresholds (keep existing logic)
- Safe: > 3 months remaining (green)
- Attention: 2-3 months remaining (yellow)
- Warning: 1-2 months remaining (orange)
- Critical: ≤ 1 month remaining (red)

---

## Folder Structure (Target)

```
kub_weija/
├── .cursor/
│   └── work-units/          # These instructions
├── backend/                  # NestJS API
│   ├── src/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── organizations/
│   │   ├── properties/
│   │   ├── rooms/
│   │   ├── tenancies/
│   │   ├── tickets/
│   │   ├── bids/
│   │   ├── notifications/
│   │   ├── common/
│   │   └── main.ts
│   ├── prisma/
│   │   └── schema.prisma
│   └── package.json
├── frontend/                 # React (Vite) from Figma export
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   ├── lib/
│   │   └── main.tsx
│   └── package.json
├── docker-compose.yml        # Local Postgres + Redis
├── .env.example
└── README.md
```

---

## How to Use These Work Units

1. **Read the work unit file completely** before starting
2. **Check prerequisites** - ensure previous units are complete
3. **Follow steps in order** - don't skip or reorder
4. **Verify acceptance criteria** at the end
5. **Commit after each unit** with message format: `[WU-XXX] <title>`

### For Composer/Cheaper Models

Each work unit is self-contained. Copy the entire `.md` file content as context when prompting. The units include:
- Exact file paths
- Complete code snippets
- Step-by-step instructions
- Acceptance criteria for verification

---

## Common Pitfalls

1. **Don't modify existing `server/` or `web/`** - we're building new `backend/` and `frontend/`
2. **Always use Prisma for DB operations** - no raw SQL in NestJS modules
3. **JWT tokens go in Authorization header** - `Bearer <token>` format
4. **Organization ID scoping** - almost every query must filter by org_id
5. **Soft deletes for critical entities** - use `deletedAt` timestamp, not hard delete

---

## Environment Variables (Target)

```env
# Database
DATABASE_URL="postgresql://user:pass@host:5432/tenancy360"
DATABASE_URL_LOCAL="postgresql://tenancy360:tenancy360@localhost:5432/tenancy360"

# JWT
JWT_SECRET="generate-a-secure-random-string-here"
JWT_REFRESH_SECRET="generate-another-secure-random-string"
JWT_EXPIRY="15m"
JWT_REFRESH_EXPIRY="7d"

# Google OAuth
GOOGLE_CLIENT_ID="your-google-client-id"
GOOGLE_CLIENT_SECRET="your-google-client-secret"
GOOGLE_CALLBACK_URL="http://localhost:3000/api/auth/google/callback"

# Email (Resend)
RESEND_API_KEY="re_..."

# File Storage (Cloudflare R2)
R2_ACCOUNT_ID="..."
R2_ACCESS_KEY_ID="..."
R2_SECRET_ACCESS_KEY="..."
R2_BUCKET_NAME="tenancy360"

# Redis (for BullMQ)
REDIS_URL="redis://localhost:6379"

# App
PORT=3000
NODE_ENV="development"
CORS_ORIGIN="http://localhost:5173"
```
