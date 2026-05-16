import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import {
  Role,
  TicketStatus,
  TicketPriority,
  Prisma,
  TenancyStatus,
} from '@prisma/client';
import { CreateTicketDto, UpdateTicketDto, TicketQueryDto, CreateCommentDto } from './dto';
import { NotificationsService } from '../notifications';
import { TicketRealtimeService } from './ticket-realtime.service';

type RoomForTicketAccess = {
  id: string;
  propertyId: string;
  deletedAt: Date | null;
  property: { organizationId: string };
};

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private ticketRealtime: TicketRealtimeService,
  ) {}

  async create(dto: CreateTicketDto, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: dto.roomId },
      include: {
        property: true,
        tenancies: {
          where: { tenantId: userId, status: TenancyStatus.ACTIVE },
        },
      },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyTicketRoomAccess(room, userId, 'create');

    const tenancy = room.tenancies[0];

    const ticket = await this.prisma.ticket.create({
      data: {
        roomId: dto.roomId,
        tenancyId: tenancy?.id ?? null,
        createdById: userId,
        title: dto.title,
        description: dto.description,
        priority: dto.priority ?? TicketPriority.MEDIUM,
        status: TicketStatus.NEW,
        attachments: dto.attachments ?? [],
      },
      include: {
        room: {
          select: {
            roomNumber: true,
            property: { select: { id: true, name: true, organizationId: true } },
          },
        },
        createdBy: { select: { id: true, fullName: true, email: true } },
        _count: { select: { comments: true } },
      },
    });

    const creator = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true, email: true },
    });
    const createdByLabel =
      creator?.fullName?.trim() || creator?.email || 'Someone';

    void this.notificationsService
      .notifyTicketCreated({
        ticket: {
          id: ticket.id,
          title: ticket.title,
          description: ticket.description,
          room: {
            roomNumber: ticket.room.roomNumber,
            property: ticket.room.property,
          },
        },
        createdById: userId,
        createdByLabel,
        roomId: dto.roomId,
        propertyId: room.propertyId,
      })
      .catch((err) => this.logger.error(err));

    this.ticketRealtime.emitPropertyTicketBoardChanged(room.propertyId);

    return ticket;
  }

  async findAll(query: TicketQueryDto, userId: string) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const skip = (page - 1) * limit;

    const accessibleRoomIds = await this.getAccessibleRoomIds(userId, query.propertyId);

    if (accessibleRoomIds.length === 0) {
      return {
        tickets: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    let roomIds = accessibleRoomIds;
    if (query.organizationId) {
      const inOrg = await this.prisma.room.findMany({
        where: {
          id: { in: accessibleRoomIds },
          deletedAt: null,
          property: { organizationId: query.organizationId, deletedAt: null },
        },
        select: { id: true },
      });
      roomIds = inOrg.map((r) => r.id);
    }

    if (roomIds.length === 0) {
      return {
        tickets: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    const where: Prisma.TicketWhereInput = {
      roomId: { in: roomIds },
    };

    if (query.excludeDone) {
      where.status = { not: TicketStatus.DONE };
    }

    if (query.roomId) {
      if (!roomIds.includes(query.roomId)) {
        throw new ForbiddenException('Access denied');
      }
      where.roomId = query.roomId;
    }

    if (query.status) {
      where.status = query.status;
    }

    if (query.priority) {
      where.priority = query.priority;
    }

    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [tickets, total] = await Promise.all([
      this.prisma.ticket.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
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
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  async findAllGrouped(propertyId: string, userId: string) {
    const accessibleRoomIds = await this.getAccessibleRoomIds(userId, propertyId);

    if (accessibleRoomIds.length === 0) {
      return {
        NEW: [],
        IN_PROGRESS: [],
        BLOCKED: [],
        IN_REVIEW: [],
        DONE: [],
      };
    }

    const tickets = await this.prisma.ticket.findMany({
      where: { roomId: { in: accessibleRoomIds } },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
      include: {
        room: { select: { roomNumber: true } },
        createdBy: { select: { id: true, fullName: true } },
        tenancy: {
          select: { tenant: { select: { fullName: true } } },
        },
        _count: { select: { comments: true } },
      },
    });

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

  async findOne(ticketId: string, userId: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: {
        room: {
          select: {
            id: true,
            roomNumber: true,
            propertyId: true,
            deletedAt: true,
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

    if (!ticket || ticket.room.deletedAt) {
      throw new NotFoundException('Ticket not found');
    }

    await this.verifyTicketRoomAccess(
      {
        id: ticket.room.id,
        propertyId: ticket.room.propertyId,
        deletedAt: ticket.room.deletedAt,
        property: { organizationId: ticket.room.property.organizationId },
      },
      userId,
      'view',
    );

    return ticket;
  }

  async update(ticketId: string, dto: UpdateTicketDto, userId: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { room: { include: { property: true } } },
    });

    if (!ticket || ticket.room.deletedAt) {
      throw new NotFoundException('Ticket not found');
    }

    await this.verifyTicketRoomAccess(ticket.room, userId, 'update');

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: ticket.room.property.organizationId,
          userId,
        },
      },
    });

    const isTenant = !user?.isSuperAdmin && membership?.role === Role.TENANT;

    if (isTenant) {
      if (ticket.createdById !== userId) {
        throw new ForbiddenException('You can only edit tickets you created');
      }
      if (dto.status !== undefined || dto.priority !== undefined) {
        throw new ForbiddenException('Tenants cannot change status or priority');
      }
    }

    const patch: Prisma.TicketUpdateInput = {};

    if (dto.title !== undefined) patch.title = dto.title;
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.attachments !== undefined) patch.attachments = dto.attachments;

    if (!isTenant) {
      if (dto.priority !== undefined) patch.priority = dto.priority;
      if (dto.status !== undefined) {
        patch.status = dto.status;
        if (dto.status === TicketStatus.DONE && ticket.status !== TicketStatus.DONE) {
          patch.resolvedAt = new Date();
        } else if (dto.status !== TicketStatus.DONE && ticket.status === TicketStatus.DONE) {
          patch.resolvedAt = null;
        }
      }
    }

    const updated = await this.prisma.ticket.update({
      where: { id: ticketId },
      data: patch,
      include: {
        room: {
          select: {
            roomNumber: true,
            property: { select: { name: true, id: true, organizationId: true } },
          },
        },
        createdBy: { select: { id: true, fullName: true, email: true } },
        _count: { select: { comments: true } },
      },
    });

    const attachmentsChanged =
      dto.attachments !== undefined &&
      JSON.stringify([...dto.attachments].sort()) !==
        JSON.stringify([...ticket.attachments].sort());

    const meaningful =
      (dto.status !== undefined && dto.status !== ticket.status) ||
      (dto.title !== undefined && dto.title !== ticket.title) ||
      (dto.description !== undefined && dto.description !== ticket.description) ||
      (dto.priority !== undefined && dto.priority !== ticket.priority) ||
      attachmentsChanged;

    if (meaningful) {
      const actor = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { fullName: true, email: true },
      });
      const updatedByLabel =
        actor?.fullName?.trim() || actor?.email || 'Someone';

      void this.notificationsService
        .notifyTicketUpdated({
          ticket: {
            id: updated.id,
            title: updated.title,
            status: updated.status,
            room: {
              roomNumber: updated.room.roomNumber,
              property: updated.room.property,
            },
          },
          updatedById: userId,
          updatedByLabel,
          roomId: updated.roomId,
          propertyId: ticket.room.propertyId,
        })
        .catch((err) => this.logger.error(err));
    }

    this.ticketRealtime.emitPropertyTicketBoardChanged(updated.room.property.id);

    return updated;
  }

  async updateStatus(ticketId: string, status: TicketStatus, userId: string) {
    return this.update(ticketId, { status }, userId);
  }

  async delete(ticketId: string, userId: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { room: { include: { property: true } } },
    });

    if (!ticket || ticket.room.deletedAt) {
      throw new NotFoundException('Ticket not found');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      this.ticketRealtime.emitPropertyTicketBoardChanged(ticket.room.propertyId);
      await this.prisma.ticket.delete({ where: { id: ticketId } });
      return { message: 'Ticket deleted successfully' };
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: ticket.room.property.organizationId,
          userId,
        },
      },
    });

    if (!membership || membership.role !== Role.PROPERTY_OWNER) {
      throw new ForbiddenException('Only property owners can delete tickets');
    }

    this.ticketRealtime.emitPropertyTicketBoardChanged(ticket.room.propertyId);

    await this.prisma.ticket.delete({
      where: { id: ticketId },
    });

    return { message: 'Ticket deleted successfully' };
  }

  async getMyTickets(userId: string) {
    const tickets = await this.prisma.ticket.findMany({
      where: {
        OR: [{ createdById: userId }, { tenancy: { tenantId: userId } }],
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

  async addComment(ticketId: string, dto: CreateCommentDto, userId: string) {
    const { room } = await this.getTicketWithRoomOrThrow(ticketId);
    await this.verifyTicketRoomAccess(room, userId, 'view');

    const created = await this.prisma.ticketComment.create({
      data: {
        ticketId,
        authorId: userId,
        body: dto.body,
        attachments: dto.attachments ?? [],
      },
      include: {
        author: { select: { id: true, fullName: true, avatarUrl: true } },
      },
    });

    this.ticketRealtime.emitPropertyTicketBoardChanged(room.propertyId);

    return created;
  }

  async getComments(ticketId: string, userId: string) {
    const { room } = await this.getTicketWithRoomOrThrow(ticketId);
    await this.verifyTicketRoomAccess(room, userId, 'view');

    return this.prisma.ticketComment.findMany({
      where: { ticketId },
      orderBy: { createdAt: 'asc' },
      include: {
        author: { select: { id: true, fullName: true, avatarUrl: true } },
      },
    });
  }

  async deleteComment(ticketId: string, commentId: string, userId: string) {
    const comment = await this.prisma.ticketComment.findUnique({
      where: { id: commentId },
      include: {
        ticket: { include: { room: { include: { property: true } } } },
      },
    });

    if (
      !comment ||
      comment.ticketId !== ticketId ||
      comment.ticket.room.deletedAt
    ) {
      throw new NotFoundException('Comment not found');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user?.isSuperAdmin && comment.authorId !== userId) {
      const membership = await this.prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: comment.ticket.room.property.organizationId,
            userId,
          },
        },
      });

      if (membership?.role !== Role.PROPERTY_OWNER) {
        throw new ForbiddenException('You cannot delete this comment');
      }
    }

    const propertyId = comment.ticket.room.propertyId;

    await this.prisma.ticketComment.delete({
      where: { id: commentId },
    });

    this.ticketRealtime.emitPropertyTicketBoardChanged(propertyId);

    return { message: 'Comment deleted successfully' };
  }

  async addAttachment(ticketId: string, fileUrl: string, userId: string) {
    const { ticket, room } = await this.getTicketWithRoomOrThrow(ticketId);
    await this.verifyTicketRoomAccess(room, userId, 'update');

    const updatedAttachments = [...ticket.attachments, fileUrl];

    const updated = await this.prisma.ticket.update({
      where: { id: ticketId },
      data: { attachments: updatedAttachments },
    });

    this.ticketRealtime.emitPropertyTicketBoardChanged(room.propertyId);

    return updated;
  }

  async removeAttachment(ticketId: string, fileUrl: string, userId: string) {
    const { ticket, room } = await this.getTicketWithRoomOrThrow(ticketId);
    await this.verifyTicketRoomAccess(room, userId, 'update');

    const updatedAttachments = ticket.attachments.filter((a) => a !== fileUrl);

    const updated = await this.prisma.ticket.update({
      where: { id: ticketId },
      data: { attachments: updatedAttachments },
    });

    this.ticketRealtime.emitPropertyTicketBoardChanged(room.propertyId);

    return updated;
  }

  private async getTicketWithRoomOrThrow(ticketId: string) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { room: { include: { property: true } } },
    });

    if (!ticket || ticket.room.deletedAt) {
      throw new NotFoundException('Ticket not found');
    }

    return { ticket, room: ticket.room };
  }

  private async getAccessibleRoomIds(
    userId: string,
    propertyId?: string,
  ): Promise<string[]> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (user?.isSuperAdmin) {
      const rooms = await this.prisma.room.findMany({
        where: propertyId
          ? { propertyId, deletedAt: null }
          : { deletedAt: null },
        select: { id: true },
      });
      return rooms.map((r) => r.id);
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

    const tenancies = await this.prisma.tenancy.findMany({
      where: { tenantId: userId, status: TenancyStatus.ACTIVE },
      select: { roomId: true },
    });

    if (
      ownerOrgIds.length === 0 &&
      managerAssignments.length === 0 &&
      tenancies.length === 0
    ) {
      return [];
    }

    const roomWhere: Prisma.RoomWhereInput = {
      deletedAt: null,
      OR: [
        { property: { organizationId: { in: ownerOrgIds }, deletedAt: null } },
        { propertyId: { in: managerAssignments.map((a) => a.propertyId) } },
        { id: { in: tenancies.map((t) => t.roomId) } },
      ],
    };

    if (propertyId) {
      roomWhere.propertyId = propertyId;
    }

    const rooms = await this.prisma.room.findMany({
      where: roomWhere,
      select: { id: true },
    });

    return rooms.map((r) => r.id);
  }

  private async verifyTicketRoomAccess(
    room: RoomForTicketAccess,
    userId: string,
    action: 'create' | 'view' | 'update' | 'delete' | 'status',
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      return;
    }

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

    if (membership.role === Role.TENANT) {
      const tenancy = await this.prisma.tenancy.findFirst({
        where: {
          roomId: room.id,
          tenantId: userId,
          status: TenancyStatus.ACTIVE,
        },
      });

      if (!tenancy) {
        throw new ForbiddenException('You do not have a tenancy in this room');
      }

      if (action === 'delete') {
        throw new ForbiddenException('Tenants cannot delete tickets');
      }

      if (action === 'status') {
        throw new ForbiddenException('Tenants cannot change ticket workflow status');
      }
    }

    if (membership.role === Role.PROPERTY_MANAGER) {
      const assignment = await this.prisma.propertyManager.findFirst({
        where: { propertyId: room.propertyId, userId },
      });

      if (!assignment) {
        throw new ForbiddenException('You are not assigned to this property');
      }

      if (action === 'delete') {
        throw new ForbiddenException('Only property owners can delete tickets');
      }
    }
  }
}
