# WU-008: Properties CRUD Module

## Objective
Create the properties module for managing buildings/complexes within organizations.

## Prerequisites
- WU-006 completed (Organizations module)
- WU-007 completed (Invitations module)

## Context
Properties are buildings or complexes that contain rooms. They belong to organizations and can have multiple managers assigned.

---

## Step-by-Step Instructions

### Step 1: Create properties module structure

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/properties/dto
```

### Step 2: Create property DTOs

Create file: `backend/src/properties/dto/create-property.dto.ts`

```typescript
import {
  IsString,
  IsOptional,
  IsArray,
  IsNumber,
  IsUUID,
} from 'class-validator';

export class CreatePropertyDto {
  @IsUUID()
  organizationId: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  amenities?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;
}
```

Create file: `backend/src/properties/dto/update-property.dto.ts`

```typescript
import { IsString, IsOptional, IsArray, IsNumber } from 'class-validator';

export class UpdatePropertyDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  amenities?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  images?: string[];

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;
}
```

Create file: `backend/src/properties/dto/property-query.dto.ts`

```typescript
import { IsOptional, IsString, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class PropertyQueryDto {
  @IsOptional()
  @IsString()
  organizationId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 20;
}
```

Create file: `backend/src/properties/dto/update-manager-visibility.dto.ts`

```typescript
import { IsObject } from 'class-validator';

export class UpdateManagerVisibilityDto {
  @IsObject()
  columnVisibility: Record<string, boolean>;
}
```

Create file: `backend/src/properties/dto/index.ts`

```typescript
export * from './create-property.dto';
export * from './update-property.dto';
export * from './property-query.dto';
export * from './update-manager-visibility.dto';
```

### Step 3: Create properties service

Create file: `backend/src/properties/properties.service.ts`

```typescript
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';
import {
  CreatePropertyDto,
  UpdatePropertyDto,
  PropertyQueryDto,
  UpdateManagerVisibilityDto,
} from './dto';

@Injectable()
export class PropertiesService {
  constructor(private prisma: PrismaService) {}

  /**
   * Create a new property
   */
  async create(dto: CreatePropertyDto, userId: string) {
    await this.verifyOrgOwner(dto.organizationId, userId);

    const property = await this.prisma.property.create({
      data: {
        organizationId: dto.organizationId,
        name: dto.name,
        address: dto.address,
        city: dto.city,
        country: dto.country || 'Ghana',
        description: dto.description,
        amenities: dto.amenities || [],
        images: dto.images || [],
        latitude: dto.latitude,
        longitude: dto.longitude,
      },
      include: {
        _count: { select: { rooms: true } },
      },
    });

    return property;
  }

  /**
   * Find all properties for a user
   */
  async findAll(query: PropertyQueryDto, userId: string) {
    const { organizationId, search, city, page = 1, limit = 20 } = query;
    const skip = (page - 1) * limit;

    // Get user's organization memberships
    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId },
      select: { organizationId: true, role: true },
    });

    const orgIds = organizationId
      ? [organizationId]
      : memberships.map((m) => m.organizationId);

    // Build where clause
    const where: any = {
      organizationId: { in: orgIds },
      deletedAt: null,
    };

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { address: { contains: search, mode: 'insensitive' } },
        { city: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (city) {
      where.city = { equals: city, mode: 'insensitive' };
    }

    // For property managers, only show assigned properties
    const managerMemberships = memberships.filter(
      (m) => m.role === Role.PROPERTY_MANAGER,
    );

    if (managerMemberships.length > 0) {
      const assignedProperties = await this.prisma.propertyManager.findMany({
        where: { userId },
        select: { propertyId: true },
      });

      const ownerOrgIds = memberships
        .filter((m) => m.role === Role.PROPERTY_OWNER)
        .map((m) => m.organizationId);

      where.OR = [
        { organizationId: { in: ownerOrgIds } },
        { id: { in: assignedProperties.map((p) => p.propertyId) } },
      ];
    }

    const [properties, total] = await Promise.all([
      this.prisma.property.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          organization: { select: { id: true, name: true, currency: true } },
          _count: { select: { rooms: true } },
        },
      }),
      this.prisma.property.count({ where }),
    ]);

    return {
      properties,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single property with details
   */
  async findOne(propertyId: string, userId: string) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      include: {
        organization: { select: { id: true, name: true, currency: true } },
        rooms: {
          where: { deletedAt: null },
          orderBy: { roomNumber: 'asc' },
          include: {
            tenancies: {
              where: { status: 'ACTIVE' },
              include: {
                tenant: { select: { id: true, fullName: true, email: true } },
              },
            },
          },
        },
        propertyManagers: {
          include: {
            // Note: propertyManagers doesn't have direct user relation in schema
            // We need to query users separately or adjust schema
          },
        },
        _count: { select: { rooms: true } },
      },
    });

    if (!property || property.deletedAt) {
      throw new NotFoundException('Property not found');
    }

    // Verify access
    await this.verifyPropertyAccess(propertyId, userId);

    // Get stats
    const stats = await this.getPropertyStats(propertyId);

    return { ...property, stats };
  }

  /**
   * Update property
   */
  async update(propertyId: string, dto: UpdatePropertyDto, userId: string) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property || property.deletedAt) {
      throw new NotFoundException('Property not found');
    }

    await this.verifyOrgOwner(property.organizationId, userId);

    const updated = await this.prisma.property.update({
      where: { id: propertyId },
      data: dto,
      include: {
        organization: { select: { id: true, name: true } },
        _count: { select: { rooms: true } },
      },
    });

    return updated;
  }

  /**
   * Soft delete property
   */
  async delete(propertyId: string, userId: string) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property || property.deletedAt) {
      throw new NotFoundException('Property not found');
    }

    await this.verifyOrgOwner(property.organizationId, userId);

    await this.prisma.property.update({
      where: { id: propertyId },
      data: { deletedAt: new Date() },
    });

    return { message: 'Property deleted successfully' };
  }

  /**
   * Get property managers
   */
  async getManagers(propertyId: string, userId: string) {
    await this.verifyPropertyAccess(propertyId, userId);

    const managers = await this.prisma.propertyManager.findMany({
      where: { propertyId },
    });

    // Get user details for each manager
    const userIds = managers.map((m) => m.userId);
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, email: true, fullName: true, avatarUrl: true },
    });

    const userMap = new Map(users.map((u) => [u.id, u]));

    return managers.map((m) => ({
      ...m,
      user: userMap.get(m.userId),
    }));
  }

  /**
   * Update manager column visibility
   */
  async updateManagerVisibility(
    propertyId: string,
    managerId: string,
    dto: UpdateManagerVisibilityDto,
    userId: string,
  ) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundException('Property not found');
    }

    await this.verifyOrgOwner(property.organizationId, userId);

    const manager = await this.prisma.propertyManager.findFirst({
      where: { propertyId, userId: managerId },
    });

    if (!manager) {
      throw new NotFoundException('Manager not found');
    }

    const updated = await this.prisma.propertyManager.update({
      where: { id: manager.id },
      data: { columnVisibility: dto.columnVisibility },
    });

    return updated;
  }

  /**
   * Remove manager from property
   */
  async removeManager(propertyId: string, managerId: string, userId: string) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundException('Property not found');
    }

    await this.verifyOrgOwner(property.organizationId, userId);

    const manager = await this.prisma.propertyManager.findFirst({
      where: { propertyId, userId: managerId },
    });

    if (!manager) {
      throw new NotFoundException('Manager not found');
    }

    await this.prisma.propertyManager.delete({
      where: { id: manager.id },
    });

    return { message: 'Manager removed successfully' };
  }

  /**
   * Get property statistics
   */
  async getPropertyStats(propertyId: string) {
    const rooms = await this.prisma.room.findMany({
      where: { propertyId, deletedAt: null },
      include: {
        tenancies: {
          where: { status: 'ACTIVE' },
        },
      },
    });

    const totalRooms = rooms.length;
    const occupiedRooms = rooms.filter((r) => r.tenancies.length > 0).length;
    const vacantRooms = totalRooms - occupiedRooms;
    const occupancyRate = totalRooms > 0 ? (occupiedRooms / totalRooms) * 100 : 0;

    // Calculate financials
    let totalDue = 0;
    let totalPaid = 0;

    for (const room of rooms) {
      for (const tenancy of room.tenancies) {
        totalDue += Number(tenancy.totalDue);
        totalPaid += Number(tenancy.totalPaid);
      }
    }

    return {
      totalRooms,
      occupiedRooms,
      vacantRooms,
      occupancyRate: Math.round(occupancyRate * 10) / 10,
      totalDue,
      totalPaid,
      totalBalance: totalDue - totalPaid,
    };
  }

  /**
   * Verify user is organization owner
   */
  private async verifyOrgOwner(organizationId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) return;

    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });

    if (!membership || membership.role !== Role.PROPERTY_OWNER) {
      throw new ForbiddenException('Only property owners can perform this action');
    }
  }

  /**
   * Verify user has access to property
   */
  private async verifyPropertyAccess(propertyId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) return;

    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundException('Property not found');
    }

    // Check org membership
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: property.organizationId,
          userId,
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException('Access denied');
    }

    // If manager, check property assignment
    if (membership.role === Role.PROPERTY_MANAGER) {
      const assignment = await this.prisma.propertyManager.findFirst({
        where: { propertyId, userId },
      });

      if (!assignment) {
        throw new ForbiddenException('You are not assigned to this property');
      }
    }
  }
}
```

### Step 4: Create properties controller

Create file: `backend/src/properties/properties.controller.ts`

```typescript
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { PropertiesService } from './properties.service';
import {
  CreatePropertyDto,
  UpdatePropertyDto,
  PropertyQueryDto,
  UpdateManagerVisibilityDto,
} from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('properties')
export class PropertiesController {
  constructor(private propertiesService: PropertiesService) {}

