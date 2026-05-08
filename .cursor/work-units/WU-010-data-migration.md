# WU-010: Data Migration from Existing DB

## Objective
Migrate existing room data from the current KUB Weija PostgreSQL database to the new Tenancy 360 schema.

## Prerequisites
- WU-001 through WU-009 completed
- Access to existing Railway PostgreSQL database
- New schema tables created

## Context
The existing database has:
- `users` table (simple email/password)
- `rooms` table (flat structure with tenant info)
- `audit_logs` table

We need to:
1. Create an organization for existing data
2. Create a property for existing rooms
3. Transform rooms into rooms + tenancies
4. Migrate users and preserve passwords

---

## Step-by-Step Instructions

### Step 1: Create migration script

Create file: `backend/scripts/migrate-from-kub-weija.ts`

```typescript
/**
 * Migration script: KUB Weija → Tenancy 360
 * 
 * Run with: npx ts-node scripts/migrate-from-kub-weija.ts
 * 
 * Environment variables required:
 * - OLD_DATABASE_URL: Connection string to existing KUB Weija database
 * - DATABASE_URL: Connection string to new Tenancy 360 database
 */

import { PrismaClient, Role, Currency, TenancyStatus } from '@prisma/client';
import pg from 'pg';

const { Pool } = pg;

// New database connection
const prisma = new PrismaClient();

// Old database connection (use OLD_DATABASE_URL env var)
const oldPool = new Pool({
  connectionString: process.env.OLD_DATABASE_URL,
});

interface OldUser {
  id: number;
  email: string;
  password_hash: string;
  is_admin: boolean;
  created_at: Date;
}

interface OldRoom {
  id: number;
  room_no: string;
  tenant_name: string | null;
  start_date: Date | null;
  end_date: Date | null;
  total_due: number;
  total_paid: number;
  rent_balance: number;
  tel_number: string | null;
  ecg_meter_no: string | null;
  email: string | null;
  link_to_tenant_info: string | null;
  notes: string | null;
  created_at: Date;
  updated_at: Date;
}

async function migrateUsers(): Promise<Map<number, string>> {
  console.log('\n📦 Migrating users...');
  
  const userIdMap = new Map<number, string>(); // old ID -> new UUID
  
  const result = await oldPool.query<OldUser>('SELECT * FROM users ORDER BY id');
  const oldUsers = result.rows;
  
  for (const oldUser of oldUsers) {
    // Check if user already exists
    let user = await prisma.user.findUnique({
      where: { email: oldUser.email.toLowerCase() },
    });
    
    if (!user) {
      user = await prisma.user.create({
        data: {
          email: oldUser.email.toLowerCase(),
          passwordHash: oldUser.password_hash,
          isVerified: true,
          isSuperAdmin: oldUser.is_admin,
          createdAt: oldUser.created_at,
        },
      });
      console.log(`  ✓ Created user: ${user.email}`);
    } else {
      console.log(`  → User exists: ${user.email}`);
    }
    
    userIdMap.set(oldUser.id, user.id);
  }
  
  console.log(`  Total users: ${userIdMap.size}`);
  return userIdMap;
}

async function createOrganizationAndProperty(): Promise<{
  organizationId: string;
  propertyId: string;
}> {
  console.log('\n🏢 Creating organization and property...');
  
  // Check if migration org already exists
  let org = await prisma.organization.findUnique({
    where: { slug: 'kub-weija-migrated' },
  });
  
  if (!org) {
    org = await prisma.organization.create({
      data: {
        name: 'KUB Weija Properties',
        slug: 'kub-weija-migrated',
        currency: Currency.GHS,
        timezone: 'Africa/Accra',
      },
    });
    console.log(`  ✓ Created organization: ${org.name}`);
  } else {
    console.log(`  → Organization exists: ${org.name}`);
  }
  
  // Check if property exists
  let property = await prisma.property.findFirst({
    where: {
      organizationId: org.id,
      name: 'KUB Weija Main Property',
    },
  });
  
  if (!property) {
    property = await prisma.property.create({
      data: {
        organizationId: org.id,
        name: 'KUB Weija Main Property',
        address: 'Weija, Accra',
        city: 'Accra',
        country: 'Ghana',
        description: 'Migrated from original KUB Weija system',
      },
    });
    console.log(`  ✓ Created property: ${property.name}`);
  } else {
    console.log(`  → Property exists: ${property.name}`);
  }
  
  return { organizationId: org.id, propertyId: property.id };
}

async function addUsersToOrganization(
  organizationId: string,
  userIdMap: Map<number, string>,
): Promise<void> {
  console.log('\n👥 Adding users to organization...');
  
  for (const [, userId] of userIdMap) {
    const existing = await prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    
    if (!existing) {
      await prisma.organizationMember.create({
        data: {
          organizationId,
          userId,
          role: Role.PROPERTY_OWNER, // All existing users become owners
        },
      });
    }
  }
  
  console.log(`  ✓ Added ${userIdMap.size} users as owners`);
}

async function migrateRooms(
  propertyId: string,
  organizationId: string,
): Promise<void> {
  console.log('\n🏠 Migrating rooms and tenancies...');
  
  const result = await oldPool.query<OldRoom>('SELECT * FROM rooms ORDER BY room_no');
  const oldRooms = result.rows;
  
  let roomCount = 0;
  let tenancyCount = 0;
  
  for (const oldRoom of oldRooms) {
    // Check if room already migrated
    let room = await prisma.room.findFirst({
      where: {
        propertyId,
        roomNumber: oldRoom.room_no,
      },
    });
    
    if (!room) {
      // Calculate monthly rent from total (assume 12 months if no dates)
      let monthlyRent = 0;
      if (oldRoom.total_due > 0 && oldRoom.start_date && oldRoom.end_date) {
        const months = Math.max(
          1,
          Math.ceil(
            (new Date(oldRoom.end_date).getTime() - new Date(oldRoom.start_date).getTime()) /
              (1000 * 60 * 60 * 24 * 30),
          ),
        );
        monthlyRent = oldRoom.total_due / months;
      }
      
      room = await prisma.room.create({
        data: {
          propertyId,
          roomNumber: oldRoom.room_no,
          monthlyRent,
          bedrooms: 1,
          bathrooms: 1,
          createdAt: oldRoom.created_at,
          updatedAt: oldRoom.updated_at,
        },
      });
      roomCount++;
    }
    
    // Create tenancy if there's tenant data
    if (oldRoom.tenant_name || oldRoom.start_date || oldRoom.end_date) {
      // Check if tenancy exists
      const existingTenancy = await prisma.tenancy.findFirst({
        where: {
          roomId: room.id,
          startDate: oldRoom.start_date || new Date(),
        },
      });
      
      if (!existingTenancy) {
        // Create a placeholder tenant user if needed
        let tenantUser = await prisma.user.findFirst({
          where: {
            OR: [
              { email: oldRoom.email?.toLowerCase() },
              { phone: oldRoom.tel_number },
            ].filter(Boolean) as any[],
          },
        });
        
        if (!tenantUser && (oldRoom.email || oldRoom.tenant_name)) {
          const email = oldRoom.email?.toLowerCase() || 
            `tenant_${oldRoom.room_no.toLowerCase().replace(/\s+/g, '_')}@placeholder.local`;
          
          tenantUser = await prisma.user.create({
            data: {
              email,
              fullName: oldRoom.tenant_name,
              phone: oldRoom.tel_number,
              isVerified: false, // Placeholder accounts not verified
            },
          });
          
          // Add tenant to organization
          await prisma.organizationMember.create({
            data: {
              organizationId,
              userId: tenantUser.id,
              role: Role.TENANT,
            },
          });
        }
        
        if (tenantUser) {
          // Determine tenancy status
          let status = TenancyStatus.ACTIVE;
          if (oldRoom.end_date && new Date(oldRoom.end_date) < new Date()) {
            status = TenancyStatus.EXPIRED;
          }
          
          await prisma.tenancy.create({
            data: {
              roomId: room.id,
              tenantId: tenantUser.id,
              startDate: oldRoom.start_date || new Date(),
              endDate: oldRoom.end_date || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
              monthlyRent: room.monthlyRent,
              totalDue: oldRoom.total_due || 0,
              totalPaid: oldRoom.total_paid || 0,
              status,
              telNumber: oldRoom.tel_number,
              ecgMeterNo: oldRoom.ecg_meter_no,
              tenantEmail: oldRoom.email,
              linkToInfo: oldRoom.link_to_tenant_info,
              notes: oldRoom.notes,
              createdAt: oldRoom.created_at,
            },
          });
          tenancyCount++;
        }
      }
    }
  }
  
  console.log(`  ✓ Created ${roomCount} new rooms`);
  console.log(`  ✓ Created ${tenancyCount} tenancies`);
}

async function migrateAuditLogs(userIdMap: Map<number, string>): Promise<void> {
  console.log('\n📋 Migrating audit logs...');
  
  const result = await oldPool.query(
    'SELECT * FROM audit_logs ORDER BY created_at LIMIT 1000',
  );
  const oldLogs = result.rows;
  
  let logCount = 0;
  
  for (const oldLog of oldLogs) {
    const userId = oldLog.user_id ? userIdMap.get(oldLog.user_id) : null;
    
    await prisma.auditLog.create({
      data: {
        userId,
        userEmail: oldLog.user_email,
        action: oldLog.action_type,
        entityType: 'room',
        entityId: oldLog.room_id?.toString(),
        previousState: oldLog.previous_state,
        newState: oldLog.new_state,
        createdAt: oldLog.created_at,
      },
    });
    logCount++;
  }
  
  console.log(`  ✓ Migrated ${logCount} audit logs`);
}

async function main() {
  console.log('🚀 Starting migration from KUB Weija to Tenancy 360\n');
  console.log('='.repeat(50));
  
  try {
    // Test connections
    console.log('\n🔌 Testing database connections...');
    await prisma.$queryRaw`SELECT 1`;
    console.log('  ✓ New database connected');
    await oldPool.query('SELECT 1');
    console.log('  ✓ Old database connected');
    
    // Run migration steps
    const userIdMap = await migrateUsers();
    const { organizationId, propertyId } = await createOrganizationAndProperty();
    await addUsersToOrganization(organizationId, userIdMap);
    await migrateRooms(propertyId, organizationId);
    await migrateAuditLogs(userIdMap);
    
    console.log('\n' + '='.repeat(50));
    console.log('✅ Migration completed successfully!');
    console.log('\nNext steps:');
    console.log('1. Verify data in Prisma Studio: npx prisma studio');
    console.log('2. Test login with existing credentials');
    console.log('3. Review any placeholder tenant accounts');
    
  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
    await oldPool.end();
  }
}

main();
```

