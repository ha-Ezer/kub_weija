# WU-002: Prisma Schema - Core Tables

## Objective
Create the complete Prisma schema for Tenancy 360 with multi-tenant (organization-scoped) data model.

## Prerequisites
- WU-001 completed (NestJS project exists in `backend/`)
- Prisma installed (`@prisma/client` and `prisma` in devDependencies)

## Context
The schema transforms from single-property (KUB Weija) to multi-tenant (Tenancy 360):
- Organizations own properties
- Users can belong to multiple organizations with different roles
- Properties contain rooms
- Rooms have tenancies (time-bounded occupancy records)
- Everything is scoped by `organizationId`

---

## Step-by-Step Instructions

### Step 1: Initialize Prisma

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
npx prisma init
```

This creates `prisma/schema.prisma` and updates `.env`.

### Step 2: Create the complete schema

Replace contents of `backend/prisma/schema.prisma` with:

```prisma
// Tenancy 360 - Multi-tenant Property Management Platform
// Database: PostgreSQL

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ============================================================
// ENUMS
// ============================================================

enum Role {
  SUPER_ADMIN
  PROPERTY_OWNER
  PROPERTY_MANAGER
  TENANT
  REAL_ESTATE_AGENT
}

enum Currency {
  GHS
  USD
  EUR
  GBP
  NGN
}

enum TenancyStatus {
  ACTIVE
  EXPIRING_SOON
  EXPIRED
  TERMINATED
}

enum TicketStatus {
  NEW
  IN_PROGRESS
  BLOCKED
  IN_REVIEW
  DONE
}

enum TicketPriority {
  LOW
  MEDIUM
  HIGH
  URGENT
}

enum BidStatus {
  ACTIVE
  WON
  EXPIRED
  CANCELLED
}

enum NotificationType {
  TENANCY_EXPIRY
  BALANCE_OVERDUE
  TICKET_UPDATE
  ANNOUNCEMENT
  BID_WON
  BID_EXPIRED
  INVITE
}

enum NotificationChannel {
  EMAIL
  SMS
  IN_APP
}

enum AuditAction {
  CREATE
  UPDATE
  DELETE
}

// ============================================================
// ORGANIZATIONS & USERS
// ============================================================

model Organization {
  id          String    @id @default(uuid())
  name        String
  slug        String    @unique
  currency    Currency  @default(GHS)
  timezone    String    @default("Africa/Accra")
  logoUrl     String?
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
  deletedAt   DateTime?

  // Relations
  members     OrganizationMember[]
  properties  Property[]
  invites     Invite[]
  announcements Announcement[]

  @@map("organizations")
}

model User {
  id            String    @id @default(uuid())
  email         String    @unique
  passwordHash  String?   // Nullable for Google OAuth users
  googleId      String?   @unique
  fullName      String?
  phone         String?
  avatarUrl     String?
  isVerified    Boolean   @default(false)
  isSuperAdmin  Boolean   @default(false)
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  deletedAt     DateTime?

  // Relations
  memberships       OrganizationMember[]
  refreshTokens     RefreshToken[]
  invitesSent       Invite[]              @relation("InviterRelation")
  invitesReceived   Invite[]              @relation("InviteeRelation")
  tenancies         Tenancy[]
  ticketsCreated    Ticket[]              @relation("TicketCreator")
  ticketComments    TicketComment[]
  bids              Bid[]
  notifications     Notification[]
  auditLogs         AuditLog[]
  announcementsSent Announcement[]

  @@map("users")
}

model OrganizationMember {
  id             String       @id @default(uuid())
  organizationId String
  userId         String
  role           Role
  createdAt      DateTime     @default(now())
  updatedAt      DateTime     @updatedAt

  // Relations
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  user           User         @relation(fields: [userId], references: [id], onDelete: Cascade)

  // One user can have one role per organization
  @@unique([organizationId, userId])
  @@map("organization_members")
}

