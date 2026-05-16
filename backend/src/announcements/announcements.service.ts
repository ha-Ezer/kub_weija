import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import {
  Role,
  TenancyStatus,
  Prisma,
  Announcement,
  PropertyAnnouncement,
} from '@prisma/client';
import { NotificationsService } from '../notifications';
import {
  CreateAnnouncementDto,
  UpdateAnnouncementDto,
  AnnouncementAudience,
} from './dto';

type AnnouncementWithProperties = Announcement & {
  properties: PropertyAnnouncement[];
};

@Injectable()
export class AnnouncementsService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {}

  async create(dto: CreateAnnouncementDto, userId: string) {
    await this.verifyCreatePermission(
      dto.organizationId,
      dto.audience === AnnouncementAudience.PROPERTY ? dto.propertyId : undefined,
      userId,
    );

    if (dto.audience === AnnouncementAudience.PROPERTY && !dto.propertyId) {
      throw new BadRequestException('Property ID required for property announcements');
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: dto.organizationId },
    });
    if (!org) {
      throw new NotFoundException('Organization not found');
    }

    if (dto.propertyId) {
      const property = await this.prisma.property.findFirst({
        where: {
          id: dto.propertyId,
          organizationId: dto.organizationId,
          deletedAt: null,
        },
      });
      if (!property) {
        throw new BadRequestException('Property not found in this organization');
      }
    }

    const publishAt = dto.publishAt ? new Date(dto.publishAt) : new Date();
    const now = new Date();
    const isPublished = publishAt <= now;

    const targetRoles =
      dto.targetRoles && dto.targetRoles.length > 0
        ? dto.targetRoles
        : [Role.TENANT];

    const announcement = await this.prisma.announcement.create({
      data: {
        organizationId: dto.organizationId,
        senderId: userId,
        subject: dto.title,
        body: dto.content,
        publishAt,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        attachments: dto.attachments ?? [],
        isPublished,
        targetRoles,
        ...(dto.audience === AnnouncementAudience.PROPERTY &&
          dto.propertyId && {
            properties: {
              create: { propertyId: dto.propertyId },
            },
          }),
      },
      include: {
        sender: { select: { id: true, fullName: true } },
        organization: { select: { name: true } },
        properties: { include: { property: { select: { name: true } } } },
      },
    });

    if (isPublished) {
      const full = await this.prisma.announcement.findUnique({
        where: { id: announcement.id },
        include: { properties: true },
      });
      if (full) {
        await this.notifyRecipients(full);
      }
    }

    return announcement;
  }

  async findAllForUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const now = new Date();

    const visibilityWhere: Prisma.AnnouncementWhereInput = {
      isPublished: true,
      publishAt: { lte: now },
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    };

    if (user?.isSuperAdmin) {
      const rows = await this.prisma.announcement.findMany({
        where: visibilityWhere,
        orderBy: { publishAt: 'desc' },
        include: {
          sender: { select: { fullName: true } },
          properties: { include: { property: { select: { name: true } } } },
          reads: {
            where: { userId },
            select: { readAt: true },
          },
        },
      });
      return this.mapAnnouncementsWithRead(rows);
    }

    const tenantMemberships = await this.prisma.organizationMember.findMany({
      where: { userId, role: Role.TENANT },
    });
    const tenantOrgIds = [...new Set(tenantMemberships.map((m) => m.organizationId))];

    const tenancies = await this.prisma.tenancy.findMany({
      where: { tenantId: userId, status: TenancyStatus.ACTIVE },
      include: { room: { select: { propertyId: true } } },
    });
    const tenantPropertyIds = [...new Set(tenancies.map((t) => t.room.propertyId))];

    const tenantRows =
      tenantOrgIds.length === 0
        ? []
        : await this.prisma.announcement.findMany({
            where: {
              ...visibilityWhere,
              AND: [
                {
                  OR: [{ targetRoles: { isEmpty: true } }, { targetRoles: { has: Role.TENANT } }],
                },
                {
                  OR: [
                    {
                      organizationId: { in: tenantOrgIds },
                      properties: { none: {} },
                    },
                    ...(tenantPropertyIds.length > 0
                      ? [
                          {
                            properties: {
                              some: { propertyId: { in: tenantPropertyIds } },
                            },
                          },
                        ]
                      : []),
                  ],
                },
              ],
            },
            orderBy: { publishAt: 'desc' },
            include: {
              sender: { select: { fullName: true } },
              properties: { include: { property: { select: { name: true } } } },
              reads: {
                where: { userId },
                select: { readAt: true },
              },
            },
          });

    const staffMemberships = await this.prisma.organizationMember.findMany({
      where: {
        userId,
        role: { in: [Role.PROPERTY_OWNER, Role.PROPERTY_MANAGER] },
      },
    });

    const managerAssignments = await this.prisma.propertyManager.findMany({
      where: { userId },
      select: { propertyId: true },
    });
    const managerPropertyIds = [...new Set(managerAssignments.map((a) => a.propertyId))];

    const staffOr: Prisma.AnnouncementWhereInput[] = [];
    for (const m of staffMemberships) {
      if (m.role === Role.PROPERTY_OWNER) {
        staffOr.push({
          organizationId: m.organizationId,
          targetRoles: { has: Role.PROPERTY_OWNER },
          OR: [{ properties: { none: {} } }, { properties: { some: { property: { organizationId: m.organizationId } } } }],
        });
      } else if (m.role === Role.PROPERTY_MANAGER && managerPropertyIds.length > 0) {
        staffOr.push({
          organizationId: m.organizationId,
          targetRoles: { has: Role.PROPERTY_MANAGER },
          OR: [
            { properties: { none: {} } },
            { properties: { some: { propertyId: { in: managerPropertyIds } } } },
          ],
        });
      }
    }

    const staffRows =
      staffOr.length === 0
        ? []
        : await this.prisma.announcement.findMany({
            where: {
              ...visibilityWhere,
              OR: staffOr,
            },
            orderBy: { publishAt: 'desc' },
            include: {
              sender: { select: { fullName: true } },
              properties: { include: { property: { select: { name: true } } } },
              reads: {
                where: { userId },
                select: { readAt: true },
              },
            },
          });

    const byId = new Map<string, (typeof tenantRows)[0]>();
    for (const r of tenantRows) {
      byId.set(r.id, r);
    }
    for (const r of staffRows) {
      if (!byId.has(r.id)) {
        byId.set(r.id, r);
      }
    }

    const merged = [...byId.values()].sort(
      (a, b) => new Date(b.publishAt).getTime() - new Date(a.publishAt).getTime(),
    );

    return this.mapAnnouncementsWithRead(merged);
  }

  async findAllForManagement(organizationId: string, userId: string) {
    await this.verifyManagementAccess(organizationId, userId);

    return this.prisma.announcement.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        sender: { select: { fullName: true } },
        properties: { include: { property: { select: { name: true } } } },
        _count: { select: { reads: true } },
      },
    });
  }

  async findOne(announcementId: string, userId: string) {
    const announcement = await this.prisma.announcement.findUnique({
      where: { id: announcementId },
      include: {
        sender: { select: { fullName: true, avatarUrl: true } },
        organization: { select: { name: true } },
        properties: { include: { property: { select: { name: true } } } },
        reads: {
          where: { userId },
          select: { readAt: true },
        },
      },
    });

    if (!announcement) {
      throw new NotFoundException('Announcement not found');
    }

    await this.assertCanViewAnnouncement(
      {
        organizationId: announcement.organizationId,
        isPublished: announcement.isPublished,
        publishAt: announcement.publishAt,
        expiresAt: announcement.expiresAt,
        targetRoles: announcement.targetRoles,
        properties: announcement.properties,
      },
      userId,
    );

    await this.prisma.announcementRead.upsert({
      where: {
        announcementId_userId: {
          announcementId,
          userId,
        },
      },
      update: {},
      create: { announcementId, userId },
    });

    const { reads, ...rest } = announcement;
    return {
      ...rest,
      isRead: true,
    };
  }

  async update(announcementId: string, dto: UpdateAnnouncementDto, userId: string) {
    const announcement = await this.prisma.announcement.findUnique({
      where: { id: announcementId },
      include: { properties: true },
    });

    if (!announcement) {
      throw new NotFoundException('Announcement not found');
    }

    await this.verifyManagementAccess(announcement.organizationId, userId);

    const nextPublishAt = dto.publishAt
      ? new Date(dto.publishAt)
      : announcement.publishAt;
    const nextIsPublished =
      dto.isPublished !== undefined ? dto.isPublished : announcement.isPublished;
    const now = new Date();
    const becomesLive =
      !announcement.isPublished && nextIsPublished && nextPublishAt <= now;

    const data: Prisma.AnnouncementUpdateInput = {};
    if (dto.title !== undefined) data.subject = dto.title;
    if (dto.content !== undefined) data.body = dto.content;
    if (dto.publishAt !== undefined) data.publishAt = new Date(dto.publishAt);
    if (dto.expiresAt !== undefined) {
      data.expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    }
    if (dto.attachments !== undefined) data.attachments = dto.attachments;
    if (dto.isPublished !== undefined) data.isPublished = dto.isPublished;

    const updated = await this.prisma.announcement.update({
      where: { id: announcementId },
      data,
      include: {
        sender: { select: { fullName: true } },
        properties: { include: { property: { select: { name: true } } } },
      },
    });

    if (becomesLive) {
      const full = await this.prisma.announcement.findUnique({
        where: { id: announcementId },
        include: { properties: true },
      });
      if (full) {
        await this.notifyRecipients(full);
      }
    }

    return updated;
  }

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

  async publishScheduled(triggeredByUserId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: triggeredByUserId },
    });
    if (!user?.isSuperAdmin) {
      throw new ForbiddenException('Only super admins can publish scheduled announcements');
    }

    const toPublish = await this.prisma.announcement.findMany({
      where: {
        isPublished: false,
        publishAt: { lte: new Date() },
      },
      include: { properties: true },
    });

    for (const row of toPublish) {
      await this.prisma.announcement.update({
        where: { id: row.id },
        data: { isPublished: true },
      });
      await this.notifyRecipients({ ...row, isPublished: true });
    }

    return { published: toPublish.length };
  }

  private mapAnnouncementsWithRead<
    T extends {
      reads: { readAt: Date }[];
    },
  >(rows: T[]) {
    return rows.map((a) => {
      const { reads, ...rest } = a;
      return {
        ...rest,
        isRead: reads.length > 0,
      };
    });
  }

  private async notifyRecipients(announcement: AnnouncementWithProperties) {
    const roles =
      announcement.targetRoles?.length > 0
        ? announcement.targetRoles
        : [Role.TENANT];

    let recipientIds: string[] = [];

    if (announcement.properties.length === 0) {
      const members = await this.prisma.organizationMember.findMany({
        where: {
          organizationId: announcement.organizationId,
          role: { in: roles },
        },
        select: { userId: true },
      });
      recipientIds = [...new Set(members.map((m) => m.userId))];
    } else {
      const propertyIds = announcement.properties.map((p) => p.propertyId);
      const sets: string[] = [];

      if (roles.includes(Role.TENANT)) {
        const tenancies = await this.prisma.tenancy.findMany({
          where: {
            status: TenancyStatus.ACTIVE,
            room: { propertyId: { in: propertyIds }, deletedAt: null },
          },
          select: { tenantId: true },
        });
        sets.push(...tenancies.map((t) => t.tenantId));
      }

      if (roles.includes(Role.PROPERTY_MANAGER)) {
        const pms = await this.prisma.propertyManager.findMany({
          where: { propertyId: { in: propertyIds } },
          select: { userId: true },
        });
        sets.push(...pms.map((p) => p.userId));
      }

      if (roles.includes(Role.PROPERTY_OWNER)) {
        const owners = await this.prisma.organizationMember.findMany({
          where: {
            organizationId: announcement.organizationId,
            role: Role.PROPERTY_OWNER,
          },
          select: { userId: true },
        });
        sets.push(...owners.map((o) => o.userId));
      }

      recipientIds = [...new Set(sets)];
    }

    for (const uid of recipientIds) {
      if (uid === announcement.senderId) {
        continue;
      }
      await this.notificationsService.notifyAnnouncementRecipient({
        userId: uid,
        subject: announcement.subject,
        bodySnippet: announcement.body,
        announcementId: announcement.id,
      });
    }
  }

  private async verifyCreatePermission(
    organizationId: string,
    propertyId: string | undefined,
    userId: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      return;
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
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
        throw new ForbiddenException('You are not assigned to this property');
      }
    }
  }

  private async verifyManagementAccess(organizationId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      return;
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
    });

    if (
      !membership ||
      membership.role === Role.TENANT ||
      (membership.role !== Role.PROPERTY_OWNER &&
        membership.role !== Role.PROPERTY_MANAGER)
    ) {
      throw new ForbiddenException('Access denied');
    }
  }

  private async assertCanViewAnnouncement(
    announcement: {
      organizationId: string;
      isPublished: boolean;
      publishAt: Date;
      expiresAt: Date | null;
      targetRoles: Role[];
      properties: { propertyId: string }[];
    },
    userId: string,
  ) {
    const now = new Date();
    if (!announcement.isPublished || announcement.publishAt > now) {
      throw new NotFoundException('Announcement not found');
    }
    if (announcement.expiresAt && announcement.expiresAt <= now) {
      throw new NotFoundException('Announcement not found');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      return;
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: announcement.organizationId,
          userId,
        },
      },
    });

    if (
      membership &&
      membership.role !== Role.TENANT
    ) {
      return;
    }

    if (!membership || membership.role !== Role.TENANT) {
      throw new ForbiddenException('Access denied');
    }

    const tenantTargetOk =
      !announcement.targetRoles ||
      announcement.targetRoles.length === 0 ||
      announcement.targetRoles.includes(Role.TENANT);
    if (!tenantTargetOk) {
      throw new ForbiddenException('Access denied');
    }

    if (announcement.properties.length === 0) {
      return;
    }

    const propertyIds = announcement.properties.map((p) => p.propertyId);
    const viewing = await this.prisma.tenancy.findFirst({
      where: {
        tenantId: userId,
        status: TenancyStatus.ACTIVE,
        room: { propertyId: { in: propertyIds }, deletedAt: null },
      },
    });

    if (!viewing) {
      throw new ForbiddenException('Access denied');
    }
  }
}
