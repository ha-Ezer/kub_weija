# WU-019: Bidding System

## Objective
Create the bidding system for real estate agents to bid on vacant room listings.

## Prerequisites
- WU-018 completed (Vacancies module)

## Context
Real estate agents can bid on vacancies to bring potential tenants. The bidding includes proposed rent, move-in date, and any special offers.

---

## Step-by-Step Instructions

### Step 1: Create bids module structure

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/bids/dto
```

### Step 2: Create bid DTOs

Create file: `backend/src/bids/dto/create-bid.dto.ts`

```typescript
import {
  IsUUID,
  IsNumber,
  IsOptional,
  IsString,
  IsDateString,
  Min,
} from 'class-validator';

export class CreateBidDto {
  @IsUUID()
  vacancyAdId: string;

  @IsNumber()
  @Min(0)
  proposedRent: number;

  @IsDateString()
  proposedMoveIn: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  proposedDeposit?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  proposedLeaseTerm?: number; // months

  @IsOptional()
  @IsString()
  tenantDescription?: string; // Brief about the prospective tenant

  @IsOptional()
  @IsString()
  notes?: string;
}
```

Create file: `backend/src/bids/dto/update-bid.dto.ts`

```typescript
import {
  IsNumber,
  IsOptional,
  IsString,
  IsDateString,
  IsEnum,
  Min,
} from 'class-validator';

export enum BidStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  WITHDRAWN = 'WITHDRAWN',
  EXPIRED = 'EXPIRED',
}

