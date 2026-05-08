# WU-018: Vacancies & Ready-to-Rent

## Objective
Create the vacancies module for managing rooms that are ready to rent and advertising them to real estate agents.

## Prerequisites
- WU-009 completed (Rooms module)
- WU-017 completed (Audit logging)

## Context
When a tenancy expires or a room becomes vacant, owners can mark it as "ready to rent" and optionally advertise it. This creates a vacancy listing that agents can bid on.

---

## Step-by-Step Instructions

### Step 1: Create vacancies module structure

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/vacancies/dto
```

### Step 2: Create vacancy DTOs

Create file: `backend/src/vacancies/dto/create-vacancy-ad.dto.ts`

```typescript
import {
  IsUUID,
  IsNumber,
  IsOptional,
  IsString,
  IsDateString,
  IsBoolean,
  IsArray,
  Min,
} from 'class-validator';

export class CreateVacancyAdDto {
  @IsUUID()
  roomId: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  askingRent?: number; // Override room's monthlyRent for ad

  @IsOptional()
  @IsNumber()
  @Min(0)
  agentCommission?: number; // Commission amount or percentage

  @IsOptional()
  @IsBoolean()
  isCommissionPercentage?: boolean; // true = percentage, false = fixed amount

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requirements?: string[]; // e.g., ["Government worker", "1-year minimum"]

  @IsOptional()
  @IsDateString()
  advertisedUntil?: string;

  @IsOptional()
  @IsBoolean()
  allowBidding?: boolean; // Allow agents to submit bids
}
```

Create file: `backend/src/vacancies/dto/update-vacancy-ad.dto.ts`

```typescript
import {
  IsNumber,
  IsOptional,
  IsString,
  IsDateString,
  IsBoolean,
  IsArray,
  IsEnum,
  Min,
} from 'class-validator';

export enum VacancyStatus {
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  FILLED = 'FILLED',
  EXPIRED = 'EXPIRED',
}

export class UpdateVacancyAdDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  askingRent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  agentCommission?: number;

  @IsOptional()
  @IsBoolean()
  isCommissionPercentage?: boolean;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requirements?: string[];

  @IsOptional()
  @IsDateString()
  advertisedUntil?: string;

  @IsOptional()
  @IsBoolean()
  allowBidding?: boolean;

  @IsOptional()
  @IsEnum(VacancyStatus)
  status?: VacancyStatus;
}
```

Create file: `backend/src/vacancies/dto/vacancy-query.dto.ts`

```typescript
import { IsOptional, IsString, IsInt, Min, IsNumber, IsBoolean } from 'class-validator';
import { Type, Transform } from 'class-transformer';

