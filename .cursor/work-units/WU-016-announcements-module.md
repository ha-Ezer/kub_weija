# WU-016: Announcements Module

## Objective
Create announcements feature for property owners/managers to broadcast messages to tenants.

## Prerequisites
- WU-015 completed (Notifications module)

## Context
Announcements are broadcast messages to all tenants of a property or organization. They can be scheduled and have read tracking.

---

## Step-by-Step Instructions

### Step 1: Create announcements module structure

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/announcements/dto
```

### Step 2: Create announcement DTOs

Create file: `backend/src/announcements/dto/create-announcement.dto.ts`

```typescript
import {
  IsString,
  IsOptional,
  IsUUID,
  IsDateString,
  IsEnum,
  IsArray,
} from 'class-validator';

export enum AnnouncementAudience {
  ORGANIZATION = 'ORGANIZATION',
  PROPERTY = 'PROPERTY',
}

export class CreateAnnouncementDto {
  @IsString()
  title: string;

  @IsString()
  content: string;

  @IsEnum(AnnouncementAudience)
  audience: AnnouncementAudience;

  @IsUUID()
  organizationId: string;

  @IsOptional()
  @IsUUID()
  propertyId?: string; // Required if audience is PROPERTY

  @IsOptional()
  @IsDateString()
  publishAt?: string; // If not set, publish immediately

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachments?: string[];
}
```

Create file: `backend/src/announcements/dto/update-announcement.dto.ts`

```typescript
import { IsString, IsOptional, IsDateString, IsArray } from 'class-validator';

export class UpdateAnnouncementDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  content?: string;

  @IsOptional()
  @IsDateString()
  publishAt?: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachments?: string[];
}
```

Create file: `backend/src/announcements/dto/index.ts`

```typescript
export * from './create-announcement.dto';
export * from './update-announcement.dto';
```

### Step 3: Create announcements service

Create file: `backend/src/announcements/announcements.service.ts`

```typescript
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { NotificationsService, NotificationType, NotificationChannel } from '../notifications';
import { Role } from '@prisma/client';
import { CreateAnnouncementDto, UpdateAnnouncementDto, AnnouncementAudience } from './dto';

