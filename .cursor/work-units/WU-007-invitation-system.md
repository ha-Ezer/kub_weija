# WU-007: Invitation System

## Objective
Create a token-based invitation system for inviting property managers and tenants to organizations and properties.

## Prerequisites
- WU-006 completed (Organizations module)

## Context
Invitations allow property owners to:
- Invite managers to manage specific properties
- Invite tenants to occupy specific rooms
- Track pending invitations
- Expire unused invitations

---

## Step-by-Step Instructions

### Step 1: Create invites module structure

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/invites/dto
```

### Step 2: Create invite DTOs

Create file: `backend/src/invites/dto/create-invite.dto.ts`

```typescript
import { IsEmail, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { Role } from '@prisma/client';

export class CreateInviteDto {
  @IsEmail()
  email: string;

  @IsEnum(Role)
  role: Role;

  @IsUUID()
  organizationId: string;

  @IsOptional()
  @IsUUID()
  propertyId?: string; // Required for PROPERTY_MANAGER

  @IsOptional()
  @IsUUID()
  roomId?: string; // Required for TENANT
}
```

Create file: `backend/src/invites/dto/index.ts`

```typescript
export * from './create-invite.dto';
```

### Step 3: Create invites service

Create file: `backend/src/invites/invites.service.ts`

```typescript
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';
import { CreateInviteDto } from './dto';
import { randomBytes } from 'crypto';

const INVITE_EXPIRY_DAYS = 7;

@Injectable()
export class InvitesService {
  constructor(private prisma: PrismaService) {}

  /**
   * Create an invitation
   */
  async create(dto: CreateInviteDto, inviterId: string) {
    // Verify inviter has permission
    await this.verifyInviterPermission(dto.organizationId, inviterId, dto.role);

    // Validate role-specific requirements
    if (dto.role === Role.PROPERTY_MANAGER && !dto.propertyId) {
      throw new BadRequestException('Property ID required for manager invites');
    }

    if (dto.role === Role.TENANT && !dto.roomId) {
      throw new BadRequestException('Room ID required for tenant invites');
    }

    // Check if user already exists and is already a member
    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (existingUser) {
      const existingMembership = await this.prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: dto.organizationId,
            userId: existingUser.id,
          },
        },
      });

      if (existingMembership) {
        throw new ConflictException('User is already a member of this organization');
      }
    }

    // Check for existing pending invite
    const existingInvite = await this.prisma.invite.findFirst({
      where: {
        email: dto.email.toLowerCase(),
        organizationId: dto.organizationId,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (existingInvite) {
      throw new ConflictException('An active invitation already exists for this email');
    }

    // Generate secure token
    const token = randomBytes(32).toString('hex');

    // Calculate expiry
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + INVITE_EXPIRY_DAYS);

    // Create invite
    const invite = await this.prisma.invite.create({
      data: {
        email: dto.email.toLowerCase(),
        token,
        role: dto.role,
        organizationId: dto.organizationId,
        propertyId: dto.propertyId,
        roomId: dto.roomId,
        inviterId,
        expiresAt,
      },
      include: {
        organization: { select: { name: true } },
        property: { select: { name: true } },
        room: { select: { roomNumber: true } },
        inviter: { select: { fullName: true, email: true } },
      },
    });

    // TODO: Send invitation email (WU-015)

    return invite;
  }

  /**
   * Get invite by token (public - for registration flow)
   */
  async findByToken(token: string) {
    const invite = await this.prisma.invite.findUnique({
      where: { token },
      include: {
        organization: { select: { id: true, name: true } },
        property: { select: { id: true, name: true } },
        room: { select: { id: true, roomNumber: true } },
        inviter: { select: { fullName: true } },
      },
    });

    if (!invite) {
      throw new NotFoundException('Invitation not found');
    }

    if (invite.consumedAt) {
      throw new BadRequestException('Invitation has already been used');
    }

    if (invite.expiresAt < new Date()) {
      throw new BadRequestException('Invitation has expired');
    }

    return invite;
  }

  /**
   * Accept an invitation (called during registration or by existing user)
   */
  async accept(token: string, userId: string) {
    const invite = await this.findByToken(token);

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

    // Start transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Mark invite as consumed
      await tx.invite.update({
        where: { id: invite.id },
        data: {
          consumedAt: new Date(),
          inviteeId: userId,
        },
      });

      // Add user to organization
      const membership = await tx.organizationMember.create({
        data: {
          organizationId: invite.organizationId,
          userId,
          role: invite.role,
        },
      });

      // If property manager, add to property_managers
      if (invite.role === Role.PROPERTY_MANAGER && invite.propertyId) {
        await tx.propertyManager.create({
          data: {
            propertyId: invite.propertyId,
            userId,
            invitedById: invite.inviterId,
          },
        });
      }

      // If tenant, create tenancy (handled in WU-012)

      return membership;
    });

    return {
      message: 'Invitation accepted successfully',
      organizationId: invite.organizationId,
      role: invite.role,
    };
  }

  /**
   * List invitations for an organization
   */
  async findAllForOrganization(organizationId: string, userId: string) {
    // Verify access
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
    });

    if (!membership || membership.role === Role.TENANT) {
      throw new ForbiddenException('Access denied');
    }

    const invites = await this.prisma.invite.findMany({
      where: { organizationId },
      include: {
        property: { select: { name: true } },
        room: { select: { roomNumber: true } },
        inviter: { select: { fullName: true, email: true } },
        invitee: { select: { fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return invites.map((invite) => ({
      ...invite,
      status: this.getInviteStatus(invite),
    }));
  }

  /**
   * Resend invitation email
   */
  async resend(inviteId: string, userId: string) {
    const invite = await this.prisma.invite.findUnique({
      where: { id: inviteId },
      include: { organization: true },
    });

    if (!invite) {
      throw new NotFoundException('Invitation not found');
    }

    // Verify permission
    await this.verifyInviterPermission(invite.organizationId, userId, invite.role);

    if (invite.consumedAt) {
      throw new BadRequestException('Invitation has already been used');
    }

    // Extend expiry
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + INVITE_EXPIRY_DAYS);

    await this.prisma.invite.update({
      where: { id: inviteId },
      data: { expiresAt },
    });

    // TODO: Resend email

    return { message: 'Invitation resent successfully' };
  }

  /**
   * Revoke/cancel an invitation
   */
  async revoke(inviteId: string, userId: string) {
    const invite = await this.prisma.invite.findUnique({
      where: { id: inviteId },
    });

    if (!invite) {
      throw new NotFoundException('Invitation not found');
    }

    // Verify permission
    await this.verifyInviterPermission(invite.organizationId, userId, invite.role);

    if (invite.consumedAt) {
      throw new BadRequestException('Cannot revoke a used invitation');
    }

    await this.prisma.invite.delete({
      where: { id: inviteId },
    });

    return { message: 'Invitation revoked successfully' };
  }

  /**
   * Check inviter has permission to invite this role
   */
  private async verifyInviterPermission(
    organizationId: string,
    inviterId: string,
    targetRole: Role,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: inviterId },
    });

    // Super admins can invite anyone
    if (user?.isSuperAdmin) {
      return;
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId: inviterId },
      },
    });

    if (!membership) {
      throw new ForbiddenException('You are not a member of this organization');
    }

    // Only owners can invite other owners
    if (targetRole === Role.PROPERTY_OWNER && membership.role !== Role.PROPERTY_OWNER) {
      throw new ForbiddenException('Only owners can invite other owners');
    }

    // Owners and managers can invite managers and tenants
    if (
      membership.role !== Role.PROPERTY_OWNER &&
      membership.role !== Role.PROPERTY_MANAGER
    ) {
      throw new ForbiddenException('You do not have permission to send invitations');
    }
  }

  /**
   * Get invite status
   */
  private getInviteStatus(invite: { consumedAt: Date | null; expiresAt: Date }) {
    if (invite.consumedAt) {
      return 'accepted';
    }
    if (invite.expiresAt < new Date()) {
      return 'expired';
    }
    return 'pending';
  }
}
```

### Step 4: Create invites controller

Create file: `backend/src/invites/invites.controller.ts`

```typescript
import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { InvitesService } from './invites.service';
import { CreateInviteDto } from './dto';
import { CurrentUser, Public } from '../common/decorators';