model RefreshToken {
  id        String   @id @default(uuid())
  userId    String
  token     String   @unique
  expiresAt DateTime
  createdAt DateTime @default(now())

  // Relations
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([expiresAt])
  @@map("refresh_tokens")
}

// ============================================================
// INVITATIONS
// ============================================================

model Invite {
  id             String    @id @default(uuid())
  email          String
  token          String    @unique
  role           Role
  organizationId String
  propertyId     String?   // For property manager invites
  roomId         String?   // For tenant invites
  inviterId      String
  inviteeId      String?   // Set when invite is accepted
  expiresAt      DateTime
  consumedAt     DateTime?
  createdAt      DateTime  @default(now())

  // Relations
  organization   Organization @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  property       Property?    @relation(fields: [propertyId], references: [id], onDelete: Cascade)
  room           Room?        @relation(fields: [roomId], references: [id], onDelete: Cascade)
  inviter        User         @relation("InviterRelation", fields: [inviterId], references: [id])
  invitee        User?        @relation("InviteeRelation", fields: [inviteeId], references: [id])

  @@index([email])
  @@index([token])
  @@map("invites")
}

// ============================================================
// PROPERTIES & ROOMS
// ============================================================

model Property {
  id             String    @id @default(uuid())
  organizationId String
  name           String
  address        String?
  city           String?
  country        String    @default("Ghana")
  description    String?
  amenities      String[]  @default([])
  images         String[]  @default([])
  latitude       Float?
  longitude      Float?
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt
  deletedAt      DateTime?

  // Relations
  organization   Organization        @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  rooms          Room[]
  invites        Invite[]
  propertyManagers PropertyManager[]
  announcements  PropertyAnnouncement[]

  @@index([organizationId])
  @@map("properties")
}

model PropertyManager {
  id               String   @id @default(uuid())
  propertyId       String
  userId           String
  columnVisibility Json     @default("{}")  // Which columns this manager can see
  invitedById      String?
  createdAt        DateTime @default(now())

  // Relations
  property         Property @relation(fields: [propertyId], references: [id], onDelete: Cascade)

  @@unique([propertyId, userId])
  @@map("property_managers")
}

model Room {
  id             String    @id @default(uuid())
  propertyId     String
  roomNumber     String
  floor          String?
  bedrooms       Int       @default(1)
  bathrooms      Int       @default(1)
  sizeSqm        Float?
  isFurnished    Boolean   @default(false)
  monthlyRent    Decimal   @db.Decimal(12, 2)
  description    String?
  amenities      String[]  @default([])
  images         String[]  @default([])
  readyToRent    Boolean   @default(false)
  advertisedUntil DateTime?
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt
  deletedAt      DateTime?

  // Relations
  property       Property   @relation(fields: [propertyId], references: [id], onDelete: Cascade)
  tenancies      Tenancy[]
  invites        Invite[]
  tickets        Ticket[]
  bids           Bid[]
  vacancyAd      VacancyAd?

  @@unique([propertyId, roomNumber])
  @@index([propertyId])
  @@map("rooms")
}

// ============================================================
// TENANCIES
// ============================================================

model Tenancy {
  id           String        @id @default(uuid())
  roomId       String
  tenantId     String
  startDate    DateTime
  endDate      DateTime
  monthlyRent  Decimal       @db.Decimal(12, 2)
  totalDue     Decimal       @db.Decimal(12, 2) @default(0)
  totalPaid    Decimal       @db.Decimal(12, 2) @default(0)
  deposit      Decimal       @db.Decimal(12, 2) @default(0)
  status       TenancyStatus @default(ACTIVE)
  notes        String?
  
  // Legacy fields from KUB Weija (for migration)
  telNumber    String?
  ecgMeterNo   String?
  tenantEmail  String?
  linkToInfo   String?
  
  createdAt    DateTime      @default(now())
  updatedAt    DateTime      @updatedAt
  terminatedAt DateTime?

  // Relations
  room         Room          @relation(fields: [roomId], references: [id], onDelete: Cascade)
  tenant       User          @relation(fields: [tenantId], references: [id])
  documents    TenancyDocument[]
  tickets      Ticket[]

  @@index([roomId])
  @@index([tenantId])
  @@index([endDate])
  @@map("tenancies")
}

