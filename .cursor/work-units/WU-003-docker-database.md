# WU-003: Database Migration & Docker Setup

## Objective
Set up Docker Compose for local PostgreSQL + Redis development, and run initial Prisma migrations.

## Prerequisites
- WU-001 completed (NestJS project exists)
- WU-002 completed (Prisma schema defined)
- Docker Desktop installed

## Context
We need local databases for development while preserving the production Railway database. Docker provides isolated, reproducible environments.

---

## Step-by-Step Instructions

### Step 1: Create docker-compose.yml in project root

Create file: `/Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/docker-compose.yml`

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:16-alpine
    container_name: tenancy360-postgres
    environment:
      POSTGRES_USER: tenancy360
      POSTGRES_PASSWORD: tenancy360
      POSTGRES_DB: tenancy360
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U tenancy360"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: tenancy360-redis
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5

  # Optional: Adminer for database GUI
  adminer:
    image: adminer
    container_name: tenancy360-adminer
    ports:
      - "8080:8080"
    depends_on:
      - postgres

volumes:
  postgres_data:
  redis_data:
```

### Step 2: Start Docker containers

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija
docker-compose up -d
```

Verify containers are running:
```bash
docker-compose ps
```

Expected output shows postgres, redis, adminer all "Up".

### Step 3: Update backend .env.local for local database

Update `backend/.env.local`:

```env
# Local Database (Docker)
DATABASE_URL="postgresql://tenancy360:tenancy360@localhost:5432/tenancy360"

# Keep production URL commented for reference
# DATABASE_URL_PROD="postgresql://..."

# JWT
JWT_SECRET="local-dev-jwt-secret-change-in-prod"
JWT_REFRESH_SECRET="local-dev-refresh-secret-change-in-prod"
JWT_EXPIRY="15m"
JWT_REFRESH_EXPIRY="7d"

# Redis (Docker)
REDIS_URL="redis://localhost:6379"

# App
PORT=3000
NODE_ENV="development"
CORS_ORIGIN="http://localhost:5173"
```

### Step 4: Run Prisma migration

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
npx prisma migrate dev --name init
```

This will:
1. Create migration file in `prisma/migrations/`
2. Apply migration to local database
3. Generate Prisma client

### Step 5: Verify database tables created

Option A - Using Adminer:
1. Open http://localhost:8080
2. System: PostgreSQL
3. Server: postgres (container name)
4. Username: tenancy360
5. Password: tenancy360
6. Database: tenancy360

Option B - Using psql:
```bash
docker exec -it tenancy360-postgres psql -U tenancy360 -d tenancy360 -c '\dt'
```

You should see all tables from the schema.

### Step 6: Create seed script for development data

Create file: `backend/prisma/seed.ts`

```typescript
import { PrismaClient, Role, Currency } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Create super admin user
  const adminPassword = await bcrypt.hash('admin123456', 12);
  const superAdmin = await prisma.user.upsert({
    where: { email: 'admin@tenancy360.com' },
    update: {},
    create: {
      email: 'admin@tenancy360.com',
      passwordHash: adminPassword,
      fullName: 'Super Admin',
      isVerified: true,
      isSuperAdmin: true,
    },
  });
  console.log('Created super admin:', superAdmin.email);

  // Create demo organization
  const demoOrg = await prisma.organization.upsert({
    where: { slug: 'demo-org' },
    update: {},
    create: {
      name: 'Demo Property Management',
      slug: 'demo-org',
      currency: Currency.GHS,
      timezone: 'Africa/Accra',
    },
  });
  console.log('Created organization:', demoOrg.name);

  // Create property owner
  const ownerPassword = await bcrypt.hash('owner123456', 12);
  const propertyOwner = await prisma.user.upsert({
    where: { email: 'owner@demo.com' },
    update: {},
    create: {
      email: 'owner@demo.com',
      passwordHash: ownerPassword,
      fullName: 'John Owner',
      isVerified: true,
    },
  });

  // Add owner to organization
  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: propertyOwner.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      userId: propertyOwner.id,
      role: Role.PROPERTY_OWNER,
    },
  });
  console.log('Created property owner:', propertyOwner.email);

  // Create a demo property
  const demoProperty = await prisma.property.upsert({
    where: {
      id: '00000000-0000-0000-0000-000000000001',
    },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      organizationId: demoOrg.id,
      name: 'Sunrise Apartments',
      address: '123 Main Street',
      city: 'Accra',
      country: 'Ghana',
      description: 'Modern apartment complex with excellent amenities',
      amenities: ['WiFi', 'Parking', 'Security', 'Water Tank'],
    },
  });
  console.log('Created property:', demoProperty.name);

  // Create demo rooms
  const rooms = [
    { roomNumber: 'A101', monthlyRent: 1200, bedrooms: 1 },
    { roomNumber: 'A102', monthlyRent: 1200, bedrooms: 1 },
    { roomNumber: 'A103', monthlyRent: 1500, bedrooms: 2 },
    { roomNumber: 'B201', monthlyRent: 1500, bedrooms: 2 },
    { roomNumber: 'B202', monthlyRent: 1800, bedrooms: 3 },
  ];

  for (const roomData of rooms) {
    await prisma.room.upsert({
      where: {
        propertyId_roomNumber: {
          propertyId: demoProperty.id,
          roomNumber: roomData.roomNumber,
        },
      },
      update: {},
      create: {
        propertyId: demoProperty.id,
        roomNumber: roomData.roomNumber,
        monthlyRent: roomData.monthlyRent,
        bedrooms: roomData.bedrooms,
        bathrooms: 1,
        isFurnished: roomData.bedrooms > 1,
      },
    });
  }
  console.log('Created', rooms.length, 'rooms');

  // Create a demo tenant
  const tenantPassword = await bcrypt.hash('tenant123456', 12);
  const tenant = await prisma.user.upsert({
    where: { email: 'tenant@demo.com' },
    update: {},
    create: {
      email: 'tenant@demo.com',
      passwordHash: tenantPassword,
      fullName: 'Mike Tenant',
      phone: '+233201234567',
      isVerified: true,
    },
  });

  // Add tenant to organization
  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: tenant.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      userId: tenant.id,
      role: Role.TENANT,
    },
  });

  // Create a tenancy
  const room = await prisma.room.findFirst({
    where: { roomNumber: 'A101' },
  });

  if (room) {
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - 6); // Started 6 months ago
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + 6); // Ends in 6 months

    await prisma.tenancy.upsert({
      where: { id: '00000000-0000-0000-0000-000000000010' },
      update: {},
      create: {
        id: '00000000-0000-0000-0000-000000000010',
        roomId: room.id,
        tenantId: tenant.id,
        startDate,
        endDate,
        monthlyRent: room.monthlyRent,
        totalDue: 7200, // 6 months
        totalPaid: 7200,
        deposit: 2400,
        telNumber: '+233201234567',
        tenantEmail: 'tenant@demo.com',
      },
    });
    console.log('Created tenancy for tenant:', tenant.email);
  }

  // Create a real estate agent
  const agentPassword = await bcrypt.hash('agent123456', 12);
  const agent = await prisma.user.upsert({
    where: { email: 'agent@demo.com' },
    update: {},
    create: {
      email: 'agent@demo.com',
      passwordHash: agentPassword,
      fullName: 'Emma Agent',
      phone: '+233209876543',
      isVerified: true,
    },
  });

  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: demoOrg.id,
        userId: agent.id,
      },
    },
    update: {},
    create: {
      organizationId: demoOrg.id,
      userId: agent.id,
      role: Role.REAL_ESTATE_AGENT,
    },
  });
  console.log('Created agent:', agent.email);

  console.log('\n✅ Seed completed!');
  console.log('\nDemo accounts:');
  console.log('  Super Admin: admin@tenancy360.com / admin123456');
  console.log('  Owner:       owner@demo.com / owner123456');
  console.log('  Tenant:      tenant@demo.com / tenant123456');
  console.log('  Agent:       agent@demo.com / agent123456');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