@Controller('invites')
export class InvitesController {
  constructor(private invitesService: InvitesService) {}

  @Post()
  async create(
    @Body() dto: CreateInviteDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.invitesService.create(dto, userId);
  }

  @Public()
  @Get('token/:token')
  async findByToken(@Param('token') token: string) {
    return this.invitesService.findByToken(token);
  }

  @Post('token/:token/accept')
  async accept(
    @Param('token') token: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.invitesService.accept(token, userId);
  }

  @Get('organization/:organizationId')
  async findAllForOrganization(
    @Param('organizationId', ParseUUIDPipe) organizationId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.invitesService.findAllForOrganization(organizationId, userId);
  }

  @Post(':id/resend')
  async resend(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.invitesService.resend(id, userId);
  }

  @Delete(':id')
  async revoke(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.invitesService.revoke(id, userId);
  }
}
```

### Step 5: Create invites module

Create file: `backend/src/invites/invites.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { InvitesController } from './invites.controller';
import { InvitesService } from './invites.service';

@Module({
  controllers: [InvitesController],
  providers: [InvitesService],
  exports: [InvitesService],
})
export class InvitesModule {}
```

Create file: `backend/src/invites/index.ts`

```typescript
export * from './invites.module';
export * from './invites.service';
```

### Step 6: Update app.module.ts

Add to `backend/src/app.module.ts` imports:

```typescript
import { InvitesModule } from './invites';

