# WU-009: Rooms CRUD Module

## Objective
Create the rooms module for managing individual units within properties.

## Prerequisites
- WU-008 completed (Properties module)

## Context
Rooms are individual rental units within properties. They can be vacant or occupied (have active tenancies). The status is computed based on tenancy end dates.

---

## Step-by-Step Instructions

### Step 1: Create rooms module structure

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/rooms/dto
```

### Step 2: Create room DTOs

Create file: `backend/src/rooms/dto/create-room.dto.ts`

```typescript
import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsInt,
  IsArray,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateRoomDto {
  @IsUUID()
  propertyId: string;

  @IsString()
  roomNumber: string;

  @IsOptional()
  @IsString()
  floor?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  bedrooms?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  bathrooms?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sizeSqm?: number;

  @IsOptional()
  @IsBoolean()
  isFurnished?: boolean;

  @IsNumber()
  @Min(0)
  monthlyRent: number;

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
}
```

Create file: `backend/src/rooms/dto/update-room.dto.ts`

```typescript
import {
  IsString,
  IsOptional,
  IsBoolean,
  IsNumber,
  IsInt,
  IsArray,
  IsDateString,
  Min,
} from 'class-validator';

export class UpdateRoomDto {
  @IsOptional()
  @IsString()
  roomNumber?: string;

  @IsOptional()
  @IsString()
  floor?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  bedrooms?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  bathrooms?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  sizeSqm?: number;

  @IsOptional()
  @IsBoolean()
  isFurnished?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  monthlyRent?: number;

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
  @IsBoolean()
  readyToRent?: boolean;

  @IsOptional()
  @IsDateString()
  advertisedUntil?: string;
}
```

Create file: `backend/src/rooms/dto/room-query.dto.ts`

```typescript
import { IsOptional, IsString, IsInt, Min, IsBoolean, IsEnum } from 'class-validator';
import { Type, Transform } from 'class-transformer';

export enum RoomStatus {
  ALL = 'all',
  VACANT = 'vacant',
  OCCUPIED = 'occupied',
  EXPIRING_SOON = 'expiring_soon',
  READY_TO_RENT = 'ready_to_rent',
}

export class RoomQueryDto {
  @IsOptional()
  @IsString()
  propertyId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(RoomStatus)
  status?: RoomStatus;

  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  readyToRent?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number = 50;
}
```

Create file: `backend/src/rooms/dto/index.ts`

```typescript
export * from './create-room.dto';
export * from './update-room.dto';
export * from './room-query.dto';
```

### Step 3: Create rooms service

Create file: `backend/src/rooms/rooms.service.ts`

```typescript
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';
import { CreateRoomDto, UpdateRoomDto, RoomQueryDto, RoomStatus } from './dto';

// Status thresholds in days (matching existing KUB Weija logic)
const STATUS_THRESHOLDS = {
  SAFE: 90, // > 3 months
  ATTENTION: 60, // > 2 months
  WARNING: 30, // > 1 month
  CRITICAL: 0, // <= 1 month
};