model TenancyDocument {
  id         String   @id @default(uuid())
  tenancyId  String
  title      String
  fileUrl    String
  fileType   String   // 'lease', 'id', 'receipt', 'other'
  createdAt  DateTime @default(now())

  // Relations
  tenancy    Tenancy  @relation(fields: [tenancyId], references: [id], onDelete: Cascade)

  @@map("tenancy_documents")
}

// ============================================================
// TICKETS (Maintenance)
// ============================================================

model Ticket {
  id          String         @id @default(uuid())
  roomId      String
  tenancyId   String?
  createdById String
  title       String
  description String?
  status      TicketStatus   @default(NEW)
  priority    TicketPriority @default(MEDIUM)
  attachments String[]       @default([])
  createdAt   DateTime       @default(now())
  updatedAt   DateTime       @updatedAt
  resolvedAt  DateTime?

  // Relations
  room        Room           @relation(fields: [roomId], references: [id], onDelete: Cascade)
  tenancy     Tenancy?       @relation(fields: [tenancyId], references: [id])
  createdBy   User           @relation("TicketCreator", fields: [createdById], references: [id])
  comments    TicketComment[]

  @@index([roomId])
  @@index([status])
  @@map("tickets")
}

model TicketComment {
  id          String   @id @default(uuid())
  ticketId    String
  authorId    String
  body        String
  attachments String[] @default([])
  createdAt   DateTime @default(now())

  // Relations
  ticket      Ticket   @relation(fields: [ticketId], references: [id], onDelete: Cascade)
  author      User     @relation(fields: [authorId], references: [id])

  @@map("ticket_comments")
}

// ============================================================
// BIDDING & VACANCIES
// ============================================================

model Bid {
  id           String    @id @default(uuid())
  roomId       String
  agentId      String
  amount       Decimal   @db.Decimal(10, 2)
  status       BidStatus @default(ACTIVE)
  expiresAt    DateTime
  createdAt    DateTime  @default(now())

  // Relations
  room         Room      @relation(fields: [roomId], references: [id], onDelete: Cascade)
  agent        User      @relation(fields: [agentId], references: [id])
  vacancyAd    VacancyAd?

  @@index([roomId])
  @@index([agentId])
  @@index([status])
  @@map("bids")
}

model VacancyAd {
  id           String   @id @default(uuid())
  roomId       String   @unique
  winningBidId String   @unique
  agentId      String
  displayStart DateTime
  displayEnd   DateTime
  viewCount    Int      @default(0)
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())

  // Relations
  room         Room     @relation(fields: [roomId], references: [id], onDelete: Cascade)
  winningBid   Bid      @relation(fields: [winningBidId], references: [id])

  @@index([isActive])
  @@map("vacancy_ads")
}

// ============================================================
// NOTIFICATIONS & ANNOUNCEMENTS
// ============================================================

model Notification {
  id        String              @id @default(uuid())
  userId    String
  type      NotificationType
  channel   NotificationChannel
  title     String
  body      String
  data      Json?               // Additional payload
  readAt    DateTime?
  sentAt    DateTime?
  createdAt DateTime            @default(now())

  // Relations
  user      User                @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([type])
  @@map("notifications")
}

model Announcement {
  id             String    @id @default(uuid())
  organizationId String
  senderId       String
  subject        String
  body           String
  targetRoles    Role[]    @default([])
  sentAt         DateTime  @default(now())
  createdAt      DateTime  @default(now())

  // Relations
  organization   Organization            @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  sender         User                    @relation(fields: [senderId], references: [id])
  properties     PropertyAnnouncement[]

  @@map("announcements")
}

