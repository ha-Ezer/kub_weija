import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma';
import { Role, TenancyStatus, TicketStatus, PropertyCategory } from '@prisma/client';
import { CreateRoomDto, UpdateRoomDto, RoomQueryDto, RoomStatus } from './dto';

const STATUS_THRESHOLDS = {
  SAFE: 90,
  ATTENTION: 60,
  WARNING: 30,
  CRITICAL: 0,
};

@Injectable()
export class RoomsService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateRoomDto, userId: string) {
    await this.verifyPropertyAccess(dto.propertyId, userId);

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

    if (dto.listingContactId) {
      await this.assertListingContact(dto.propertyId, dto.listingContactId);
    }

    const room = await this.prisma.room.create({
      data: {
        propertyId: dto.propertyId,
        roomNumber: dto.roomNumber,
        floor: dto.floor,
        bedrooms: dto.bedrooms ?? 1,
        bathrooms: dto.bathrooms ?? 1,
        toilets: dto.toilets ?? 1,
        sizeSqm: dto.sizeSqm,
        isFurnished: dto.isFurnished ?? false,
        monthlyRent: dto.monthlyRent,
        description: dto.description,
        amenities: dto.amenities ?? [],
        images: dto.images ?? [],
        category: dto.category ?? PropertyCategory.APARTMENT,
        attributes: (dto.attributes ?? {}) as Prisma.InputJsonValue,
        publicImages: dto.publicImages ?? [],
        protectedImages: dto.protectedImages ?? [],
        publicDescription: dto.publicDescription,
        protectedDescription: dto.protectedDescription,
        exactAddress: dto.exactAddress,
        listingContactId: dto.listingContactId,
        readyToRent: dto.readyToRent ?? false,
        listedForRent: dto.listedForRent ?? false,
        rentCurrency: dto.rentCurrency ?? undefined,
        securityDeposit: dto.securityDeposit,
        availableFrom: dto.availableFrom ? new Date(dto.availableFrom) : undefined,
      },
    });