export class UpdateBidDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  proposedRent?: number;

  @IsOptional()
  @IsDateString()
  proposedMoveIn?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  proposedDeposit?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  proposedLeaseTerm?: number;

  @IsOptional()
  @IsString()
  tenantDescription?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsEnum(BidStatus)
  status?: BidStatus;
}
```

Create file: `backend/src/bids/dto/bid-query.dto.ts`

```typescript
import { IsOptional, IsEnum, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { BidStatus } from './update-bid.dto';

export class BidQueryDto {
  @IsOptional()
  @IsEnum(BidStatus)
  status?: BidStatus;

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

Create file: `backend/src/bids/dto/index.ts`

```typescript
export * from './create-bid.dto';
export * from './update-bid.dto';
export * from './bid-query.dto';
```

### Step 3: Create bids service

Create file: `backend/src/bids/bids.service.ts`

```typescript
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { NotificationsService, NotificationType, NotificationChannel } from '../notifications';
import { Role } from '@prisma/client';
import { CreateBidDto, UpdateBidDto, BidQueryDto, BidStatus } from './dto';

@Injectable()
export class BidsService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {}

  /**
   * Create a bid (agent only)
   */
  async create(dto: CreateBidDto, userId: string) {
    // Verify user is an agent
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    
    // Check if user has REAL_ESTATE_AGENT role in any org
    const agentMembership = await this.prisma.organizationMember.findFirst({
      where: { userId, role: Role.REAL_ESTATE_AGENT },
    });

    if (!agentMembership && !user?.isSuperAdmin) {
      throw new ForbiddenException('Only real estate agents can submit bids');
    }

    // Get vacancy ad
    const vacancyAd = await this.prisma.vacancyAd.findUnique({
      where: { id: dto.vacancyAdId },
      include: {
        room: { include: { property: true } },
      },
    });

    if (!vacancyAd) {
      throw new NotFoundException('Vacancy not found');
    }

    if (vacancyAd.status !== 'ACTIVE') {
      throw new BadRequestException('Vacancy is not active');
    }

    if (!vacancyAd.allowBidding) {
      throw new BadRequestException('This vacancy does not accept bids');
    }

    if (vacancyAd.advertisedUntil && vacancyAd.advertisedUntil < new Date()) {
      throw new BadRequestException('Vacancy has expired');
    }

    // Check for existing pending bid from same agent
    const existingBid = await this.prisma.bid.findFirst({
      where: {
        vacancyAdId: dto.vacancyAdId,
        agentId: userId,
        status: 'PENDING',
      },
    });

    if (existingBid) {
      throw new ConflictException('You already have a pending bid on this vacancy');
    }

    // Create bid
    const bid = await this.prisma.bid.create({
      data: {
        vacancyAdId: dto.vacancyAdId,
        agentId: userId,
        proposedRent: dto.proposedRent,
        proposedMoveIn: new Date(dto.proposedMoveIn),
        proposedDeposit: dto.proposedDeposit,
        proposedLeaseTerm: dto.proposedLeaseTerm,
        tenantDescription: dto.tenantDescription,
        notes: dto.notes,
        status: 'PENDING',
      },
      include: {
        agent: { select: { id: true, fullName: true, email: true } },
        vacancyAd: {
          select: {
            askingRent: true,
            room: { select: { roomNumber: true } },
          },
        },
      },
    });

    // Notify property owner
    await this.notificationsService.create({
      userId: vacancyAd.createdById,
      type: NotificationType.BID_RECEIVED,
      title: 'New Bid Received',
      message: `Agent ${user?.fullName} submitted a bid of ${bid.proposedRent} for ${vacancyAd.room.roomNumber}`,
      linkUrl: `/vacancies/ads/${vacancyAd.id}/bids`,
      channel: NotificationChannel.BOTH,
      metadata: { bidId: bid.id, vacancyAdId: vacancyAd.id },
    });

    return bid;
  }

  /**
   * Update bid (agent can update pending bids)
   */
  async update(bidId: string, dto: UpdateBidDto, userId: string) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
    });

    if (!bid) {
      throw new NotFoundException('Bid not found');
    }

    // Only agent who created bid can update
    if (bid.agentId !== userId) {
      throw new ForbiddenException('You can only update your own bids');
    }

    if (bid.status !== 'PENDING') {
      throw new BadRequestException('Can only update pending bids');
    }

    const updated = await this.prisma.bid.update({
      where: { id: bidId },
      data: {
        ...dto,
        proposedMoveIn: dto.proposedMoveIn
          ? new Date(dto.proposedMoveIn)
          : undefined,
      },
    });

    return updated;
  }

  /**
   * Withdraw bid (agent only)
   */
  async withdraw(bidId: string, userId: string) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
    });

    if (!bid) {
      throw new NotFoundException('Bid not found');
    }

    if (bid.agentId !== userId) {
      throw new ForbiddenException('You can only withdraw your own bids');
    }

    if (bid.status !== 'PENDING') {
      throw new BadRequestException('Can only withdraw pending bids');
    }

    const updated = await this.prisma.bid.update({
      where: { id: bidId },
      data: { status: 'WITHDRAWN' },
    });

    return updated;
  }

  /**
   * Accept bid (owner/manager)
   */
  async accept(bidId: string, userId: string) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
      include: {
        vacancyAd: {
          include: {
            room: { include: { property: true } },
          },
        },
        agent: true,
      },
    });

    if (!bid) {
      throw new NotFoundException('Bid not found');
    }

    await this.verifyAdOwner(bid.vacancyAd.room.property.organizationId, userId);

    if (bid.status !== 'PENDING') {
      throw new BadRequestException('Can only accept pending bids');
    }

    // Accept this bid
    const accepted = await this.prisma.bid.update({
      where: { id: bidId },
      data: {
        status: 'ACCEPTED',
        acceptedAt: new Date(),
        acceptedById: userId,
      },
    });

    // Reject all other pending bids for this vacancy
    await this.prisma.bid.updateMany({
      where: {
        vacancyAdId: bid.vacancyAdId,
        id: { not: bidId },
        status: 'PENDING',
      },
      data: { status: 'REJECTED' },
    });

    // Update vacancy ad status
    await this.prisma.vacancyAd.update({
      where: { id: bid.vacancyAdId },
      data: {
        status: 'FILLED',
        winningBidId: bidId,
      },
    });

    // Notify winning agent
    await this.notificationsService.create({
      userId: bid.agentId,
      type: NotificationType.BID_ACCEPTED,
      title: 'Bid Accepted!',
      message: `Your bid for ${bid.vacancyAd.room.roomNumber} has been accepted!`,
      linkUrl: `/agent/bids/${bidId}`,
      channel: NotificationChannel.BOTH,
      metadata: { bidId, vacancyAdId: bid.vacancyAdId },
    });

    return accepted;
  }

  /**
   * Reject bid (owner/manager)
   */
  async reject(bidId: string, userId: string, reason?: string) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
      include: {
        vacancyAd: {
          include: {
            room: { include: { property: true } },
          },
        },
      },
    });

    if (!bid) {
      throw new NotFoundException('Bid not found');
    }

    await this.verifyAdOwner(bid.vacancyAd.room.property.organizationId, userId);

    if (bid.status !== 'PENDING') {
      throw new BadRequestException('Can only reject pending bids');
    }

    const rejected = await this.prisma.bid.update({
      where: { id: bidId },
      data: {
        status: 'REJECTED',
        notes: reason ? `${bid.notes || ''}\n[Rejection reason]: ${reason}` : bid.notes,
      },
    });

    // Notify agent
    await this.notificationsService.create({
      userId: bid.agentId,
      type: NotificationType.BID_ACCEPTED, // Reuse type, adjust title
      title: 'Bid Update',
      message: `Your bid for ${bid.vacancyAd.room.roomNumber} was not accepted.`,
      linkUrl: `/agent/bids`,
      channel: NotificationChannel.IN_APP,
    });

    return rejected;
  }

  /**
   * Get bids for a vacancy (owner/manager)
   */
  async findAllForVacancy(vacancyAdId: string, userId: string, query: BidQueryDto) {
    const vacancyAd = await this.prisma.vacancyAd.findUnique({
      where: { id: vacancyAdId },
      include: { room: { include: { property: true } } },
    });

    if (!vacancyAd) {
      throw new NotFoundException('Vacancy not found');
    }

    await this.verifyAdOwner(vacancyAd.room.property.organizationId, userId);

    const { status, page = 1, limit = 20 } = query;
    const skip = (page - 1) * limit;

    const where: any = { vacancyAdId };
    if (status) {
      where.status = status;
    }

    const [bids, total] = await Promise.all([
      this.prisma.bid.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          agent: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              avatarUrl: true,
            },
          },
        },
      }),
      this.prisma.bid.count({ where }),
    ]);

    return {
      bids,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Get agent's bids
   */
  async findMyBids(userId: string, query: BidQueryDto) {
    const { status, page = 1, limit = 20 } = query;
    const skip = (page - 1) * limit;

    const where: any = { agentId: userId };
    if (status) {
      where.status = status;
    }

    const [bids, total] = await Promise.all([
      this.prisma.bid.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          vacancyAd: {
            select: {
              id: true,
              askingRent: true,
              agentCommission: true,
              isCommissionPercentage: true,
              status: true,
              room: {
                select: {
                  roomNumber: true,
                  bedrooms: true,
                  images: true,
                  property: { select: { name: true, city: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.bid.count({ where }),
    ]);

    return {
      bids,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Get single bid
   */
  async findOne(bidId: string, userId: string) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
      include: {
        agent: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
          },
        },
        vacancyAd: {
          include: {
            room: {
              select: {
                roomNumber: true,
                bedrooms: true,
                property: { select: { name: true, city: true, organizationId: true } },
              },
            },
          },
        },
        acceptedBy: { select: { fullName: true } },
      },
    });

    if (!bid) {
      throw new NotFoundException('Bid not found');
    }

    // Verify access (agent who created or property owner)
    if (bid.agentId !== userId) {
      await this.verifyAdOwner(bid.vacancyAd.room.property.organizationId, userId);
    }

    return bid;
  }

  /**
   * Verify user owns the vacancy ad
   */
  private async verifyAdOwner(organizationId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) return;

    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });

    if (!membership || membership.role === Role.TENANT || membership.role === Role.REAL_ESTATE_AGENT) {
      throw new ForbiddenException('Access denied');
    }
  }
}
```

### Step 4: Create bids controller

Create file: `backend/src/bids/bids.controller.ts`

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
import { BidsService } from './bids.service';
import { CreateBidDto, UpdateBidDto, BidQueryDto } from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('bids')
export class BidsController {
  constructor(private bidsService: BidsService) {}

  // Agent endpoints
  @Post()
  async create(@Body() dto: CreateBidDto, @CurrentUser('id') userId: string) {
    return this.bidsService.create(dto, userId);
  }

  @Get('my')
  async findMyBids(
    @CurrentUser('id') userId: string,
    @Query() query: BidQueryDto,
  ) {
    return this.bidsService.findMyBids(userId, query);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBidDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.bidsService.update(id, dto, userId);
  }

  @Post(':id/withdraw')
  async withdraw(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.bidsService.withdraw(id, userId);
  }

  // Owner/Manager endpoints
  @Get('vacancy/:vacancyAdId')
  async findAllForVacancy(
    @Param('vacancyAdId', ParseUUIDPipe) vacancyAdId: string,
    @CurrentUser('id') userId: string,
    @Query() query: BidQueryDto,
  ) {
    return this.bidsService.findAllForVacancy(vacancyAdId, userId, query);
  }

  @Post(':id/accept')
  async accept(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.bidsService.accept(id, userId);
  }

  @Post(':id/reject')
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Body('reason') reason?: string,
  ) {
    return this.bidsService.reject(id, userId, reason);
  }

  // Shared
  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.bidsService.findOne(id, userId);
  }
}
```

### Step 5: Create bids module

Create file: `backend/src/bids/bids.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { BidsController } from './bids.controller';
import { BidsService } from './bids.service';
import { NotificationsModule } from '../notifications';

