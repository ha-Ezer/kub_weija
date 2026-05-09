import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma';
import { AuditAction, Prisma, Role } from '@prisma/client';
import { AuditQueryDto } from './dto';

export type AuditLogEntry = {
  userId?: string | null;
  userEmail: string;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  organizationId?: string | null;
  previousState?: Prisma.InputJsonValue;
  newState?: Prisma.InputJsonValue;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
  userAgent?: string | null;
};

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async log(entry: AuditLogEntry) {
    return this.prisma.auditLog.create({
      data: {
        userId: entry.userId ?? undefined,
        userEmail: entry.userEmail,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? undefined,
        organizationId: entry.organizationId ?? undefined,
        previousState: entry.previousState,
        newState: entry.newState,
        metadata: entry.metadata,
        ipAddress: entry.ipAddress ?? undefined,
        userAgent: entry.userAgent ?? undefined,
      },
    });
  }

  async logAuth(
    action: AuditAction,
    userId: string | undefined,
    email: string,
    metadata?: Record<string, unknown>,
  ) {
    return this.log({
      userId: userId ?? undefined,
      userEmail: email,
      action,
      entityType: 'auth',
      entityId: userId ?? undefined,
      metadata: metadata as Prisma.InputJsonValue,
    });
  }

  async logCreate(
    userId: string,
    userEmail: string,
    entityType: string,
    entityId: string,
    newState: Prisma.InputJsonValue,
    organizationId?: string,
  ) {
    return this.log({
      userId,
      userEmail,
      action: AuditAction.CREATE,
      entityType,
      entityId,
      organizationId,
      newState,
    });
  }

  async logUpdate(
    userId: string,
    userEmail: string,
    entityType: string,
    entityId: string,
    previousState: Prisma.InputJsonValue,
    newState: Prisma.InputJsonValue,
    organizationId?: string,
  ) {
    return this.log({
      userId,
      userEmail,
      action: AuditAction.UPDATE,
      entityType,
      entityId,
      organizationId,
      previousState,
      newState,
    });
  }

  async logDelete(
    userId: string,
    userEmail: string,
    entityType: string,
    entityId: string,
    previousState: Prisma.InputJsonValue,
    organizationId?: string,
  ) {
    return this.log({
      userId,
      userEmail,
      action: AuditAction.DELETE,
      entityType,
      entityId,
      organizationId,
      previousState,
    });
  }

  async logPayment(
    userId: string,
    userEmail: string,
    tenancyId: string,
    amount: number,
    previousBalance: number,
    newBalance: number,
    organizationId?: string,
  ) {
    return this.log({
      userId,
      userEmail,
      action: AuditAction.PAYMENT,
      entityType: 'tenancy',
      entityId: tenancyId,
      organizationId,
      previousState: { balance: previousBalance } as Prisma.InputJsonValue,
      newState: { balance: newBalance, amount } as Prisma.InputJsonValue,
    });
  }

  async findAll(query: AuditQueryDto, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user?.isSuperAdmin) {
      if (!query.organizationId) {
        throw new ForbiddenException('organizationId is required');
      }
      const membership = await this.prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: query.organizationId,
            userId,
          },
        },
      });

      if (membership?.role !== Role.PROPERTY_OWNER) {
        throw new ForbiddenException('Only property owners can view audit logs');
      }
    }

    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const skip = (page - 1) * limit;

    const where: Prisma.AuditLogWhereInput = {};

    if (query.userId) {
      where.userId = query.userId;
    }

    if (query.userEmail) {
      where.userEmail = { contains: query.userEmail, mode: 'insensitive' };
    }

    if (query.action) {
      where.action = query.action;
    }

    if (query.entityType) {
      where.entityType = query.entityType;
    }

    if (query.entityId) {
      where.entityId = query.entityId;
    }

    if (query.organizationId) {
      where.organizationId = query.organizationId;
    }

    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) {
        where.createdAt.gte = new Date(query.startDate);
      }
      if (query.endDate) {
        where.createdAt.lte = new Date(query.endDate);
      }
    }

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true, email: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  async getEntityHistory(entityType: string, entityId: string, userId: string) {
    await this.verifyEntityAuditAccess(entityType, entityId, userId);

    return this.prisma.auditLog.findMany({
      where: { entityType, entityId },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, fullName: true } },
      },
    });
  }

  async exportCsv(query: AuditQueryDto, userId: string) {
    const { logs } = await this.findAll({ ...query, limit: 10000, page: 1 }, userId);

    const headers = [
      'Timestamp',
      'User',
      'Email',
      'Action',
      'Entity Type',
      'Entity ID',
      'Organization ID',
      'IP Address',
    ];

    const escape = (cell: string) => `"${cell.replace(/"/g, '""')}"`;

    const rows = logs.map((log) =>
      [
        log.createdAt.toISOString(),
        log.user?.fullName ?? '',
        log.userEmail ?? '',
        log.action,
        log.entityType,
        log.entityId ?? '',
        log.organizationId ?? '',
        log.ipAddress ?? '',
      ].map((c) => escape(String(c))),
    );

    return [headers.map(escape), ...rows].map((row) => row.join(',')).join('\n');
  }

  private async verifyEntityAuditAccess(
    entityType: string,
    entityId: string,
    userId: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      return;
    }

    let organizationId: string | null = null;

    if (entityType === 'property') {
      const p = await this.prisma.property.findUnique({
        where: { id: entityId },
        select: { organizationId: true },
      });
      organizationId = p?.organizationId ?? null;
    } else if (entityType === 'room') {
      const r = await this.prisma.room.findUnique({
        where: { id: entityId },
        include: { property: { select: { organizationId: true } } },
      });
      organizationId = r?.property.organizationId ?? null;
    } else if (entityType === 'tenancy') {
      const t = await this.prisma.tenancy.findUnique({
        where: { id: entityId },
        include: { room: { include: { property: { select: { organizationId: true } } } } },
      });
      organizationId = t?.room.property.organizationId ?? null;
    } else if (entityType === 'ticket') {
      const t = await this.prisma.ticket.findUnique({
        where: { id: entityId },
        include: { room: { include: { property: { select: { organizationId: true } } } } },
      });
      organizationId = t?.room.property.organizationId ?? null;
    } else if (entityType === 'organization') {
      organizationId = entityId;
    } else if (entityType === 'auth' || entityType === 'user') {
      throw new ForbiddenException('Entity history is not available for this type');
    }

    if (!organizationId) {
      throw new NotFoundException('Entity not found');
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
    });

    if (membership?.role !== Role.PROPERTY_OWNER) {
      throw new ForbiddenException('Only property owners can view entity audit history');
    }
  }
}