export class VacancyQueryDto {
  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minRent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  maxRent?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  bedrooms?: number;

  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  isFurnished?: boolean;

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

Create file: `backend/src/vacancies/dto/index.ts`

```typescript
export * from './create-vacancy-ad.dto';
export * from './update-vacancy-ad.dto';
export * from './vacancy-query.dto';
```

### Step 3: Create vacancies service

Create file: `backend/src/vacancies/vacancies.service.ts`

```typescript
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';
import {
  CreateVacancyAdDto,
  UpdateVacancyAdDto,
  VacancyQueryDto,
  VacancyStatus,
} from './dto';

@Injectable()
export class VacanciesService {
  constructor(private prisma: PrismaService) {}

  /**
   * Mark room as ready to rent
   */
  async markReadyToRent(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: {
        property: true,
        tenancies: { where: { status: 'ACTIVE' } },
      },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.property.organizationId, userId);

    if (room.tenancies.length > 0) {
      throw new BadRequestException('Room has an active tenancy');
    }

    const updated = await this.prisma.room.update({
      where: { id: roomId },
      data: { readyToRent: true },
    });

    return updated;
  }

  /**
   * Mark room as not ready to rent
   */
  async markNotReadyToRent(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: { property: true },
    });

    if (!room) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.property.organizationId, userId);

    // Remove any active ads
    await this.prisma.vacancyAd.updateMany({
      where: { roomId, status: 'ACTIVE' },
      data: { status: 'EXPIRED' },
    });

    const updated = await this.prisma.room.update({
      where: { id: roomId },
      data: { readyToRent: false, advertisedUntil: null },
    });

    return updated;
  }

  /**
   * Create vacancy advertisement
   */
  async createAd(dto: CreateVacancyAdDto, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: dto.roomId },
      include: {
        property: true,
        tenancies: { where: { status: 'ACTIVE' } },
      },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.property.organizationId, userId);

    if (room.tenancies.length > 0) {
      throw new BadRequestException('Room has an active tenancy');
    }

    // Check for existing active ad
    const existingAd = await this.prisma.vacancyAd.findFirst({
      where: { roomId: dto.roomId, status: 'ACTIVE' },
    });

    if (existingAd) {
      throw new ConflictException('Room already has an active advertisement');
    }

    // Calculate advertised until date
    const advertisedUntil = dto.advertisedUntil
      ? new Date(dto.advertisedUntil)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days default

    // Create ad
    const ad = await this.prisma.vacancyAd.create({
      data: {
        roomId: dto.roomId,
        createdById: userId,
        askingRent: dto.askingRent || room.monthlyRent,
        agentCommission: dto.agentCommission || 0,
        isCommissionPercentage: dto.isCommissionPercentage ?? false,
        description: dto.description,
        requirements: dto.requirements || [],
        advertisedUntil,
        allowBidding: dto.allowBidding ?? true,
        status: 'ACTIVE',
      },
      include: {
        room: {
          select: {
            roomNumber: true,
            property: { select: { name: true, city: true } },
          },
        },
      },
    });

    // Update room
    await this.prisma.room.update({
      where: { id: dto.roomId },
      data: {
        readyToRent: true,
        advertisedUntil,
      },
    });

    return ad;
  }

  /**
   * Update vacancy advertisement
   */
  async updateAd(adId: string, dto: UpdateVacancyAdDto, userId: string) {
    const ad = await this.prisma.vacancyAd.findUnique({
      where: { id: adId },
      include: { room: { include: { property: true } } },
    });

    if (!ad) {
      throw new NotFoundException('Advertisement not found');
    }

    await this.verifyPropertyAccess(ad.room.property.organizationId, userId);

    const updated = await this.prisma.vacancyAd.update({
      where: { id: adId },
      data: {
        ...dto,
        advertisedUntil: dto.advertisedUntil
          ? new Date(dto.advertisedUntil)
          : undefined,
      },
    });

    // Update room if status changed
    if (dto.status === VacancyStatus.FILLED || dto.status === VacancyStatus.EXPIRED) {
      await this.prisma.room.update({
        where: { id: ad.roomId },
        data: { readyToRent: false, advertisedUntil: null },
      });
    }

    return updated;
  }

  /**
   * Get vacancy ads for management
   */
  async findAllForManagement(organizationId: string, userId: string) {
    await this.verifyPropertyAccess(organizationId, userId);

    const ads = await this.prisma.vacancyAd.findMany({
      where: {
        room: { property: { organizationId } },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        room: {
          select: {
            roomNumber: true,
            monthlyRent: true,
            bedrooms: true,
            images: true,
            property: { select: { name: true, city: true } },
          },
        },
        _count: { select: { bids: true } },
      },
    });

    return ads;
  }

  /**
   * Get public vacancy listings (for agents)
   */
  async findPublicVacancies(query: VacancyQueryDto) {
    const { city, search, minRent, maxRent, bedrooms, isFurnished, page = 1, limit = 20 } = query;
    const skip = (page - 1) * limit;

    // Build where clause
    const where: any = {
      status: 'ACTIVE',
      advertisedUntil: { gt: new Date() },
      room: {
        deletedAt: null,
        tenancies: { none: { status: 'ACTIVE' } },
      },
    };

    if (city) {
      where.room.property = { city: { equals: city, mode: 'insensitive' } };
    }

    if (search) {
      where.OR = [
        { room: { property: { name: { contains: search, mode: 'insensitive' } } } },
        { room: { property: { city: { contains: search, mode: 'insensitive' } } } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (minRent !== undefined) {
      where.askingRent = { ...where.askingRent, gte: minRent };
    }

    if (maxRent !== undefined) {
      where.askingRent = { ...where.askingRent, lte: maxRent };
    }

    if (bedrooms !== undefined) {
      where.room.bedrooms = bedrooms;
    }

    if (isFurnished !== undefined) {
      where.room.isFurnished = isFurnished;
    }

    const [vacancies, total] = await Promise.all([
      this.prisma.vacancyAd.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          room: {
            select: {
              id: true,
              roomNumber: true,
              bedrooms: true,
              bathrooms: true,
              sizeSqm: true,
              isFurnished: true,
              amenities: true,
              images: true,
              property: {
                select: {
                  name: true,
                  address: true,
                  city: true,
                  images: true,
                  amenities: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.vacancyAd.count({ where }),
    ]);

    return {
      vacancies,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Get single vacancy (public)
   */
  async findOnePublic(adId: string) {
    const ad = await this.prisma.vacancyAd.findUnique({
      where: { id: adId },
      include: {
        room: {
          select: {
            id: true,
            roomNumber: true,
            bedrooms: true,
            bathrooms: true,
            sizeSqm: true,
            isFurnished: true,
            monthlyRent: true,
            amenities: true,
            images: true,
            description: true,
            property: {
              select: {
                name: true,
                address: true,
                city: true,
                country: true,
                images: true,
                amenities: true,
                description: true,
              },
            },
          },
        },
      },
    });

    if (!ad || ad.status !== 'ACTIVE') {
      throw new NotFoundException('Vacancy not found');
    }

    if (ad.advertisedUntil && ad.advertisedUntil < new Date()) {
      throw new NotFoundException('Vacancy has expired');
    }

    return ad;
  }

  /**
   * Get all rooms ready to rent for management
   */
  async findReadyToRentRooms(organizationId: string, userId: string) {
    await this.verifyPropertyAccess(organizationId, userId);

    const rooms = await this.prisma.room.findMany({
      where: {
        readyToRent: true,
        deletedAt: null,
        property: { organizationId },
      },
      include: {
        property: { select: { name: true, city: true } },
        vacancyAds: {
          where: { status: 'ACTIVE' },
          include: { _count: { select: { bids: true } } },
        },
      },
    });

    return rooms.map((room) => ({
      ...room,
      hasActiveAd: room.vacancyAds.length > 0,
      activeAd: room.vacancyAds[0] || null,
    }));
  }

  /**
   * Expire old ads (run via cron)
   */
  async expireOldAds() {
    const expired = await this.prisma.vacancyAd.updateMany({
      where: {
        status: 'ACTIVE',
        advertisedUntil: { lt: new Date() },
      },
      data: { status: 'EXPIRED' },
    });

    // Update rooms
    const expiredAds = await this.prisma.vacancyAd.findMany({
      where: { status: 'EXPIRED' },
      select: { roomId: true },
    });

    for (const ad of expiredAds) {
      await this.prisma.room.update({
        where: { id: ad.roomId },
        data: { advertisedUntil: null },
      });
    }

    return { expired: expired.count };
  }

  /**
   * Verify property access
   */
  private async verifyPropertyAccess(organizationId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) return;

    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });

    if (!membership) {
      throw new ForbiddenException('Not a member of this organization');
    }

    if (membership.role === Role.TENANT) {
      throw new ForbiddenException('Tenants cannot manage vacancies');
    }
  }
}
```

### Step 4: Create vacancies controller

Create file: `backend/src/vacancies/vacancies.controller.ts`

```typescript
import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { VacanciesService } from './vacancies.service';
import { CreateVacancyAdDto, UpdateVacancyAdDto, VacancyQueryDto } from './dto';
import { CurrentUser, Public } from '../common/decorators';

@Controller('vacancies')
export class VacanciesController {
  constructor(private vacanciesService: VacanciesService) {}

  // Management endpoints
  @Post('rooms/:roomId/ready')
  async markReadyToRent(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.markReadyToRent(roomId, userId);
  }

  @Post('rooms/:roomId/not-ready')
  async markNotReadyToRent(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.markNotReadyToRent(roomId, userId);
  }

  @Post('ads')
  async createAd(
    @Body() dto: CreateVacancyAdDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.createAd(dto, userId);
  }

  @Put('ads/:id')
  async updateAd(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVacancyAdDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.updateAd(id, dto, userId);
  }

  @Get('manage')
  async findAllForManagement(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.findAllForManagement(organizationId, userId);
  }

  @Get('ready-rooms')
  async findReadyToRentRooms(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.findReadyToRentRooms(organizationId, userId);
  }

  // Public endpoints (for agents)
  @Public()
  @Get('public')
  async findPublicVacancies(@Query() query: VacancyQueryDto) {
    return this.vacanciesService.findPublicVacancies(query);
  }

  @Public()
  @Get('public/:id')
  async findOnePublic(@Param('id', ParseUUIDPipe) id: string) {
    return this.vacanciesService.findOnePublic(id);
  }
}
```

### Step 5: Create vacancies module

Create file: `backend/src/vacancies/vacancies.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { VacanciesController } from './vacancies.controller';
import { VacanciesService } from './vacancies.service';

@Module({
  controllers: [VacanciesController],
  providers: [VacanciesService],
  exports: [VacanciesService],
})
export class VacanciesModule {}
```

Create file: `backend/src/vacancies/index.ts`

```typescript
export * from './vacancies.module';
export * from './vacancies.service';
```

### Step 6: Update app.module.ts

Add VacanciesModule to imports.

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/vacancies/rooms/:id/ready` | Owner/Mgr | Mark ready to rent |
| POST | `/api/vacancies/rooms/:id/not-ready` | Owner/Mgr | Mark not ready |
| POST | `/api/vacancies/ads` | Owner/Mgr | Create ad |
| PUT | `/api/vacancies/ads/:id` | Owner/Mgr | Update ad |
| GET | `/api/vacancies/manage` | Owner/Mgr | Management list |
| GET | `/api/vacancies/ready-rooms` | Owner/Mgr | Ready rooms |
| GET | `/api/vacancies/public` | Public | Public listings |
| GET | `/api/vacancies/public/:id` | Public | Single listing |

---

## Acceptance Criteria

- [ ] Rooms can be marked ready/not ready
- [ ] Vacancy ads created with commission info
- [ ] Public API hides sensitive data
- [ ] Ads expire automatically
- [ ] Filter by city, rent, bedrooms

---

## Next Work Unit

Proceed to **WU-019: Bidding System**
