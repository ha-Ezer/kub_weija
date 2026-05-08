# WU-006: Users & Organizations Module

## Objective
Create the organizations module for multi-tenancy and the users module for user management. This is the foundation for all data scoping.

## Prerequisites
- WU-004 completed (Auth module)
- WU-005 optional (Google OAuth)

## Context
Organizations are the multi-tenant root. Every property, room, tenancy belongs to an organization. Users can be members of multiple organizations with different roles.

---

## Step-by-Step Instructions

### Step 1: Create organizations module structure

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/organizations/dto
mkdir -p src/users/dto
```

### Step 2: Create organization DTOs

Create file: `backend/src/organizations/dto/create-organization.dto.ts`

```typescript
import { IsString, IsOptional, IsEnum, Matches } from 'class-validator';
import { Currency } from '@prisma/client';

export class CreateOrganizationDto {
  @IsString()
  name: string;

  @IsString()
  @Matches(/^[a-z0-9-]+$/, {
    message: 'Slug must contain only lowercase letters, numbers, and hyphens',
  })
  slug: string;

  @IsOptional()
  @IsEnum(Currency)
  currency?: Currency;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;
}
```

Create file: `backend/src/organizations/dto/update-organization.dto.ts`

```typescript
import { IsString, IsOptional, IsEnum } from 'class-validator';
import { Currency } from '@prisma/client';

export class UpdateOrganizationDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEnum(Currency)
  currency?: Currency;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsString()
  logoUrl?: string;
}
```

Create file: `backend/src/organizations/dto/add-member.dto.ts`

```typescript
import { IsString, IsEmail, IsEnum } from 'class-validator';
import { Role } from '@prisma/client';

export class AddMemberDto {
  @IsEmail()
  email: string;

  @IsEnum(Role)
  role: Role;
}
```

Create file: `backend/src/organizations/dto/index.ts`

```typescript
export * from './create-organization.dto';
export * from './update-organization.dto';
export * from './add-member.dto';
```

### Step 3: Create organization service

Create file: `backend/src/organizations/organizations.service.ts`

```typescript
import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';
import { CreateOrganizationDto, UpdateOrganizationDto, AddMemberDto } from './dto';

@Injectable()
export class OrganizationsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Create a new organization with the creator as owner
   */
  async create(dto: CreateOrganizationDto, creatorId: string) {
    // Check if slug is taken
    const existing = await this.prisma.organization.findUnique({
      where: { slug: dto.slug },
    });

    if (existing) {
      throw new ConflictException('Organization slug already exists');
    }

    // Create organization and add creator as owner
    const organization = await this.prisma.organization.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        currency: dto.currency,
        timezone: dto.timezone,
        logoUrl: dto.logoUrl,
        members: {
          create: {
            userId: creatorId,
            role: Role.PROPERTY_OWNER,
          },
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                fullName: true,
              },
            },
          },
        },
      },
    });

    return organization;
  }

  /**
   * Get all organizations for a user
   */
  async findAllForUser(userId: string) {
    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId },
      include: {
        organization: {
          include: {
            _count: {
              select: {
                properties: true,
                members: true,
              },
            },
          },
        },
      },
    });

    return memberships.map((m) => ({
      ...m.organization,
      role: m.role,
      propertyCount: m.organization._count.properties,
      memberCount: m.organization._count.members,
    }));
  }

  /**
   * Get organization by ID (with permission check)
   */
  async findOne(organizationId: string, userId: string) {
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
      include: {
        organization: {
          include: {
            members: {
              include: {
                user: {
                  select: {
                    id: true,
                    email: true,
                    fullName: true,
                    avatarUrl: true,
                  },
                },
              },
            },
            _count: {
              select: {
                properties: true,
              },
            },
          },
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException('You are not a member of this organization');
    }

    return {
      ...membership.organization,
      currentUserRole: membership.role,
    };
  }

  /**
   * Update organization (owner only)
   */
  async update(
    organizationId: string,
    dto: UpdateOrganizationDto,
    userId: string,
  ) {
    await this.checkOwnerPermission(organizationId, userId);

    const organization = await this.prisma.organization.update({
      where: { id: organizationId },
      data: dto,
    });

    return organization;
  }

  /**
   * Add member to organization (owner only)
   */
  async addMember(
    organizationId: string,
    dto: AddMemberDto,
    inviterId: string,
  ) {
    await this.checkOwnerPermission(organizationId, inviterId);

    // Find user by email
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user) {
      throw new NotFoundException('User not found. They must register first.');
    }

    // Check if already a member
    const existingMembership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId: user.id },
      },
    });

    if (existingMembership) {
      throw new ConflictException('User is already a member of this organization');
    }

    // Add member
    const membership = await this.prisma.organizationMember.create({
      data: {
        organizationId,
        userId: user.id,
        role: dto.role,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
          },
        },
      },
    });

    return membership;
  }

  /**
   * Update member role (owner only)
   */
  async updateMemberRole(
    organizationId: string,
    memberId: string,
    role: Role,
    userId: string,
  ) {
    await this.checkOwnerPermission(organizationId, userId);

    // Can't change your own role
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId: memberId },
      },
    });

    if (!membership) {
      throw new NotFoundException('Member not found');
    }

    if (memberId === userId) {
      throw new ForbiddenException('Cannot change your own role');
    }

    const updated = await this.prisma.organizationMember.update({
      where: { id: membership.id },
      data: { role },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
          },
        },
      },
    });

    return updated;
  }

  /**
   * Remove member from organization (owner only)
   */
  async removeMember(
    organizationId: string,
    memberId: string,
    userId: string,
  ) {
    await this.checkOwnerPermission(organizationId, userId);

    if (memberId === userId) {
      throw new ForbiddenException('Cannot remove yourself');
    }

    const membership = await this.prisma.organizationMember.findFirst({
      where: {
        organizationId,
        userId: memberId,
      },
    });

    if (!membership) {
      throw new NotFoundException('Member not found');
    }

    await this.prisma.organizationMember.delete({
      where: { id: membership.id },
    });

    return { message: 'Member removed successfully' };
  }

  /**
   * Soft delete organization (owner only)
   */
  async delete(organizationId: string, userId: string) {
    await this.checkOwnerPermission(organizationId, userId);

    await this.prisma.organization.update({
      where: { id: organizationId },
      data: { deletedAt: new Date() },
    });

    return { message: 'Organization deleted successfully' };
  }

  /**
   * Check if user is owner of organization
   */
  private async checkOwnerPermission(organizationId: string, userId: string) {
    // Super admins can do anything
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (user?.isSuperAdmin) {
      return;
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
    });

    if (!membership || membership.role !== Role.PROPERTY_OWNER) {
      throw new ForbiddenException('Only organization owners can perform this action');
    }
  }

  /**
   * Get user's role in an organization
   */
  async getUserRole(organizationId: string, userId: string): Promise<Role | null> {
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
    });

    return membership?.role || null;
  }
}
```

### Step 4: Create organization controller

Create file: `backend/src/organizations/organizations.controller.ts`

```typescript
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto, UpdateOrganizationDto, AddMemberDto } from './dto';
import { CurrentUser } from '../common/decorators';
import { Role } from '@prisma/client';