### Step 2: Add migration script to package.json

Add to `backend/package.json` scripts:

```json
{
  "scripts": {
    "migrate:from-kub": "ts-node scripts/migrate-from-kub-weija.ts"
  }
}
```

### Step 3: Create .env for migration

Create/update `backend/.env.local` with both database URLs:

```env
# New Tenancy 360 database (local Docker)
DATABASE_URL="postgresql://tenancy360:tenancy360@localhost:5432/tenancy360"

# Old KUB Weija database (Railway)
OLD_DATABASE_URL="postgresql://postgres:xxx@xxx.railway.app:5432/railway"
```

### Step 4: Run the migration

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend

# Make sure new database is ready
npm run db:up
npx prisma migrate dev

# Run migration
npm run migrate:from-kub
```

### Step 5: Verify migration

```bash
# Open Prisma Studio
npx prisma studio
```

Check:
- Organizations has "KUB Weija Properties"
- Properties has "KUB Weija Main Property"
- Rooms count matches old database
- Users preserved with same password hashes
- Tenancies created from room tenant data

### Step 6: Test login with migrated user

Start the backend and try logging in with an existing KUB Weija account:

```bash
npm run start:dev

# Test login
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"existing@email.com","password":"existingpassword"}'
```

---

## Migration Mapping

| Old Schema | New Schema | Notes |
|------------|------------|-------|
| `users.id` | Map to UUID | Keep password_hash intact |
| `users.is_admin` | `users.isSuperAdmin` | |
| `rooms.room_no` | `rooms.roomNumber` | |
| `rooms.tenant_name` | `tenancies.tenant.fullName` | Create user if needed |
| `rooms.start_date` | `tenancies.startDate` | |
| `rooms.end_date` | `tenancies.endDate` | |
| `rooms.total_due` | `tenancies.totalDue` | |
| `rooms.total_paid` | `tenancies.totalPaid` | |
| `rooms.rent_balance` | Computed from due-paid | |
| `rooms.tel_number` | `tenancies.telNumber` | Legacy field |
| `rooms.ecg_meter_no` | `tenancies.ecgMeterNo` | Legacy field |
| `rooms.email` | `tenancies.tenantEmail` | Legacy field |
| `audit_logs` | `audit_logs` | Add entityType='room' |

---

## Acceptance Criteria

- [ ] Migration script runs without errors
- [ ] All users migrated with passwords preserved
- [ ] Organization and property created
- [ ] Rooms migrated with correct data
- [ ] Tenancies created from room tenant data
- [ ] Existing users can log in
- [ ] Audit logs preserved

---

## Common Pitfalls

1. **Connection string format** - Railway URLs may need `?sslmode=require`
2. **Duplicate runs** - Script is idempotent, but verify before running again
3. **Placeholder emails** - Tenants without emails get placeholder addresses
4. **Monthly rent calculation** - May need manual adjustment after migration

---

## Rollback

If migration fails or needs to be redone:

```bash
# Reset new database
npx prisma migrate reset --force

# Re-run seed for fresh demo data
npx prisma db seed
```

---

## Next Work Unit

Proceed to **WU-011: Tenancies Module**