@Injectable()
export class AnnouncementsService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {}

  /**
   * Create announcement
   */
  async create(dto: CreateAnnouncementDto, userId: string) {
    // Verify permission
    await this.verifyCreatePermission(dto.organizationId, dto.propertyId, userId);

    if (dto.audience === AnnouncementAudience.PROPERTY && !dto.propertyId) {
      throw new BadRequestException('Property ID required for property announcements');
    }

    const publishAt = dto.publishAt ? new Date(dto.publishAt) : new Date();
    const isPublished = publishAt <= new Date();

    const announcement = await this.prisma.announcement.create({
      data: {
        title: dto.title,
        content: dto.content,
        audience: dto.audience,
        organizationId: dto.organizationId,
        propertyId: dto.propertyId,
        authorId: userId,
        publishAt,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        attachments: dto.attachments || [],
        isPublished,
      },
      include: {
        author: { select: { id: true, fullName: true } },
        property: { select: { name: true } },
        organization: { select: { name: true } },
      },
    });

    // If published immediately, notify recipients
    if (isPublished) {
      await this.notifyRecipients(announcement);
    }

    return announcement;
  }

  /**
   * Get announcements for user
   */
  async findAllForUser(userId: string) {
    // Get user's memberships
    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId },
    });

    const orgIds = memberships.map((m) => m.organizationId);

    // Get tenant's rooms for property filtering
    const tenancies = await this.prisma.tenancy.findMany({
      where: { tenantId: userId, status: 'ACTIVE' },
      include: { room: true },
    });

    const propertyIds = tenancies.map((t) => t.room.propertyId);

    // Get published, non-expired announcements
    const announcements = await this.prisma.announcement.findMany({
      where: {
        isPublished: true,
        publishAt: { lte: new Date() },
        OR: [
          { expiresAt: null },
          { expiresAt: { gt: new Date() } },
        ],
        AND: {
          OR: [
            // Organization-wide announcements
            {
              audience: 'ORGANIZATION',
              organizationId: { in: orgIds },
            },
            // Property-specific announcements
            {
              audience: 'PROPERTY',
              propertyId: { in: propertyIds },
            },
          ],
        },
      },
      orderBy: { publishAt: 'desc' },
      include: {
        author: { select: { fullName: true } },
        property: { select: { name: true } },
        reads: {
          where: { userId },
          select: { readAt: true },
        },
      },
    });

    return announcements.map((a) => ({
      ...a,
      isRead: a.reads.length > 0,
      reads: undefined,
    }));
  }

  /**
   * Get announcements for management (drafts, scheduled, etc.)
   */
  async findAllForManagement(organizationId: string, userId: string) {
    await this.verifyManagementAccess(organizationId, userId);

    return this.prisma.announcement.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        author: { select: { fullName: true } },
        property: { select: { name: true } },
        _count: { select: { reads: true } },
      },
    });
  }

  /**
   * Get single announcement
   */
  async findOne(announcementId: string, userId: string) {
    const announcement = await this.prisma.announcement.findUnique({
      where: { id: announcementId },
      include: {
        author: { select: { fullName: true, avatarUrl: true } },
        property: { select: { name: true } },
        organization: { select: { name: true } },
        reads: {
          where: { userId },
          select: { readAt: true },
        },
      },
    });

    if (!announcement) {
      throw new NotFoundException('Announcement not found');
    }

    // Mark as read
    if (announcement.reads.length === 0) {
      await this.prisma.announcementRead.create({
        data: {
          announcementId,
          userId,
        },
      });
    }

    return {
      ...announcement,
      isRead: true,
      reads: undefined,
    };
  }

  /**
   * Update announcement
   */
  async update(announcementId: string, dto: UpdateAnnouncementDto, userId: string) {
    const announcement = await this.prisma.announcement.findUnique({
      where: { id: announcementId },
    });

    if (!announcement) {
      throw new NotFoundException('Announcement not found');
    }

    await this.verifyManagementAccess(announcement.organizationId, userId);

    const updated = await this.prisma.announcement.update({
      where: { id: announcementId },
      data: {
        ...dto,
        publishAt: dto.publishAt ? new Date(dto.publishAt) : undefined,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      },
    });

    return updated;
  }

  /**
   * Delete announcement
   */
  async delete(announcementId: string, userId: string) {
    const announcement = await this.prisma.announcement.findUnique({
      where: { id: announcementId },
    });

    if (!announcement) {
      throw new NotFoundException('Announcement not found');
    }

    await this.verifyManagementAccess(announcement.organizationId, userId);

    await this.prisma.announcement.delete({
      where: { id: announcementId },
    });

    return { message: 'Announcement deleted' };
  }

  /**
   * Publish scheduled announcements (called by cron)
   */
  async publishScheduled() {
    const toPublish = await this.prisma.announcement.findMany({
      where: {
        isPublished: false,
        publishAt: { lte: new Date() },
      },
    });

    for (const announcement of toPublish) {
      await this.prisma.announcement.update({
        where: { id: announcement.id },
        data: { isPublished: true },
      });

      await this.notifyRecipients(announcement);
    }

    return { published: toPublish.length };
  }

  /**
   * Notify recipients of new announcement
   */
  private async notifyRecipients(announcement: any) {
    // Get recipients based on audience
    let recipients: string[] = [];

    if (announcement.audience === 'ORGANIZATION') {
      const members = await this.prisma.organizationMember.findMany({
        where: {
          organizationId: announcement.organizationId,
          role: Role.TENANT,
        },
        select: { userId: true },
      });
      recipients = members.map((m) => m.userId);
    } else if (announcement.audience === 'PROPERTY' && announcement.propertyId) {
      const tenancies = await this.prisma.tenancy.findMany({
        where: {
          room: { propertyId: announcement.propertyId },
          status: 'ACTIVE',
        },
        select: { tenantId: true },
      });
      recipients = tenancies.map((t) => t.tenantId);
    }

    // Create notifications
    for (const userId of recipients) {
      await this.notificationsService.create({
        userId,
        type: NotificationType.ANNOUNCEMENT,
        title: 'New Announcement',
        message: announcement.title,
        linkUrl: `/announcements/${announcement.id}`,
        channel: NotificationChannel.BOTH,
        metadata: { announcementId: announcement.id },
      });
    }
  }

  /**
   * Verify create permission
   */
  private async verifyCreatePermission(
    organizationId: string,
    propertyId: string | undefined,
    userId: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) return;

    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });

    if (!membership) {
      throw new ForbiddenException('Not a member of this organization');
    }

    if (membership.role === Role.TENANT) {
      throw new ForbiddenException('Tenants cannot create announcements');
    }

    if (membership.role === Role.PROPERTY_MANAGER && propertyId) {
      const assignment = await this.prisma.propertyManager.findFirst({
        where: { propertyId, userId },
      });

      if (!assignment) {
        throw new ForbiddenException('Not assigned to this property');
      }
    }
  }

  /**
   * Verify management access
   */
  private async verifyManagementAccess(organizationId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) return;

    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });

    if (!membership || membership.role === Role.TENANT) {
      throw new ForbiddenException('Access denied');
    }
  }
}
```

### Step 4: Create announcements controller

Create file: `backend/src/announcements/announcements.controller.ts`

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
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('announcements')
export class AnnouncementsController {
  constructor(private announcementsService: AnnouncementsService) {}

  @Post()
  async create(
    @Body() dto: CreateAnnouncementDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.announcementsService.create(dto, userId);
  }

  @Get()
  async findAllForUser(@CurrentUser('id') userId: string) {
    return this.announcementsService.findAllForUser(userId);
  }

  @Get('manage')
  async findAllForManagement(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.announcementsService.findAllForManagement(organizationId, userId);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.announcementsService.findOne(id, userId);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAnnouncementDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.announcementsService.update(id, dto, userId);
  }

  @Delete(':id')
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.announcementsService.delete(id, userId);
  }
}
```

### Step 5: Create announcements module

Create file: `backend/src/announcements/announcements.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { AnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';
import { NotificationsModule } from '../notifications';

@Module({
  imports: [NotificationsModule],
  controllers: [AnnouncementsController],
  providers: [AnnouncementsService],
  exports: [AnnouncementsService],
})
export class AnnouncementsModule {}
```

Create file: `backend/src/announcements/index.ts`

```typescript
export * from './announcements.module';
export * from './announcements.service';
```

### Step 6: Update app.module.ts

Add AnnouncementsModule to imports.

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/announcements` | Owner/Manager | Create announcement |
| GET | `/api/announcements` | User | List for user |
| GET | `/api/announcements/manage` | Owner/Manager | Management list |
| GET | `/api/announcements/:id` | User | Get & mark read |
| PUT | `/api/announcements/:id` | Owner/Manager | Update |
| DELETE | `/api/announcements/:id` | Owner/Manager | Delete |

---

## Acceptance Criteria

- [ ] Announcements can target org or property
- [ ] Scheduled announcements work
- [ ] Read tracking works
- [ ] Notifications sent to recipients
- [ ] Expiring announcements hidden

---

## Next Work Unit

Proceed to **WU-017: Audit Logging**