@Controller('organizations')
export class OrganizationsController {
  constructor(private organizationsService: OrganizationsService) {}

  @Post()
  async create(
    @Body() dto: CreateOrganizationDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.create(dto, userId);
  }

  @Get()
  async findAll(@CurrentUser('id') userId: string) {
    return this.organizationsService.findAllForUser(userId);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.findOne(id, userId);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrganizationDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.update(id, dto, userId);
  }

  @Post(':id/members')
  async addMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddMemberDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.addMember(id, dto, userId);
  }

  @Put(':id/members/:memberId/role')
  async updateMemberRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body('role') role: Role,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.updateMemberRole(id, memberId, role, userId);
  }

  @Delete(':id/members/:memberId')
  async removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.removeMember(id, memberId, userId);
  }

  @Delete(':id')
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.delete(id, userId);
  }
}
```

### Step 5: Create organization module

Create file: `backend/src/organizations/organizations.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';

@Module({
  controllers: [OrganizationsController],
  providers: [OrganizationsService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
```

Create file: `backend/src/organizations/index.ts`

```typescript
export * from './organizations.module';
export * from './organizations.service';
```

### Step 6: Create users module for admin management

Create file: `backend/src/users/dto/update-user.dto.ts`

```typescript
import { IsString, IsOptional, IsBoolean, IsEmail } from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  avatarUrl?: string;
}

export class AdminUpdateUserDto extends UpdateUserDto {
  @IsOptional()
  @IsBoolean()
  isVerified?: boolean;

  @IsOptional()
  @IsBoolean()
  isSuperAdmin?: boolean;
}
```

Create file: `backend/src/users/dto/index.ts`

```typescript
export * from './update-user.dto';
```

### Step 7: Create users service

Create file: `backend/src/users/users.service.ts`

```typescript
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { UpdateUserDto, AdminUpdateUserDto } from './dto';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get all users (super admin only)
   */
  async findAll(page = 1, limit = 20, search?: string) {
    const skip = (page - 1) * limit;
    
    const where = search
      ? {
          OR: [
            { email: { contains: search, mode: 'insensitive' as const } },
            { fullName: { contains: search, mode: 'insensitive' as const } },
          ],
          deletedAt: null,
        }
      : { deletedAt: null };

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          avatarUrl: true,
          isVerified: true,
          isSuperAdmin: true,
          createdAt: true,
          memberships: {
            select: {
              role: true,
              organization: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get user by ID
   */
  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        isVerified: true,
        isSuperAdmin: true,
        createdAt: true,
        memberships: {
          select: {
            role: true,
            organization: {
              select: {
                id: true,
                name: true,
                slug: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  /**
   * Update own profile
   */
  async updateProfile(userId: string, dto: UpdateUserDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        isVerified: true,
      },
    });

    return user;
  }

  /**
   * Admin update user (super admin only)
   */
  async adminUpdate(userId: string, dto: AdminUpdateUserDto, adminId: string) {
    // Can't demote yourself
    if (userId === adminId && dto.isSuperAdmin === false) {
      throw new ForbiddenException('Cannot remove your own super admin status');
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        isVerified: true,
        isSuperAdmin: true,
      },
    });

    return user;
  }

  /**
   * Soft delete user (super admin only)
   */
  async delete(userId: string, adminId: string) {
    if (userId === adminId) {
      throw new ForbiddenException('Cannot delete yourself');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { deletedAt: new Date() },
    });

    return { message: 'User deleted successfully' };
  }

  /**
   * Verify user (super admin only)
   */
  async verify(userId: string) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { isVerified: true },
      select: {
        id: true,
        email: true,
        isVerified: true,
      },
    });

    return user;
  }
}
```

### Step 8: Create users controller

Create file: `backend/src/users/users.controller.ts`

```typescript
import {
  Controller,
  Get,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { UpdateUserDto, AdminUpdateUserDto } from './dto';
import { CurrentUser } from '../common/decorators';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import { UseGuards } from '@nestjs/common';

@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  // Admin endpoints
  @Get()
  @UseGuards(SuperAdminGuard)
  async findAll(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('search') search?: string,
  ) {
    return this.usersService.findAll(page, limit, search);
  }

  @Get(':id')
  @UseGuards(SuperAdminGuard)
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.findOne(id);
  }

  @Put(':id/admin')
  @UseGuards(SuperAdminGuard)
  async adminUpdate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateUserDto,
    @CurrentUser('id') adminId: string,
  ) {
    return this.usersService.adminUpdate(id, dto, adminId);
  }

  @Put(':id/verify')
  @UseGuards(SuperAdminGuard)
  async verify(@Param('id', ParseUUIDPipe) id: string) {
    return this.usersService.verify(id);
  }

  @Delete(':id')
  @UseGuards(SuperAdminGuard)
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') adminId: string,
  ) {
    return this.usersService.delete(id, adminId);
  }

  // Self-service endpoints
  @Put('profile')
  async updateProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.updateProfile(userId, dto);
  }
}
```

### Step 9: Create super admin guard

Create file: `backend/src/common/guards/super-admin.guard.ts`

```typescript
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';

