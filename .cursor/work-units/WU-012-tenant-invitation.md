# WU-012: Tenant Invitation Flow

## Objective
Create a streamlined flow for inviting tenants to rooms and creating their tenancy upon acceptance.

## Prerequisites
- WU-007 completed (Invitation system)
- WU-011 completed (Tenancies module)

## Context
When a property owner/manager invites a tenant:
1. Invitation is created with room assignment
2. Tenant receives email with invite link
3. Tenant registers (or logs in if existing)
4. Tenancy is created automatically upon invite acceptance

---

## Step-by-Step Instructions

### Step 1: Create invite-tenant DTO

Create file: `backend/src/invites/dto/invite-tenant.dto.ts`

```typescript
import {
  IsEmail,
  IsUUID,
  IsDateString,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class InviteTenantDto {
  @IsEmail()
  email: string;

  @IsUUID()
  roomId: string;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsNumber()
  @Min(0)
  monthlyRent: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  deposit?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalDue?: number;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsString()
  fullName?: string; // For new tenant
}
```

Update `backend/src/invites/dto/index.ts`:

```typescript
export * from './create-invite.dto';
export * from './invite-tenant.dto';
```

### Step 2: Update invites service with tenant flow

Add to `backend/src/invites/invites.service.ts`:

```typescript
import { TenancyStatus, Role } from '@prisma/client';
import { InviteTenantDto } from './dto';

// Add this method to InvitesService class:

/**
 * Invite a tenant to a specific room with tenancy details
 */
async inviteTenant(dto: InviteTenantDto, inviterId: string) {
  // Get room and verify access
  const room = await this.prisma.room.findUnique({
    where: { id: dto.roomId },
    include: { property: true },
  });

  if (!room || room.deletedAt) {
    throw new NotFoundException('Room not found');
  }

  await this.verifyInviterPermission(
    room.property.organizationId,
    inviterId,
    Role.TENANT,
  );

  // Check for existing active tenancy
  const existingTenancy = await this.prisma.tenancy.findFirst({
    where: {
      roomId: dto.roomId,
      status: TenancyStatus.ACTIVE,
    },
  });

  if (existingTenancy) {
    throw new ConflictException('Room already has an active tenancy');
  }

  // Check for existing pending invite for this room
  const existingInvite = await this.prisma.invite.findFirst({
    where: {
      roomId: dto.roomId,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
  });

  if (existingInvite) {
    throw new ConflictException('Room already has a pending tenant invitation');
  }

  // Generate token
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + INVITE_EXPIRY_DAYS);

  // Create invite with tenancy details in metadata
  const invite = await this.prisma.invite.create({
    data: {
      email: dto.email.toLowerCase(),
      token,
      role: Role.TENANT,
      organizationId: room.property.organizationId,
      propertyId: room.propertyId,
      roomId: dto.roomId,
      inviterId,
      expiresAt,
    },
    include: {
      organization: { select: { name: true } },
      property: { select: { name: true } },
      room: { select: { roomNumber: true } },
    },
  });

  // Store tenancy details separately (could use a dedicated table or JSON field)
  // For now, we'll pass them through the accept flow
  // In production, consider storing in invite metadata

  // TODO: Send invitation email with tenancy details

  return {
    invite,
    tenancyDetails: {
      startDate: dto.startDate,
      endDate: dto.endDate,
      monthlyRent: dto.monthlyRent,
      deposit: dto.deposit,
      totalDue: dto.totalDue,
    },
  };
}

/**
 * Accept tenant invitation and create tenancy
 */
async acceptTenantInvite(
  token: string,
  userId: string,
  tenancyDetails: {
    startDate: string;
    endDate: string;
    monthlyRent: number;
    deposit?: number;
    totalDue?: number;
  },
) {
  const invite = await this.findByToken(token);

  if (invite.role !== Role.TENANT || !invite.roomId) {
    throw new BadRequestException('Invalid tenant invitation');
  }

  // Verify email matches
  const user = await this.prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new NotFoundException('User not found');
  }

  if (user.email.toLowerCase() !== invite.email.toLowerCase()) {
    throw new ForbiddenException('Invitation is for a different email address');
  }

  // Verify room is still available
  const existingTenancy = await this.prisma.tenancy.findFirst({
    where: {
      roomId: invite.roomId,
      status: TenancyStatus.ACTIVE,
    },
  });

  if (existingTenancy) {
    throw new ConflictException('Room is no longer available');
  }

  // Transaction: accept invite + create membership + create tenancy
  const result = await this.prisma.$transaction(async (tx) => {
    // Mark invite as consumed
    await tx.invite.update({
      where: { id: invite.id },
      data: {
        consumedAt: new Date(),
        inviteeId: userId,
      },
    });

    // Add user to organization as tenant
    await tx.organizationMember.upsert({
      where: {
        organizationId_userId: {
          organizationId: invite.organizationId,
          userId,
        },
      },
      update: {}, // Don't change if already exists
      create: {
        organizationId: invite.organizationId,
        userId,
        role: Role.TENANT,
      },
    });

    // Create tenancy
    const tenancy = await tx.tenancy.create({
      data: {
        roomId: invite.roomId!,
        tenantId: userId,
        startDate: new Date(tenancyDetails.startDate),
        endDate: new Date(tenancyDetails.endDate),
        monthlyRent: tenancyDetails.monthlyRent,
        deposit: tenancyDetails.deposit || 0,
        totalDue: tenancyDetails.totalDue || 0,
        totalPaid: 0,
        status: TenancyStatus.ACTIVE,
        tenantEmail: user.email,
      },
      include: {
        room: {
          select: {
            roomNumber: true,
            property: { select: { name: true } },
          },
        },
      },
    });

    return tenancy;
  });

  return {
    message: 'Tenant invitation accepted successfully',
    tenancy: result,
  };
}
```