    return this.enrichRoom(room);
  }

  async findAll(query: RoomQueryDto, userId: string) {
    const { propertyId, search, status, readyToRent, page = 1, limit = 50 } = query;
    const skip = (page - 1) * limit;

    const accessiblePropertyIds = await this.getAccessiblePropertyIds(userId);

    if (propertyId && !accessiblePropertyIds.includes(propertyId)) {
      throw new ForbiddenException('Access denied to this property');
    }

    const propertyIds = propertyId ? [propertyId] : accessiblePropertyIds;

    if (propertyIds.length === 0) {
      return {
        rooms: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    const where: Record<string, unknown> = {
      propertyId: { in: propertyIds },
      deletedAt: null,
    };

    if (search) {
      where.OR = [{ roomNumber: { contains: search, mode: 'insensitive' } }];
    }

    if (readyToRent !== undefined) {
      where.readyToRent = readyToRent;
    }

    const [rooms, total] = await Promise.all([
      this.prisma.room.findMany({
        where,
        skip,
        take: limit,
        orderBy: { roomNumber: 'asc' },
        include: {
          property: { select: { id: true, name: true, organizationId: true, organization: { select: { currency: true } } } },
          tenancies: {
            where: { status: TenancyStatus.ACTIVE },
            include: {
              tenant: { select: { id: true, fullName: true, email: true } },
            },
            take: 1,
          },
        },
      }),
      this.prisma.room.count({ where }),
    ]);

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
          where: { status: { not: TicketStatus.DONE } },
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId);

    return this.enrichRoom(room);
  }

  async update(roomId: string, dto: UpdateRoomDto, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId);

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

    if (dto.listingContactId) {
      await this.assertListingContact(room.propertyId, dto.listingContactId);
    }

    const { advertisedUntil, availableFrom, attributes, ...scalarFields } = dto;
    const updated = await this.prisma.room.update({
      where: { id: roomId },
      data: {
        ...scalarFields,
        ...(attributes !== undefined ? { attributes: attributes as Prisma.InputJsonValue } : {}),
        ...(advertisedUntil !== undefined
          ? { advertisedUntil: advertisedUntil ? new Date(advertisedUntil) : null }
          : {}),
        ...(availableFrom !== undefined
          ? { availableFrom: availableFrom ? new Date(availableFrom) : null }
          : {}),
      },
      include: {
        property: { select: { id: true, name: true } },
        tenancies: {
          where: { status: TenancyStatus.ACTIVE },
          take: 1,
        },
      },
    });

    return this.enrichRoom(updated);
  }

  async delete(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: { tenancies: { where: { status: TenancyStatus.ACTIVE } } },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId, true);

    if (room.tenancies.length > 0) {
      throw new ConflictException('Cannot delete room with active tenancy');
    }

    await this.prisma.room.update({
      where: { id: roomId },
      data: { deletedAt: new Date() },
    });

    return { message: 'Room deleted successfully' };
  }

  async exportCsv(propertyId: string, userId: string) {
    const uuidHex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!propertyId || !uuidHex.test(propertyId)) {
      throw new BadRequestException('Invalid propertyId');
    }
    await this.verifyPropertyAccess(propertyId, userId);

    const rooms = await this.prisma.room.findMany({
      where: { propertyId, deletedAt: null },
      include: {
        tenancies: {
          where: { status: TenancyStatus.ACTIVE },
          include: { tenant: true },
        },
      },
      orderBy: { roomNumber: 'asc' },
    });

    const enrichedRooms = rooms.map((room) => this.enrichRoom(room));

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
      const tenancy = room.currentTenancy as
        | {
            tenant?: { fullName?: string | null; phone?: string | null; email?: string | null };
            startDate?: Date;
            endDate?: Date;
            totalDue?: unknown;
            totalPaid?: unknown;
            telNumber?: string | null;
            tenantEmail?: string | null;
          }
        | undefined;
      return [
        room.roomNumber,
        tenancy?.tenant?.fullName || '',
        tenancy?.startDate ? new Date(tenancy.startDate).toISOString().split('T')[0] : '',
        tenancy?.endDate ? new Date(tenancy.endDate).toISOString().split('T')[0] : '',
        room.daysRemaining?.toString() || '',
        room.tenancyStatus,
        String(room.monthlyRent),
        tenancy?.totalDue != null ? String(tenancy.totalDue) : '0',
        tenancy?.totalPaid != null ? String(tenancy.totalPaid) : '0',
        room.balance?.toString() || '0',
        tenancy?.telNumber || tenancy?.tenant?.phone || '',
        tenancy?.tenantEmail || tenancy?.tenant?.email || '',
      ];
    });

    return [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n');
  }

  async getHistory(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
    });

    if (!room) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId);

    return this.prisma.tenancy.findMany({
      where: { roomId },
      orderBy: { startDate: 'desc' },
      include: {
        tenant: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private enrichRoom(room: any) {
    const tenancies = (room.tenancies as Array<{ status: TenancyStatus }> | undefined) || [];
    const currentTenancy = tenancies.find((t) => t.status === TenancyStatus.ACTIVE);

    let daysRemaining: number | null = null;
    let tenancyStatus = 'Vacant';
    let statusColor = '#808080';

    const endDateRaw = currentTenancy && 'endDate' in currentTenancy ? currentTenancy.endDate : null;
    if (endDateRaw) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const endDate = new Date(endDateRaw as string | Date);
      endDate.setHours(0, 0, 0, 0);

      daysRemaining = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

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
      ? Number((currentTenancy as { totalDue?: unknown }).totalDue) -
        Number((currentTenancy as { totalPaid?: unknown }).totalPaid)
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

  private async verifyPropertyAccess(propertyId: string, userId: string, ownerOnly = false) {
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

  /** Listing contact must be an org owner or a manager assigned to this property. */
  private async assertListingContact(propertyId: string, contactUserId: string) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      select: { organizationId: true },
    });
    if (!property) {
      throw new NotFoundException('Property not found');
    }
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId: property.organizationId, userId: contactUserId },
      },
    });
    if (!membership) {
      throw new BadRequestException('Listing contact must be a member of this property organization');
    }
    if (membership.role === Role.PROPERTY_OWNER) {
      return;
    }
    if (membership.role === Role.PROPERTY_MANAGER) {
      const assigned = await this.prisma.propertyManager.findFirst({
        where: { propertyId, userId: contactUserId },
      });
      if (!assigned) {
        throw new BadRequestException('Listing contact must be a manager assigned to this property');
      }
      return;
    }
    throw new BadRequestException('Listing contact must be a property owner or assigned manager');
  }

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

    return [
      ...new Set([
        ...ownerProperties.map((p) => p.id),
        ...managerAssignments.map((a) => a.propertyId),
      ]),
    ];
  }
}
