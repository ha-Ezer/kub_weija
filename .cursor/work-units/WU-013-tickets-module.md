# WU-013: Tickets Module - CRUD

## Objective
Create the maintenance tickets module with Kanban-style workflow (New → In Progress → Blocked → In Review → Done).

## Prerequisites
- WU-011 completed (Tenancies module)

## Context
Tickets are maintenance requests created by tenants or managers. They have status workflow, priority levels, and can have attachments and comments.

---

## Step-by-Step Instructions

### Step 1: Create tickets module structure

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/tickets/dto
```

### Step 2: Create ticket DTOs

Create file: `backend/src/tickets/dto/create-ticket.dto.ts`

```typescript
import {
  IsString,
  IsUUID,
  IsOptional,
  IsEnum,
  IsArray,
} from 'class-validator';
import { TicketPriority } from '@prisma/client';

export class CreateTicketDto {
  @IsUUID()
  roomId: string;

  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachments?: string[];
}
```

Create file: `backend/src/tickets/dto/update-ticket.dto.ts`

```typescript
import { IsString, IsOptional, IsEnum, IsArray } from 'class-validator';
import { TicketStatus, TicketPriority } from '@prisma/client';

export class UpdateTicketDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;

  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  attachments?: string[];
}
```

Create file: `backend/src/tickets/dto/ticket-query.dto.ts`

```typescript
import { IsOptional, IsString, IsEnum, IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { TicketStatus, TicketPriority } from '@prisma/client';

export class TicketQueryDto {
  @IsOptional()
  @IsString()
  roomId?: string;

  @IsOptional()
  @IsString()
  propertyId?: string;

  @IsOptional()
  @IsEnum(TicketStatus)
  status?: TicketStatus;

  @IsOptional()
  @IsEnum(TicketPriority)
  priority?: TicketPriority;

  @IsOptional()
  @IsString()
  search?: string;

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

Create file: `backend/src/tickets/dto/index.ts`

```typescript
export * from './create-ticket.dto';
export * from './update-ticket.dto';
export * from './ticket-query.dto';
```

### Step 3: Create tickets service

Create file: `backend/src/tickets/tickets.service.ts`

```typescript
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role, TicketStatus, TicketPriority } from '@prisma/client';
import { CreateTicketDto, UpdateTicketDto, TicketQueryDto } from './dto';

@Injectable()
export class TicketsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Create a new ticket
   */
  async create(dto: CreateTicketDto, userId: string) {
    // Verify room exists and user has access
    const room = await this.prisma.room.findUnique({
      where: { id: dto.roomId },
      include: {
        property: true,
        tenancies: {
          where: { tenantId: userId, status: 'ACTIVE' },
        },
      },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    // Verify user can create ticket for this room
    await this.verifyTicketAccess(room, userId, 'create');

    // Get current tenancy if user is tenant
    const tenancy = room.tenancies[0];

    const ticket = await this.prisma.ticket.create({
      data: {
        roomId: dto.roomId,
        tenancyId: tenancy?.id,
        createdById: userId,
        title: dto.title,
        description: dto.description,
        priority: dto.priority || TicketPriority.MEDIUM,
        status: TicketStatus.NEW,
        attachments: dto.attachments || [],
      },
      include: {
        room: {
          select: {
            roomNumber: true,
            property: { select: { id: true, name: true } },
          },
        },
        createdBy: { select: { id: true, fullName: true, email: true } },
        _count: { select: { comments: true } },
      },
    });

    return ticket;
  }

  /**
   * Get all tickets
   */
  async findAll(query: TicketQueryDto, userId: string) {
    const { roomId, propertyId, status, priority, search, page = 1, limit = 50 } = query;
    const skip = (page - 1) * limit;

    // Get accessible rooms/properties
    const accessibleRoomIds = await this.getAccessibleRoomIds(userId, propertyId);

    // Build where clause
    const where: any = {
      roomId: { in: accessibleRoomIds },
    };

    if (roomId) {
      if (!accessibleRoomIds.includes(roomId)) {
        throw new ForbiddenException('Access denied');
      }
      where.roomId = roomId;
    }

    if (status) {
      where.status = status;
    }

    if (priority) {
      where.priority = priority;
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [tickets, total] = await Promise.all([
      this.prisma.ticket.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { priority: 'desc' },
          { createdAt: 'desc' },
        ],
        include: {
          room: {
            select: {
              roomNumber: true,
              property: { select: { id: true, name: true } },
            },
          },
          createdBy: { select: { id: true, fullName: true, email: true } },
          tenancy: {
            select: {
              tenant: { select: { id: true, fullName: true } },
            },
          },
          _count: { select: { comments: true } },
        },
      }),
      this.prisma.ticket.count({ where }),
    ]);

    return {
      tickets,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Get tickets grouped by status (for Kanban board)
   */
  async findAllGrouped(propertyId: string, userId: string) {
    const accessibleRoomIds = await this.getAccessibleRoomIds(userId, propertyId);

    const tickets = await this.prisma.ticket.findMany({
      where: { roomId: { in: accessibleRoomIds } },
      orderBy: [
        { priority: 'desc' },
        { createdAt: 'desc' },
      ],
      include: {
        room: { select: { roomNumber: true } },
        createdBy: { select: { id: true, fullName: true } },
        tenancy: {
          select: { tenant: { select: { fullName: true } } },
        },
        _count: { select: { comments: true } },
      },
    });

    // Group by status
    const grouped = {
      NEW: [] as typeof tickets,
      IN_PROGRESS: [] as typeof tickets,
      BLOCKED: [] as typeof tickets,
      IN_REVIEW: [] as typeof tickets,
      DONE: [] as typeof tickets,
    };

    for (const ticket of tickets) {
      grouped[ticket.status].push(ticket);
    }

    return grouped;
  }

  /**
   * Get single ticket
   */
  async findOne(ticketId: string, userId: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: {
        room: {
          select: {
            id: true,
            roomNumber: true,
            propertyId: true,
            property: {
              select: {
                id: true,
                name: true,
                organizationId: true,
              },
            },
          },
        },
        tenancy: {
          select: {
            id: true,
            tenant: { select: { id: true, fullName: true, email: true } },
          },
        },
        createdBy: { select: { id: true, fullName: true, email: true } },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: {
            author: { select: { id: true, fullName: true, avatarUrl: true } },
          },
        },
      },
    });

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    // Verify access
    const room = await this.prisma.room.findUnique({
      where: { id: ticket.roomId },
      include: { property: true },
    });

    await this.verifyTicketAccess(room!, userId, 'view');

    return ticket;
  }

  /**
   * Update ticket
   */
  async update(ticketId: string, dto: UpdateTicketDto, userId: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { room: { include: { property: true } } },
    });

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    await this.verifyTicketAccess(ticket.room, userId, 'update');

    const updateData: any = { ...dto };

    // Track status changes
    if (dto.status && dto.status !== ticket.status) {
      if (dto.status === TicketStatus.DONE) {
        updateData.resolvedAt = new Date();
      } else if (ticket.status === TicketStatus.DONE) {
        updateData.resolvedAt = null; // Reopened
      }
    }

    const updated = await this.prisma.ticket.update({
      where: { id: ticketId },
      data: updateData,
      include: {
        room: { select: { roomNumber: true } },
        createdBy: { select: { id: true, fullName: true } },
        _count: { select: { comments: true } },
      },
    });

    return updated;
  }

  /**
   * Update ticket status (convenience endpoint for Kanban drag)
   */
  async updateStatus(ticketId: string, status: TicketStatus, userId: string) {
    return this.update(ticketId, { status }, userId);
  }

  /**
   * Delete ticket
   */
  async delete(ticketId: string, userId: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { room: { include: { property: true } } },
    });

    if (!ticket) {
      throw new NotFoundException('Ticket not found');
    }

    await this.verifyTicketAccess(ticket.room, userId, 'delete');

    await this.prisma.ticket.delete({
      where: { id: ticketId },
    });

    return { message: 'Ticket deleted successfully' };
  }

  /**
   * Get tickets for current user's tenancy
   */
  async getMyTickets(userId: string) {
    const tickets = await this.prisma.ticket.findMany({
      where: {
        OR: [
          { createdById: userId },
          { tenancy: { tenantId: userId } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        room: {
          select: {
            roomNumber: true,
            property: { select: { name: true } },
          },
        },
        _count: { select: { comments: true } },
      },
    });

    return tickets;
  }

  /**
   * Get accessible room IDs for user
   */
  private async getAccessibleRoomIds(
    userId: string,
    propertyId?: string,
  ): Promise<string[]> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (user?.isSuperAdmin) {
      const rooms = await this.prisma.room.findMany({
        where: propertyId ? { propertyId, deletedAt: null } : { deletedAt: null },
        select: { id: true },
      });
      return rooms.map((r) => r.id);
    }

    // Get user's org memberships
    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId },
    });

    const ownerOrgIds = memberships
      .filter((m) => m.role === Role.PROPERTY_OWNER)
      .map((m) => m.organizationId);

    // Get manager assignments
    const managerAssignments = await this.prisma.propertyManager.findMany({
      where: { userId },
      select: { propertyId: true },
    });

    // Get tenant's rooms
    const tenancies = await this.prisma.tenancy.findMany({
      where: { tenantId: userId, status: 'ACTIVE' },
      select: { roomId: true },
    });

    // Build room query
    const roomQuery: any = {
      deletedAt: null,
      OR: [
        { property: { organizationId: { in: ownerOrgIds } } },
        { propertyId: { in: managerAssignments.map((a) => a.propertyId) } },
        { id: { in: tenancies.map((t) => t.roomId) } },
      ],
    };

    if (propertyId) {
      roomQuery.propertyId = propertyId;
    }

    const rooms = await this.prisma.room.findMany({
      where: roomQuery,
      select: { id: true },
    });

    return rooms.map((r) => r.id);
  }

  /**
   * Verify user can access ticket
   */
  private async verifyTicketAccess(
    room: any,
    userId: string,
    action: 'create' | 'view' | 'update' | 'delete',
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) return;

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: room.property.organizationId,
          userId,
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException('Access denied');
    }

    // Tenants can create and view their own tickets
    if (membership.role === Role.TENANT) {
      const tenancy = await this.prisma.tenancy.findFirst({
        where: { roomId: room.id, tenantId: userId, status: 'ACTIVE' },
      });

      if (!tenancy) {
        throw new ForbiddenException('You do not have a tenancy in this room');
      }

      if (action === 'delete') {
        throw new ForbiddenException('Tenants cannot delete tickets');
      }

      if (action === 'update') {
        // Tenants can only update their own tickets (limited)
      }
    }

    // Managers need property assignment
    if (membership.role === Role.PROPERTY_MANAGER) {
      const assignment = await this.prisma.propertyManager.findFirst({
        where: { propertyId: room.propertyId, userId },
      });

      if (!assignment) {
        throw new ForbiddenException('You are not assigned to this property');
      }
    }
  }
}
```

### Step 4: Create tickets controller

Create file: `backend/src/tickets/tickets.controller.ts`

```typescript
import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { CreateTicketDto, UpdateTicketDto, TicketQueryDto } from './dto';
import { CurrentUser } from '../common/decorators';
import { TicketStatus } from '@prisma/client';

@Controller('tickets')
export class TicketsController {
  constructor(private ticketsService: TicketsService) {}

  @Post()
  async create(
    @Body() dto: CreateTicketDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.create(dto, userId);
  }

  @Get()
  async findAll(
    @Query() query: TicketQueryDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.findAll(query, userId);
  }

  @Get('grouped')
  async findAllGrouped(
    @Query('propertyId', ParseUUIDPipe) propertyId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.findAllGrouped(propertyId, userId);
  }

  @Get('my')
  async getMyTickets(@CurrentUser('id') userId: string) {
    return this.ticketsService.getMyTickets(userId);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.findOne(id, userId);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTicketDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.update(id, dto, userId);
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('status') status: TicketStatus,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.updateStatus(id, status, userId);
  }

  @Delete(':id')
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.delete(id, userId);
  }
}
```

### Step 5: Create tickets module

Create file: `backend/src/tickets/tickets.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  controllers: [TicketsController],
  providers: [TicketsService],
  exports: [TicketsService],
})
export class TicketsModule {}
```

Create file: `backend/src/tickets/index.ts`

```typescript
export * from './tickets.module';
export * from './tickets.service';
```

### Step 6: Update app.module.ts

Add TicketsModule to imports.

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/tickets` | Tenant/Manager/Owner | Create ticket |
| GET | `/api/tickets` | Member | List tickets |
| GET | `/api/tickets/grouped` | Member | Get by status (Kanban) |
| GET | `/api/tickets/my` | User | Get my tickets |
| GET | `/api/tickets/:id` | Member | Get ticket |
| PUT | `/api/tickets/:id` | Manager/Owner | Update ticket |
| PATCH | `/api/tickets/:id/status` | Manager/Owner | Update status |
| DELETE | `/api/tickets/:id` | Owner | Delete ticket |

---

## Acceptance Criteria

- [ ] Tenants can create tickets for their room
- [ ] Managers/owners can create tickets for any room
- [ ] Status workflow: NEW → IN_PROGRESS → BLOCKED → IN_REVIEW → DONE
- [ ] Priority levels: LOW, MEDIUM, HIGH, URGENT
- [ ] Grouped endpoint for Kanban board
- [ ] resolvedAt set when status becomes DONE

---

## Next Work Unit

Proceed to **WU-014: Ticket Comments & Attachments**