### Step 3: Add tenant invitation endpoints

Add to `backend/src/invites/invites.controller.ts`:

```typescript
import { InviteTenantDto } from './dto';

// Add these endpoints:

@Post('tenant')
async inviteTenant(
  @Body() dto: InviteTenantDto,
  @CurrentUser('id') userId: string,
) {
  return this.invitesService.inviteTenant(dto, userId);
}

@Post('tenant/:token/accept')
async acceptTenantInvite(
  @Param('token') token: string,
  @CurrentUser('id') userId: string,
  @Body()
  tenancyDetails: {
    startDate: string;
    endDate: string;
    monthlyRent: number;
    deposit?: number;
    totalDue?: number;
  },
) {
  return this.invitesService.acceptTenantInvite(token, userId, tenancyDetails);
}
```

### Step 4: Create tenant registration with invite

Add to `backend/src/auth/dto/register-tenant.dto.ts`:

```typescript
import { IsEmail, IsString, MinLength, IsOptional } from 'class-validator';

export class RegisterTenantDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  inviteToken: string;

  // Tenancy details from invite
  @IsString()
  startDate: string;

  @IsString()
  endDate: string;

  monthlyRent: number;

  @IsOptional()
  deposit?: number;

  @IsOptional()
  totalDue?: number;
}
```

### Step 5: Add tenant registration endpoint

Add to `backend/src/auth/auth.service.ts`:

```typescript
/**
 * Register tenant with invitation (one-step registration + tenancy creation)
 */
async registerTenant(dto: RegisterTenantDto) {
  // Verify invite
  const invite = await this.prisma.invite.findUnique({
    where: { token: dto.inviteToken },
    include: { room: true },
  });

  if (!invite || !invite.roomId) {
    throw new BadRequestException('Invalid tenant invitation');
  }

  if (invite.consumedAt) {
    throw new BadRequestException('Invitation already used');
  }

  if (invite.expiresAt < new Date()) {
    throw new BadRequestException('Invitation expired');
  }

  if (invite.email.toLowerCase() !== dto.email.toLowerCase()) {
    throw new BadRequestException('Email does not match invitation');
  }

  // Check room availability
  const existingTenancy = await this.prisma.tenancy.findFirst({
    where: { roomId: invite.roomId, status: 'ACTIVE' },
  });

  if (existingTenancy) {
    throw new ConflictException('Room is no longer available');
  }

  // Register user
  const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

  const result = await this.prisma.$transaction(async (tx) => {
    // Create user
    const user = await tx.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash,
        fullName: dto.fullName,
        phone: dto.phone,
        isVerified: true, // Verified via invite
      },
    });

    // Mark invite consumed
    await tx.invite.update({
      where: { id: invite.id },
      data: { consumedAt: new Date(), inviteeId: user.id },
    });

    // Add to organization
    await tx.organizationMember.create({
      data: {
        organizationId: invite.organizationId,
        userId: user.id,
        role: 'TENANT',
      },
    });

    // Create tenancy
    const tenancy = await tx.tenancy.create({
      data: {
        roomId: invite.roomId!,
        tenantId: user.id,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        monthlyRent: dto.monthlyRent,
        deposit: dto.deposit || 0,
        totalDue: dto.totalDue || 0,
        totalPaid: 0,
        status: 'ACTIVE',
        tenantEmail: user.email,
      },
    });

    return { user, tenancy };
  });

  // Generate tokens
  const tokens = await this.generateTokens(
    result.user.id,
    result.user.email,
    false,
  );

  return {
    user: {
      id: result.user.id,
      email: result.user.email,
      fullName: result.user.fullName,
    },
    tenancy: result.tenancy,
    ...tokens,
  };
}
```

Add to `backend/src/auth/auth.controller.ts`:

```typescript
@Public()
@Post('register/tenant')
async registerTenant(@Body() dto: RegisterTenantDto) {
  return this.authService.registerTenant(dto);
}
```

---

## Flow Summary

### Flow 1: Existing User Accepts Invite
1. Owner creates tenant invite via `POST /api/invites/tenant`
2. Tenant receives email, clicks link
3. Frontend shows invite details, tenant logs in
4. Tenant calls `POST /api/invites/tenant/:token/accept` with tenancy details
5. Tenancy created, tenant added to org

### Flow 2: New User Registers via Invite
1. Owner creates tenant invite
2. New user clicks link, sees registration form
3. User submits `POST /api/auth/register/tenant` with invite token + tenancy details
4. User created, tenancy created, tokens returned
5. User redirected to tenant dashboard

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/invites/tenant` | Owner/Manager | Invite tenant |
| POST | `/api/invites/tenant/:token/accept` | User | Accept tenant invite |
| POST | `/api/auth/register/tenant` | Public | Register as tenant |

---

## Acceptance Criteria

- [ ] Tenant can be invited to specific room
- [ ] Invite includes tenancy details
- [ ] Existing user can accept invite
- [ ] New user can register with invite
- [ ] Tenancy created on acceptance
- [ ] User added to organization as tenant
- [ ] Room unavailable if already has active tenancy

---

## Next Work Unit

Proceed to **WU-013: Tickets Module - CRUD**
