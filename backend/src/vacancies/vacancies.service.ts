import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import {
  Role,
  TenancyStatus,
  Prisma,
  VacancyAdStatus,
  BidStatus,
} from '@prisma/client';
import {
  SetRoomReadyDto,
  VacancyQueryDto,
  CreateVacancyAdDto,
  UpdateVacancyAdDto,
} from './dto';
import { AuditService } from '../audit';
import { NotificationsService } from '../notifications';

const staffRoomInclude = {
  property: {
    select: {
      id: true,
      name: true,
      city: true,
      country: true,
      address: true,
      organizationId: true,
    },
  },
} as const;

@Injectable()
export class VacanciesService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private notificationsService: NotificationsService,
  ) {}

  private buildActiveAdWhere(
    query: VacancyQueryDto,
  ): Prisma.VacancyAdWhereInput {
    const now = new Date();
    const andFilters: Prisma.VacancyAdWhereInput[] = [
      { status: VacancyAdStatus.ACTIVE },
      {
        OR: [{ advertisedUntil: null }, { advertisedUntil: { gt: now } }],
      },
      {
        room: {
          deletedAt: null,
          property: { deletedAt: null },
          tenancies: { none: { status: TenancyStatus.ACTIVE } },
        },
      },
    ];

    if (query.city) {
      andFilters.push({
        room: {
          property: {
            city: { contains: query.city, mode: 'insensitive' },
          },
        },
      });
    }

    if (query.search) {
      andFilters.push({
        OR: [
          {
            room: {
              roomNumber: { contains: query.search, mode: 'insensitive' },
            },
          },
          {
            room: {
              property: {
                name: { contains: query.search, mode: 'insensitive' },
              },
            },
          },
          {
            description: { contains: query.search, mode: 'insensitive' },
          },
        ],
      });
    }

    if (query.minRent !== undefined) {
      andFilters.push({ askingRent: { gte: query.minRent } });
    }

    if (query.maxRent !== undefined) {
      andFilters.push({ askingRent: { lte: query.maxRent } });
    }

    if (query.bedrooms !== undefined) {
      andFilters.push({ room: { bedrooms: query.bedrooms } });
    }

    if (query.isFurnished === true) {
      andFilters.push({ room: { isFurnished: true } });
    }

    return { AND: andFilters };
  }

  /**
   * Authenticated browse: active vacancy ads.
   */
  async findMarketVacancies(query: VacancyQueryDto, _userId: string) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where = this.buildActiveAdWhere(query);

    const [vacancies, total] = await Promise.all([
      this.prisma.vacancyAd.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ advertisedUntil: 'desc' }, { createdAt: 'desc' }],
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
              monthlyRent: true,
              property: {
                select: {
                  id: true,
                  name: true,
                  address: true,
                  city: true,
                  country: true,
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
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  async findPublicVacancies(query: VacancyQueryDto) {
    return this.findMarketVacancies(query, '');
  }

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

    if (!ad || ad.status !== VacancyAdStatus.ACTIVE) {
      throw new NotFoundException('Vacancy not found');
    }

    const now = new Date();
    if (ad.advertisedUntil && ad.advertisedUntil < now) {
      throw new NotFoundException('Vacancy has expired');
    }

    const activeTenancy = await this.prisma.tenancy.findFirst({
      where: { roomId: ad.roomId, status: TenancyStatus.ACTIVE },
    });
    if (activeTenancy) {
      throw new NotFoundException('Vacancy not found');
    }

    return ad;
  }

  async findForProperty(propertyId: string, userId: string) {
    await this.verifyPropertyAccess(propertyId, userId);

    const rooms = await this.prisma.room.findMany({
      where: {
        propertyId,
        deletedAt: null,
        readyToRent: true,
        tenancies: { none: { status: TenancyStatus.ACTIVE } },
      },
      orderBy: { roomNumber: 'asc' },
      include: staffRoomInclude,
    });

    return rooms;
  }

  async findAllForManagement(organizationId: string, userId: string) {
    await this.verifyOrganizationStaff(organizationId, userId);

    return this.prisma.vacancyAd.findMany({
      where: {
        room: { property: { organizationId, deletedAt: null } },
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
  }

  async findReadyToRentRooms(organizationId: string, userId: string) {
    await this.verifyOrganizationStaff(organizationId, userId);

    const rooms = await this.prisma.room.findMany({
      where: {
        readyToRent: true,
        deletedAt: null,
        property: { organizationId, deletedAt: null },
      },
      include: {
        property: { select: { name: true, city: true } },
        vacancyAd: {
          include: { _count: { select: { bids: true } } },
        },
      },
    });

    return rooms.map((room) => ({
      ...room,
      hasActiveAd: room.vacancyAd?.status === VacancyAdStatus.ACTIVE,
      activeAd: room.vacancyAd,
    }));
  }

  async markReadyToRent(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: {
        property: true,
        tenancies: { where: { status: TenancyStatus.ACTIVE } },
      },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId);

    if (room.tenancies.length > 0) {
      throw new BadRequestException('Room has an active tenancy');
    }

    const prev = {
      readyToRent: room.readyToRent,
      advertisedUntil: room.advertisedUntil?.toISOString() ?? null,
    };

    const updated = await this.prisma.room.update({
      where: { id: roomId },
      data: { readyToRent: true },
      include: staffRoomInclude,
    });

    await this.auditRoomReady(userId, roomId, prev, updated, room.property.organizationId);
    return updated;
  }

  async markNotReadyToRent(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: { property: true },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId);

    await this.prisma.vacancyAd.updateMany({
      where: { roomId, status: VacancyAdStatus.ACTIVE },
      data: { status: VacancyAdStatus.EXPIRED },
    });

    const prev = {
      readyToRent: room.readyToRent,
      advertisedUntil: room.advertisedUntil?.toISOString() ?? null,
    };

    const updated = await this.prisma.room.update({
      where: { id: roomId },
      data: { readyToRent: false, advertisedUntil: null },
      include: staffRoomInclude,
    });

    await this.auditRoomReady(userId, roomId, prev, updated, room.property.organizationId);
    return updated;
  }

  async setRoomReadyToRent(roomId: string, dto: SetRoomReadyDto, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: { property: true },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId);

    if (dto.readyToRent) {
      const active = await this.prisma.tenancy.count({
        where: { roomId, status: TenancyStatus.ACTIVE },
      });
      if (active) {
        throw new BadRequestException('Room has an active tenancy');
      }
    }

    const advertisedUntil =
      dto.readyToRent && dto.advertisedUntil
        ? new Date(dto.advertisedUntil)
        : dto.readyToRent
          ? room.advertisedUntil
          : null;

    const prev = {
      readyToRent: room.readyToRent,
      advertisedUntil: room.advertisedUntil?.toISOString() ?? null,
    };

    const updated = await this.prisma.room.update({
      where: { id: roomId },
      data: {
        readyToRent: dto.readyToRent,
        advertisedUntil: dto.readyToRent ? advertisedUntil : null,
      },
      include: staffRoomInclude,
    });

    if (!dto.readyToRent) {
      await this.prisma.vacancyAd.updateMany({
        where: { roomId, status: VacancyAdStatus.ACTIVE },
        data: { status: VacancyAdStatus.EXPIRED },
      });
    }

    await this.auditRoomReady(userId, roomId, prev, updated, room.property.organizationId);
    return updated;
  }

  async createAd(dto: CreateVacancyAdDto, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: dto.roomId },
      include: {
        property: true,
        tenancies: { where: { status: TenancyStatus.ACTIVE } },
      },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId);

    if (room.tenancies.length > 0) {
      throw new BadRequestException('Room has an active tenancy');
    }

    const existingAd = await this.prisma.vacancyAd.findFirst({
      where: { roomId: dto.roomId, status: VacancyAdStatus.ACTIVE },
    });

    if (existingAd) {
      throw new ConflictException('Room already has an active advertisement');
    }

    const advertisedUntil = dto.advertisedUntil
      ? new Date(dto.advertisedUntil)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const askingRent = dto.askingRent ?? Number(room.monthlyRent);

    const ad = await this.prisma.vacancyAd.create({
      data: {
        roomId: dto.roomId,
        createdById: userId,
        askingRent,
        agentCommission: dto.agentCommission ?? 0,
        isCommissionPercentage: dto.isCommissionPercentage ?? false,
        description: dto.description,
        requirements: dto.requirements ?? [],
        advertisedUntil,
        allowBidding: dto.allowBidding ?? true,
        status: VacancyAdStatus.ACTIVE,
      },
      include: {
        room: {
          select: {
            roomNumber: true,
            property: { select: { name: true, city: true, organizationId: true } },
          },
        },
      },
    });

    await this.prisma.room.update({
      where: { id: dto.roomId },
      data: {
        readyToRent: true,
        advertisedUntil,
      },
    });

    const actor = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });

    void this.auditService
      .logCreate(
        userId,
        actor?.email ?? 'unknown',
        'vacancy_ad',
        ad.id,
        {
          roomId: ad.roomId,
          askingRent: Number(ad.askingRent),
          status: ad.status,
        } as Prisma.InputJsonValue,
        room.property.organizationId,
      )
      .catch(() => {});

    void this.notificationsService
      .notifyVacancyPublished({
        vacancyAdId: ad.id,
        roomId: ad.roomId,
        roomNumber: ad.room.roomNumber,
        propertyName: ad.room.property.name,
        askingRent: Number(ad.askingRent),
        organizationId: ad.room.property.organizationId,
      })
      .catch(() => {});

    return ad;
  }

  async updateAd(adId: string, dto: UpdateVacancyAdDto, userId: string) {
    const ad = await this.prisma.vacancyAd.findUnique({
      where: { id: adId },
      include: { room: { include: { property: true } } },
    });

    if (!ad) {
      throw new NotFoundException('Advertisement not found');
    }

    await this.verifyPropertyAccess(ad.room.propertyId, userId);

    const data: Prisma.VacancyAdUpdateInput = {};

    if (dto.askingRent !== undefined) {
      data.askingRent = dto.askingRent;
    }
    if (dto.agentCommission !== undefined) {
      data.agentCommission = dto.agentCommission;
    }
    if (dto.isCommissionPercentage !== undefined) {
      data.isCommissionPercentage = dto.isCommissionPercentage;
    }
    if (dto.description !== undefined) {
      data.description = dto.description;
    }
    if (dto.requirements !== undefined) {
      data.requirements = dto.requirements;
    }
    if (dto.allowBidding !== undefined) {
      data.allowBidding = dto.allowBidding;
    }
    if (dto.advertisedUntil !== undefined) {
      data.advertisedUntil = dto.advertisedUntil
        ? new Date(dto.advertisedUntil)
        : null;
    }
    if (dto.status !== undefined) {
      data.status = dto.status;
    }

    const prevState = {
      status: ad.status,
      askingRent: Number(ad.askingRent),
      advertisedUntil: ad.advertisedUntil?.toISOString() ?? null,
    };

    const updated = await this.prisma.vacancyAd.update({
      where: { id: adId },
      data,
    });

    if (
      dto.status === VacancyAdStatus.FILLED ||
      dto.status === VacancyAdStatus.EXPIRED
    ) {
      await this.prisma.room.update({
        where: { id: ad.roomId },
        data: { readyToRent: false, advertisedUntil: null },
      });
    }

    const actor = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });

    void this.auditService
      .logUpdate(
        userId,
        actor?.email ?? 'unknown',
        'vacancy_ad',
        adId,
        prevState as Prisma.InputJsonValue,
        {
          status: updated.status,
          askingRent: Number(updated.askingRent),
          advertisedUntil: updated.advertisedUntil?.toISOString() ?? null,
        } as Prisma.InputJsonValue,
        ad.room.property.organizationId,
      )
      .catch(() => {});

    return updated;
  }

  async expireOldAds() {
    const now = new Date();
    const stale = await this.prisma.vacancyAd.findMany({
      where: {
        status: VacancyAdStatus.ACTIVE,
        advertisedUntil: { lt: now },
      },
      select: { roomId: true },
    });

    const result = await this.prisma.vacancyAd.updateMany({
      where: {
        status: VacancyAdStatus.ACTIVE,
        advertisedUntil: { lt: now },
      },
      data: { status: VacancyAdStatus.EXPIRED },
    });

    const roomIds = [...new Set(stale.map((s) => s.roomId))];
    if (roomIds.length) {
      await this.prisma.room.updateMany({
        where: { id: { in: roomIds } },
        data: { advertisedUntil: null },
      });
    }

    return { expired: result.count };
  }

  async getVacancyStats(organizationId: string, userId: string) {
    await this.verifyOrganizationStaff(organizationId, userId);

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const [
      totalVacantReadyRooms,
      activeAds,
      pendingBids,
      acceptedBidsThisMonth,
      filledThisMonth,
      activeAdsWithPendingBids,
    ] = await Promise.all([
      this.prisma.room.count({
        where: {
          readyToRent: true,
          deletedAt: null,
          property: { organizationId, deletedAt: null },
          tenancies: { none: { status: TenancyStatus.ACTIVE } },
        },
      }),
      this.prisma.vacancyAd.count({
        where: {
          status: VacancyAdStatus.ACTIVE,
          room: { property: { organizationId } },
        },
      }),
      this.prisma.bid.count({
        where: {
          status: BidStatus.PENDING,
          vacancyAd: { room: { property: { organizationId } } },
        },
      }),
      this.prisma.bid.count({
        where: {
          status: BidStatus.ACCEPTED,
          acceptedAt: { gte: monthStart },
          vacancyAd: { room: { property: { organizationId } } },
        },
      }),
      this.prisma.vacancyAd.count({
        where: {
          status: VacancyAdStatus.FILLED,
          updatedAt: { gte: monthStart },
          room: { property: { organizationId } },
        },
      }),
      this.prisma.vacancyAd.count({
        where: {
          status: VacancyAdStatus.ACTIVE,
          room: { property: { organizationId } },
          bids: { some: { status: BidStatus.PENDING } },
        },
      }),
    ]);

    return {
      totalVacantReadyRooms,
      activeAds,
      pendingBids,
      acceptedBidsThisMonth,
      filledThisMonth,
      activeAdsWithoutPendingBids: activeAds - activeAdsWithPendingBids,
    };
  }

  private async auditRoomReady(
    userId: string,
    roomId: string,
    prev: { readyToRent: boolean; advertisedUntil: string | null },
    updated: { readyToRent: boolean; advertisedUntil: Date | null },
    organizationId: string,
  ) {
    const actor = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });

    void this.auditService
      .logUpdate(
        userId,
        actor?.email ?? 'unknown',
        'room',
        roomId,
        prev as Prisma.InputJsonValue,
        {
          readyToRent: updated.readyToRent,
          advertisedUntil: updated.advertisedUntil?.toISOString() ?? null,
        } as Prisma.InputJsonValue,
        organizationId,
      )
      .catch(() => {});
  }

  private async verifyOrganizationStaff(organizationId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      return;
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });

    if (!membership) {
      throw new ForbiddenException('Not a member of this organization');
    }

    if (
      membership.role === Role.TENANT ||
      membership.role === Role.REAL_ESTATE_AGENT
    ) {
      throw new ForbiddenException('Access denied');
    }
  }

  private async verifyPropertyAccess(propertyId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      const p = await this.prisma.property.findFirst({
        where: { id: propertyId, deletedAt: null },
      });
      if (!p) {
        throw new NotFoundException('Property not found');
      }
      return p;
    }

    const property = await this.prisma.property.findFirst({
      where: { id: propertyId, deletedAt: null },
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

    if (membership.role === Role.TENANT) {
      throw new ForbiddenException('Access denied');
    }

    if (membership.role === Role.REAL_ESTATE_AGENT) {
      throw new ForbiddenException('Access denied');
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
}