@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user?.isSuperAdmin) {
      throw new ForbiddenException('Super admin access required');
    }

    return true;
  }
}
```

Create file: `backend/src/common/guards/index.ts`

```typescript
export * from './super-admin.guard';
```

### Step 10: Create users module

Create file: `backend/src/users/users.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
```

Create file: `backend/src/users/index.ts`

```typescript
export * from './users.module';
export * from './users.service';
```

### Step 11: Update app.module.ts

Update `backend/src/app.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma';
import { AuthModule, JwtAuthGuard } from './auth';
import { UsersModule } from './users';
import { OrganizationsModule } from './organizations';
import { AppController } from './app.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
    }),
    PrismaModule,
    AuthModule,
    UsersModule,
    OrganizationsModule,
  ],
  controllers: [AppController],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
```

---

## Files Created

| Path | Purpose |
|------|---------|
| `src/organizations/dto/*.ts` | Organization DTOs |
| `src/organizations/organizations.service.ts` | Organization business logic |
| `src/organizations/organizations.controller.ts` | Organization endpoints |
| `src/organizations/organizations.module.ts` | Organization module |
| `src/users/dto/*.ts` | User DTOs |
| `src/users/users.service.ts` | User business logic |
| `src/users/users.controller.ts` | User endpoints |
| `src/users/users.module.ts` | User module |
| `src/common/guards/super-admin.guard.ts` | Super admin guard |

---

## API Endpoints

### Organizations
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/organizations` | User | Create organization |
| GET | `/api/organizations` | User | List user's organizations |
| GET | `/api/organizations/:id` | Member | Get organization |
| PUT | `/api/organizations/:id` | Owner | Update organization |
| POST | `/api/organizations/:id/members` | Owner | Add member |
| PUT | `/api/organizations/:id/members/:memberId/role` | Owner | Update member role |
| DELETE | `/api/organizations/:id/members/:memberId` | Owner | Remove member |
| DELETE | `/api/organizations/:id` | Owner | Delete organization |

### Users
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/users` | Super Admin | List all users |
| GET | `/api/users/:id` | Super Admin | Get user |
| PUT | `/api/users/:id/admin` | Super Admin | Admin update user |
| PUT | `/api/users/:id/verify` | Super Admin | Verify user |
| DELETE | `/api/users/:id` | Super Admin | Delete user |
| PUT | `/api/users/profile` | User | Update own profile |

---

## Acceptance Criteria

- [ ] Create organization makes user the owner
- [ ] Only members can view organization
- [ ] Only owners can update organization
- [ ] Only owners can add/remove members
- [ ] Super admins can list/update/delete any user
- [ ] Users can update their own profile
- [ ] Soft delete works (deletedAt set, not hard delete)

---

## Next Work Unit

After completing this unit, proceed to **WU-007: Invitation System**