  @Post()
  async create(
    @Body() dto: CreatePropertyDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.propertiesService.create(dto, userId);
  }

  @Get()
  async findAll(
    @Query() query: PropertyQueryDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.propertiesService.findAll(query, userId);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.propertiesService.findOne(id, userId);
  }

  @Get(':id/stats')
  async getStats(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    await this.propertiesService.findOne(id, userId); // Verify access
    return this.propertiesService.getPropertyStats(id);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePropertyDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.propertiesService.update(id, dto, userId);
  }

  @Delete(':id')
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.propertiesService.delete(id, userId);
  }

  @Get(':id/managers')
  async getManagers(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.propertiesService.getManagers(id, userId);
  }

  @Put(':id/managers/:managerId/visibility')
  async updateManagerVisibility(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('managerId', ParseUUIDPipe) managerId: string,
    @Body() dto: UpdateManagerVisibilityDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.propertiesService.updateManagerVisibility(id, managerId, dto, userId);
  }

  @Delete(':id/managers/:managerId')
  async removeManager(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('managerId', ParseUUIDPipe) managerId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.propertiesService.removeManager(id, managerId, userId);
  }
}
```

### Step 5: Create properties module

Create file: `backend/src/properties/properties.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { PropertiesController } from './properties.controller';
import { PropertiesService } from './properties.service';

@Module({
  controllers: [PropertiesController],
  providers: [PropertiesService],
  exports: [PropertiesService],
})
export class PropertiesModule {}
```

Create file: `backend/src/properties/index.ts`

```typescript
export * from './properties.module';
export * from './properties.service';
```

### Step 6: Update app.module.ts

Add PropertiesModule to imports in `backend/src/app.module.ts`.

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/properties` | Owner | Create property |
| GET | `/api/properties` | Member | List properties |
| GET | `/api/properties/:id` | Member | Get property |
| GET | `/api/properties/:id/stats` | Member | Get property stats |
| PUT | `/api/properties/:id` | Owner | Update property |
| DELETE | `/api/properties/:id` | Owner | Delete property |
| GET | `/api/properties/:id/managers` | Member | List managers |
| PUT | `/api/properties/:id/managers/:id/visibility` | Owner | Update visibility |
| DELETE | `/api/properties/:id/managers/:id` | Owner | Remove manager |

---

## Acceptance Criteria

- [ ] Owners can create properties in their org
- [ ] Managers only see assigned properties
- [ ] Property stats calculate correctly
- [ ] Soft delete works
- [ ] Manager visibility can be configured

---

## Next Work Unit

Proceed to **WU-009: Rooms CRUD Module**