@Module({
  imports: [NotificationsModule],
  controllers: [BidsController],
  providers: [BidsService],
  exports: [BidsService],
})
export class BidsModule {}
```

Create file: `backend/src/bids/index.ts`

```typescript
export * from './bids.module';
export * from './bids.service';
```

### Step 6: Update app.module.ts

Add BidsModule to imports.

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/bids` | Agent | Create bid |
| GET | `/api/bids/my` | Agent | My bids |
| PUT | `/api/bids/:id` | Agent | Update bid |
| POST | `/api/bids/:id/withdraw` | Agent | Withdraw bid |
| GET | `/api/bids/vacancy/:id` | Owner | Bids for vacancy |
| POST | `/api/bids/:id/accept` | Owner | Accept bid |
| POST | `/api/bids/:id/reject` | Owner | Reject bid |
| GET | `/api/bids/:id` | Agent/Owner | Get bid |

---

## Acceptance Criteria

- [ ] Only agents can create bids
- [ ] One pending bid per agent per vacancy
- [ ] Agents can update/withdraw pending bids
- [ ] Owners can accept/reject bids
- [ ] Accepting bid rejects other bids
- [ ] Notifications sent on bid events

---

## Next Work Unit

Proceed to **WU-020: Vacancy Ads & Winner Selection**