@Module({
  imports: [
    // ... existing imports
    InvitesModule,
  ],
  // ...
})
```

### Step 7: Update auth service to handle invite registration

Add this method to `backend/src/auth/auth.service.ts`:

```typescript
/**
 * Register with an invitation token
 */
async registerWithInvite(dto: RegisterDto, inviteToken: string) {
  // Verify invite exists and is valid
  const invite = await this.prisma.invite.findUnique({
    where: { token: inviteToken },
  });

  if (!invite) {
    throw new BadRequestException('Invalid invitation token');
  }

  if (invite.consumedAt) {
    throw new BadRequestException('Invitation has already been used');
  }

  if (invite.expiresAt < new Date()) {
    throw new BadRequestException('Invitation has expired');
  }

  if (invite.email.toLowerCase() !== dto.email.toLowerCase()) {
    throw new BadRequestException('Email does not match invitation');
  }

  // Register the user
  const result = await this.register(dto);

  // Accept the invitation
  await this.prisma.$transaction(async (tx) => {
    await tx.invite.update({
      where: { id: invite.id },
      data: {
        consumedAt: new Date(),
        inviteeId: result.user.id,
      },
    });

    await tx.organizationMember.create({
      data: {
        organizationId: invite.organizationId,
        userId: result.user.id,
        role: invite.role,
      },
    });

    if (invite.role === 'PROPERTY_MANAGER' && invite.propertyId) {
      await tx.propertyManager.create({
        data: {
          propertyId: invite.propertyId,
          userId: result.user.id,
          invitedById: invite.inviterId,
        },
      });
    }
  });

  return result;
}
```

### Step 8: Add invite registration endpoint

Add to `backend/src/auth/auth.controller.ts`:

```typescript
@Public()
@Post('register/invite/:token')
async registerWithInvite(
  @Param('token') token: string,
  @Body() dto: RegisterDto,
) {
  return this.authService.registerWithInvite(dto, token);
}
```

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/invites` | Owner/Manager | Create invitation |
| GET | `/api/invites/token/:token` | Public | Get invite by token |
| POST | `/api/invites/token/:token/accept` | User | Accept invitation |
| GET | `/api/invites/organization/:id` | Owner/Manager | List org invitations |
| POST | `/api/invites/:id/resend` | Owner/Manager | Resend invitation |
| DELETE | `/api/invites/:id` | Owner/Manager | Revoke invitation |
| POST | `/api/auth/register/invite/:token` | Public | Register with invite |

---

## Acceptance Criteria

- [ ] Owners can invite managers and tenants
- [ ] Managers can invite tenants
- [ ] Invitation tokens are secure (32 bytes hex)
- [ ] Invitations expire after 7 days
- [ ] Duplicate invitations are rejected
- [ ] Invitation can be resent (extends expiry)
- [ ] Invitation can be revoked
- [ ] Register with invite creates user and membership

---

## Next Work Unit

Proceed to **WU-008: Properties CRUD Module**