model PropertyAnnouncement {
  id             String       @id @default(uuid())
  announcementId String
  propertyId     String

  // Relations
  announcement   Announcement @relation(fields: [announcementId], references: [id], onDelete: Cascade)
  property       Property     @relation(fields: [propertyId], references: [id], onDelete: Cascade)

  @@unique([announcementId, propertyId])
  @@map("property_announcements")
}

// ============================================================
// AUDIT LOGS
// ============================================================

model AuditLog {
  id            String      @id @default(uuid())
  userId        String?
  userEmail     String
  action        AuditAction
  entityType    String      // 'room', 'tenancy', 'property', etc.
  entityId      String?
  previousState Json?
  newState      Json?
  ipAddress     String?
  userAgent     String?
  createdAt     DateTime    @default(now())

  // Relations
  user          User?       @relation(fields: [userId], references: [id], onDelete: SetNull)

  @@index([entityType, entityId])
  @@index([userId])
  @@index([createdAt])
  @@map("audit_logs")
}
```

### Step 3: Create Prisma module for NestJS

Create file: `backend/src/prisma/prisma.module.ts`

```typescript
import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
```

### Step 4: Create Prisma service

Create file: `backend/src/prisma/prisma.service.ts`

```typescript
import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  // Helper for soft delete queries
  excludeDeleted<T extends { deletedAt?: Date | null }>(
    whereClause: T,
  ): T & { deletedAt: null } {
    return { ...whereClause, deletedAt: null };
  }
}
```

### Step 5: Create index export

Create file: `backend/src/prisma/index.ts`

```typescript
export * from './prisma.module';
export * from './prisma.service';
```

### Step 6: Update app.module.ts to include Prisma

Update `backend/src/app.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma';
import { AppController } from './app.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    PrismaModule,
  ],
  controllers: [AppController],
  providers: [],
})
export class AppModule {}
```

### Step 7: Generate Prisma client

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
npx prisma generate
```

### Step 8: Verify schema is valid

```bash
npx prisma validate
```

---

## Files Created/Modified

| Path | Purpose |
|------|---------|
| `backend/prisma/schema.prisma` | Complete database schema |
| `backend/src/prisma/prisma.module.ts` | NestJS Prisma module |
| `backend/src/prisma/prisma.service.ts` | Prisma service with helpers |
| `backend/src/prisma/index.ts` | Module exports |
| `backend/src/app.module.ts` | Updated to include Prisma |

---

## Schema Summary

| Table | Purpose |
|-------|---------|
| `organizations` | Multi-tenant root entity |
| `users` | All user accounts |
| `organization_members` | User ↔ Org with role |
| `refresh_tokens` | JWT refresh token storage |
| `invites` | Invitation tokens |
| `properties` | Buildings/complexes |
| `property_managers` | Manager ↔ Property with visibility |
| `rooms` | Individual units |
| `tenancies` | Occupancy records |
| `tenancy_documents` | Lease docs, IDs |
| `tickets` | Maintenance requests |
| `ticket_comments` | Ticket discussions |
| `bids` | Agent bids on vacancies |
| `vacancy_ads` | Active public listings |
| `notifications` | User notifications |
| `announcements` | Broadcast messages |
| `audit_logs` | Change history |

---

## Acceptance Criteria

- [ ] `prisma/schema.prisma` contains all tables
- [ ] `npx prisma validate` passes with no errors
- [ ] `npx prisma generate` completes successfully
- [ ] PrismaModule and PrismaService created
- [ ] AppModule imports PrismaModule
- [ ] `npm run start:dev` starts without Prisma errors

---

## Common Pitfalls

1. **Missing DATABASE_URL** - Ensure `.env.local` has valid PostgreSQL connection string
2. **UUID vs Int IDs** - We use UUID strings, not auto-increment integers
3. **Decimal precision** - Money fields use `@db.Decimal(12, 2)`
4. **Soft deletes** - Use `deletedAt` for rooms, properties, tenancies, users
5. **Case sensitivity** - Prisma model names are PascalCase, table names are snake_case via `@@map`

---

## Next Work Unit

After completing this unit, proceed to **WU-003: Database Migration & Docker Setup**