@Injectable()
export class RoomsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Create a new room
   */
  async create(dto: CreateRoomDto, userId: string) {
    // Verify property access
    const property = await this.verifyPropertyAccess(dto.propertyId, userId);

    // Check for duplicate room number
    const existing = await this.prisma.room.findFirst({
      where: {
        propertyId: dto.propertyId,
        roomNumber: dto.roomNumber,
        deletedAt: null,
      },
    });

    if (existing) {
      throw new ConflictException('Room number already exists in this property');
    }

    const room = await this.prisma.room.create({
      data: {
        propertyId: dto.propertyId,
        roomNumber: dto.roomNumber,
        floor: dto.floor,
        bedrooms: dto.bedrooms ?? 1,
        bathrooms: dto.bathrooms ?? 1,
        sizeSqm: dto.sizeSqm,
        isFurnished: dto.isFurnished ?? false,
        monthlyRent: dto.monthlyRent,
        description: dto.description,
        amenities: dto.amenities ?? [],
        images: dto.images ?? [],
      },
    });

    return this.enrichRoom(room);
  }

  /**
   * Find all rooms
   */
  async findAll(query: RoomQueryDto, userId: string) {
    const { propertyId, search, status, readyToRent, page = 1, limit = 50 } = query;
    const skip = (page - 1) * limit;

    // Get accessible property IDs
    const accessiblePropertyIds = await this.getAccessiblePropertyIds(userId);

    if (propertyId && !accessiblePropertyIds.includes(propertyId)) {
      throw new ForbiddenException('Access denied to this property');
    }

    const propertyIds = propertyId ? [propertyId] : accessiblePropertyIds;

    // Build where clause
    const where: any = {
      propertyId: { in: propertyIds },
      deletedAt: null,
    };

    if (search) {
      where.OR = [
        { roomNumber: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (readyToRent !== undefined) {
      where.readyToRent = readyToRent;
    }

    // Get rooms
    const [rooms, total] = await Promise.all([
      this.prisma.room.findMany({
        where,
        skip,
        take: limit,
        orderBy: { roomNumber: 'asc' },
        include: {
          property: { select: { id: true, name: true, organizationId: true } },
          tenancies: {
            where: { status: 'ACTIVE' },
            include: {
              tenant: { select: { id: true, fullName: true, email: true } },
            },
            take: 1,
          },
        },
      }),
      this.prisma.room.count({ where }),
    ]);

    // Enrich with computed fields and filter by status
    let enrichedRooms = rooms.map((room) => this.enrichRoom(room));

    if (status && status !== RoomStatus.ALL) {
      enrichedRooms = enrichedRooms.filter((room) => {
        switch (status) {
          case RoomStatus.VACANT:
            return !room.currentTenancy;
          case RoomStatus.OCCUPIED:
            return !!room.currentTenancy;
          case RoomStatus.EXPIRING_SOON:
            return room.tenancyStatus === 'Warning' || room.tenancyStatus === 'Critical';
          case RoomStatus.READY_TO_RENT:
            return room.readyToRent;
          default:
            return true;
        }
      });
    }

    return {
      rooms: enrichedRooms,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single room with details
   */
  async findOne(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: {
        property: {
          select: {
            id: true,
            name: true,
            organizationId: true,
            organization: { select: { currency: true } },
          },
        },
        tenancies: {
          orderBy: { startDate: 'desc' },
          include: {
            tenant: { select: { id: true, fullName: true, email: true, phone: true } },
            documents: true,
          },
        },
        tickets: {
          where: { status: { not: 'DONE' } },
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    // Verify access
    await this.verifyPropertyAccess(room.propertyId, userId);

    return this.enrichRoom(room);
  }

  /**
   * Update room
   */
  async update(roomId: string, dto: UpdateRoomDto, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId);

    // Check for duplicate room number if changing
    if (dto.roomNumber && dto.roomNumber !== room.roomNumber) {
      const existing = await this.prisma.room.findFirst({
        where: {
          propertyId: room.propertyId,
          roomNumber: dto.roomNumber,
          deletedAt: null,
          id: { not: roomId },
        },
      });

      if (existing) {
        throw new ConflictException('Room number already exists in this property');
      }
    }

    const updated = await this.prisma.room.update({
      where: { id: roomId },
      data: dto,
      include: {
        property: { select: { id: true, name: true } },
        tenancies: {
          where: { status: 'ACTIVE' },
          take: 1,
        },
      },
    });

    return this.enrichRoom(updated);
  }

  /**
   * Soft delete room
   */
  async delete(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: { tenancies: { where: { status: 'ACTIVE' } } },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId, true);

    // Check for active tenancies
    if (room.tenancies.length > 0) {
      throw new ConflictException('Cannot delete room with active tenancy');
    }

    await this.prisma.room.update({
      where: { id: roomId },
      data: { deletedAt: new Date() },
    });

    return { message: 'Room deleted successfully' };
  }

  /**
   * Export rooms as CSV
   */
  async exportCsv(propertyId: string, userId: string) {
    await this.verifyPropertyAccess(propertyId, userId);

    const rooms = await this.prisma.room.findMany({
      where: { propertyId, deletedAt: null },
      include: {
        tenancies: {
          where: { status: 'ACTIVE' },
          include: { tenant: true },
        },
      },
      orderBy: { roomNumber: 'asc' },
    });

    const enrichedRooms = rooms.map((room) => this.enrichRoom(room));

    // Build CSV
    const headers = [
      'Room No',
      'Tenant Name',
      'Start Date',
      'End Date',
      'Days Remaining',
      'Status',
      'Monthly Rent',
      'Total Due',
      'Total Paid',
      'Balance',
      'Phone',
      'Email',
    ];

    const rows = enrichedRooms.map((room) => {
      const tenancy = room.currentTenancy;
      return [
        room.roomNumber,
        tenancy?.tenant?.fullName || '',
        tenancy?.startDate ? new Date(tenancy.startDate).toISOString().split('T')[0] : '',
        tenancy?.endDate ? new Date(tenancy.endDate).toISOString().split('T')[0] : '',
        room.daysRemaining?.toString() || '',
        room.tenancyStatus,
        room.monthlyRent.toString(),
        tenancy?.totalDue?.toString() || '0',
        tenancy?.totalPaid?.toString() || '0',
        room.balance?.toString() || '0',
        tenancy?.telNumber || tenancy?.tenant?.phone || '',
        tenancy?.tenantEmail || tenancy?.tenant?.email || '',
      ];
    });

    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${cell}"`).join(','))
      .join('\n');

    return csv;
  }

  /**
   * Get room history (tenancies)
   */
  async getHistory(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
    });

    if (!room) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId);

    const tenancies = await this.prisma.tenancy.findMany({
      where: { roomId },
      orderBy: { startDate: 'desc' },
      include: {
        tenant: { select: { id: true, fullName: true, email: true } },
      },
    });

    return tenancies;
  }

  /**
   * Enrich room with computed fields
   */
  private enrichRoom(room: any) {
    const currentTenancy = room.tenancies?.find((t: any) => t.status === 'ACTIVE');

    let daysRemaining: number | null = null;
    let tenancyStatus = 'Vacant';
    let statusColor = '#808080';

    if (currentTenancy?.endDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const endDate = new Date(currentTenancy.endDate);
      endDate.setHours(0, 0, 0, 0);

      daysRemaining = Math.ceil(
        (endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
      );

      if (daysRemaining > STATUS_THRESHOLDS.SAFE) {
        tenancyStatus = 'Safe';
        statusColor = '#4CAF50';
      } else if (daysRemaining > STATUS_THRESHOLDS.ATTENTION) {
        tenancyStatus = 'Attention';
        statusColor = '#FFC107';
      } else if (daysRemaining > STATUS_THRESHOLDS.WARNING) {
        tenancyStatus = 'Warning';
        statusColor = '#FF9800';
      } else {
        tenancyStatus = 'Critical';
        statusColor = '#F44336';
      }
    }

    const balance = currentTenancy
      ? Number(currentTenancy.totalDue) - Number(currentTenancy.totalPaid)
      : 0;

    return {
      ...room,
      currentTenancy,
      daysRemaining,
      tenancyStatus,
      statusColor,
      balance,
      isVacant: !currentTenancy,
    };
  }

  /**
   * Verify property access
   */
  private async verifyPropertyAccess(
    propertyId: string,
    userId: string,
    ownerOnly = false,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      return this.prisma.property.findUnique({ where: { id: propertyId } });
    }

    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundException('Property not found');
    }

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

    if (ownerOnly && membership.role !== Role.PROPERTY_OWNER) {
      throw new ForbiddenException('Only property owners can perform this action');
    }

    if (membership.role === Role.PROPERTY_MANAGER) {
      const assignment = await this.prisma.propertyManager.findFirst({
        where: { propertyId, userId },
      });

      if (!assignment) {
        throw new ForbiddenException('You are not assigned to this property');
      }
    }

    return property;
  }

  /**
   * Get property IDs user can access
   */
  private async getAccessiblePropertyIds(userId: string): Promise<string[]> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (user?.isSuperAdmin) {
      const properties = await this.prisma.property.findMany({
        where: { deletedAt: null },
        select: { id: true },
      });
      return properties.map((p) => p.id);
    }

    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId },
    });

    const ownerOrgIds = memberships
      .filter((m) => m.role === Role.PROPERTY_OWNER)
      .map((m) => m.organizationId);

    const managerAssignments = await this.prisma.propertyManager.findMany({
      where: { userId },
      select: { propertyId: true },
    });

    const ownerProperties = await this.prisma.property.findMany({
      where: { organizationId: { in: ownerOrgIds }, deletedAt: null },
      select: { id: true },
    });

    const propertyIds = new Set([
      ...ownerProperties.map((p) => p.id),
      ...managerAssignments.map((a) => a.propertyId),
    ]);

    return Array.from(propertyIds);
  }
}
```

### Step 4: Create rooms controller

Create file: `backend/src/rooms/rooms.controller.ts`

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
  Res,
  ParseUUIDPipe,
} from '@nestjs/common';
import { Response } from 'express';
import { RoomsService } from './rooms.service';
import { CreateRoomDto, UpdateRoomDto, RoomQueryDto } from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('rooms')
export class RoomsController {
  constructor(private roomsService: RoomsService) {}

  @Post()
  async create(@Body() dto: CreateRoomDto, @CurrentUser('id') userId: string) {
    return this.roomsService.create(dto, userId);
  }

  @Get()
  async findAll(@Query() query: RoomQueryDto, @CurrentUser('id') userId: string) {
    return this.roomsService.findAll(query, userId);
  }

  @Get('export')
  async exportCsv(
    @Query('propertyId', ParseUUIDPipe) propertyId: string,
    @CurrentUser('id') userId: string,
    @Res() res: Response,
  ) {
    const csv = await this.roomsService.exportCsv(propertyId, userId);
    const filename = `rooms_${new Date().toISOString().split('T')[0]}.csv`;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.roomsService.findOne(id, userId);
  }

  @Get(':id/history')
  async getHistory(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.roomsService.getHistory(id, userId);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoomDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.roomsService.update(id, dto, userId);
  }

  @Delete(':id')
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.roomsService.delete(id, userId);
  }
}
```

### Step 5: Create rooms module

Create file: `backend/src/rooms/rooms.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

@Module({
  controllers: [RoomsController],
  providers: [RoomsService],
  exports: [RoomsService],
})
export class RoomsModule {}
```

Create file: `backend/src/rooms/index.ts`

```typescript
export * from './rooms.module';
export * from './rooms.service';
```

### Step 6: Update app.module.ts

Add RoomsModule to imports.

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/rooms` | Owner/Manager | Create room |
| GET | `/api/rooms` | Member | List rooms |
| GET | `/api/rooms/export` | Member | Export CSV |
| GET | `/api/rooms/:id` | Member | Get room |
| GET | `/api/rooms/:id/history` | Member | Get room history |
| PUT | `/api/rooms/:id` | Owner/Manager | Update room |
| DELETE | `/api/rooms/:id` | Owner | Delete room |

---

## Acceptance Criteria

- [ ] Rooms can be created with property assignment
- [ ] Status computed from tenancy end date
- [ ] CSV export matches existing format
- [ ] Soft delete prevents deletion with active tenancy
- [ ] Manager column visibility respected (future)

---

## Next Work Unit

Proceed to **WU-010: Data Migration from Existing DB**