```

### Step 7: Add seed script to package.json

Update `backend/package.json` to add:

```json
{
  "prisma": {
    "seed": "ts-node prisma/seed.ts"
  }
}
```

### Step 8: Run the seed

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
npx prisma db seed
```

### Step 9: Create npm scripts for database management

Add these scripts to `backend/package.json`:

```json
{
  "scripts": {
    "db:up": "docker-compose -f ../docker-compose.yml up -d",
    "db:down": "docker-compose -f ../docker-compose.yml down",
    "db:reset": "npx prisma migrate reset --force",
    "db:studio": "npx prisma studio"
  }
}
```

### Step 10: Verify everything works

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend

# Start the database (if not running)
npm run db:up

# Open Prisma Studio to view data
npm run db:studio
```

Prisma Studio opens at http://localhost:5555. You should see:
- 4 users (admin, owner, tenant, agent)
- 1 organization
- 1 property
- 5 rooms
- 1 tenancy

---

## Files Created/Modified

| Path | Purpose |
|------|---------|
| `docker-compose.yml` | Local Postgres + Redis + Adminer |
| `backend/.env.local` | Updated with local DB URL |
| `backend/prisma/seed.ts` | Demo data seeder |
| `backend/prisma/migrations/*` | Generated migration files |
| `backend/package.json` | Added db scripts and seed config |

---

## Acceptance Criteria

- [ ] `docker-compose up -d` starts all containers
- [ ] PostgreSQL accessible at localhost:5432
- [ ] Redis accessible at localhost:6379
- [ ] Adminer accessible at localhost:8080
- [ ] `npx prisma migrate dev` creates tables
- [ ] `npx prisma db seed` populates demo data
- [ ] `npx prisma studio` shows all data correctly
- [ ] NestJS app connects to local database

---

## Common Pitfalls

1. **Port conflicts** - If 5432 is in use, stop other Postgres instances or change the port
2. **Docker not running** - Ensure Docker Desktop is started
3. **Volume permissions** - On Linux, you may need to set permissions on volumes
4. **Seed fails** - Make sure migration ran first (`prisma migrate dev`)
5. **Connection refused** - Wait a few seconds after `docker-compose up` for Postgres to initialize

---

## Useful Commands

```bash
# View container logs
docker-compose logs postgres

# Connect to Postgres directly
docker exec -it tenancy360-postgres psql -U tenancy360 -d tenancy360

# Reset everything (containers + volumes)
docker-compose down -v
docker-compose up -d
npx prisma migrate dev
npx prisma db seed

# Backup database
docker exec tenancy360-postgres pg_dump -U tenancy360 tenancy360 > backup.sql
```

---

## Next Work Unit

After completing this unit, proceed to **WU-004: Auth Module - JWT + Refresh Tokens**
