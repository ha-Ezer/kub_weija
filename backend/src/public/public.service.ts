import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Prisma, VacancyAdStatus, TenancyStatus } from '@prisma/client';

export type PublicVacancySort =
  | 'rent_asc'
  | 'rent_desc'
  | 'newest'
  | 'size';

export interface VacancySearchParams {
  city?: string;
  minRent?: number;
  maxRent?: number;
  bedrooms?: number;
  bathrooms?: number;
  isFurnished?: boolean;
  minSize?: number;
  maxSize?: number;
  amenities?: string[];
  sortBy?: PublicVacancySort;
  page?: number;
  limit?: number;
}

@Injectable()
export class PublicService {
  constructor(private prisma: PrismaService) {}

  async searchVacancies(params: VacancySearchParams) {
    const {
      city,
      minRent,
      maxRent,
      bedrooms,
      bathrooms,
      isFurnished,
      minSize,
      maxSize,
      amenities,
      sortBy = 'newest',
      page = 1,
      limit = 20,
    } = params;

    const skip = (page - 1) * limit;
    const now = new Date();

    const roomAnd: Prisma.RoomWhereInput[] = [
      { deletedAt: null },
      { property: { deletedAt: null } },
      { tenancies: { none: { status: TenancyStatus.ACTIVE } } },
    ];

    if (city) {
      roomAnd.push({
        property: { city: { equals: city, mode: 'insensitive' } },
      });
    }

    if (bedrooms !== undefined) {
      roomAnd.push({ bedrooms: { gte: bedrooms } });
    }

    if (bathrooms !== undefined) {
      roomAnd.push({ bathrooms: { gte: bathrooms } });
    }

    if (isFurnished !== undefined) {
      roomAnd.push({ isFurnished });
    }

    if (minSize !== undefined || maxSize !== undefined) {
      const size: Prisma.FloatNullableFilter = {};
      if (minSize !== undefined) {
        size.gte = minSize;
      }
      if (maxSize !== undefined) {
        size.lte = maxSize;
      }
      roomAnd.push({ sizeSqm: size });
    }

    const adAnd: Prisma.VacancyAdWhereInput[] = [
      { status: VacancyAdStatus.ACTIVE },
      {
        OR: [{ advertisedUntil: null }, { advertisedUntil: { gt: now } }],
      },
      { room: { AND: roomAnd } },
    ];

    if (minRent !== undefined || maxRent !== undefined) {
      const rent: Prisma.DecimalFilter = {};
      if (minRent !== undefined) {
        rent.gte = minRent;
      }
      if (maxRent !== undefined) {
        rent.lte = maxRent;
      }
      adAnd.push({ askingRent: rent });
    }

    const where: Prisma.VacancyAdWhereInput = { AND: adAnd };

    let orderBy: Prisma.VacancyAdOrderByWithRelationInput = {
      createdAt: 'desc',
    };
    switch (sortBy) {
      case 'rent_asc':
        orderBy = { askingRent: 'asc' };
        break;
      case 'rent_desc':
        orderBy = { askingRent: 'desc' };
        break;
      case 'size':
        orderBy = { room: { sizeSqm: 'desc' } };
        break;
      default:
        orderBy = { createdAt: 'desc' };
    }

    const [vacancies, total] = await Promise.all([
      this.prisma.vacancyAd.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        select: {
          id: true,
          askingRent: true,
          agentCommission: true,
          isCommissionPercentage: true,
          description: true,
          requirements: true,
          advertisedUntil: true,
          allowBidding: true,
          createdAt: true,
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
              description: true,
              property: {
                select: {
                  id: true,
                  name: true,
                  city: true,
                  address: true,
                  amenities: true,
                  images: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.vacancyAd.count({ where }),
    ]);

    let filteredVacancies = vacancies;
    if (amenities && amenities.length > 0) {
      filteredVacancies = vacancies.filter((v) => {
        const roomAmenities = v.room.amenities.map((a) => a.toLowerCase());
        const propertyAmenities = v.room.property.amenities.map((a) =>
          a.toLowerCase(),
        );
        const allAmenities = [...roomAmenities, ...propertyAmenities];
        return amenities.every((a) =>
          allAmenities.some((ra) => ra.includes(a.toLowerCase())),
        );
      });
    }

    return {
      vacancies: filteredVacancies,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
      filters: {
        cities: await this.getAvailableCities(),
      },
    };
  }

  async getVacancyDetail(vacancyId: string) {
    const vacancy = await this.prisma.vacancyAd.findUnique({
      where: { id: vacancyId },
      select: {
        id: true,
        askingRent: true,
        agentCommission: true,
        isCommissionPercentage: true,
        description: true,
        requirements: true,
        advertisedUntil: true,
        allowBidding: true,
        createdAt: true,
        status: true,
        room: {
          select: {
            id: true,
            roomNumber: true,
            floor: true,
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
                id: true,
                name: true,
                city: true,
                country: true,
                address: true,
                amenities: true,
                images: true,
                description: true,
                latitude: true,
                longitude: true,
              },
            },
          },
        },
        _count: {
          select: { bids: true },
        },
      },
    });

    if (!vacancy) {
      throw new NotFoundException('Vacancy not found');
    }

    if (vacancy.status !== VacancyAdStatus.ACTIVE) {
      throw new NotFoundException('Vacancy is no longer available');
    }

    const now = new Date();
    if (vacancy.advertisedUntil && vacancy.advertisedUntil < now) {
      throw new NotFoundException('Vacancy has expired');
    }

    const activeTenancy = await this.prisma.tenancy.findFirst({
      where: { roomId: vacancy.room.id, status: TenancyStatus.ACTIVE },
    });
    if (activeTenancy) {
      throw new NotFoundException('Vacancy is no longer available');
    }

    const commissionDisplay = vacancy.isCommissionPercentage
      ? `${vacancy.agentCommission}% of proposed rent`
      : `${vacancy.agentCommission} fixed`;

    return {
      ...vacancy,
      commissionDisplay,
      bidCount: vacancy._count.bids,
      _count: undefined,
    };
  }

  async getFeaturedVacancies(limit = 6) {
    const now = new Date();
    return this.prisma.vacancyAd.findMany({
      where: {
        status: VacancyAdStatus.ACTIVE,
        OR: [{ advertisedUntil: null }, { advertisedUntil: { gt: now } }],
        room: {
          deletedAt: null,
          property: { deletedAt: null },
          tenancies: { none: { status: TenancyStatus.ACTIVE } },
        },
      },
      take: limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        askingRent: true,
        room: {
          select: {
            bedrooms: true,
            images: true,
            property: {
              select: {
                name: true,
                city: true,
              },
            },
          },
        },
      },
    });
  }

  async getAvailableCities() {
    const now = new Date();
    const properties = await this.prisma.property.findMany({
      where: {
        deletedAt: null,
        rooms: {
          some: {
            deletedAt: null,
            vacancyAd: {
              status: VacancyAdStatus.ACTIVE,
              OR: [{ advertisedUntil: null }, { advertisedUntil: { gt: now } }],
            },
          },
        },
      },
      select: { city: true },
      distinct: ['city'],
    });

    return properties.map((p) => p.city).filter((c): c is string => Boolean(c));
  }

  async getPublicStats() {
    const now = new Date();
    const baseWhere: Prisma.VacancyAdWhereInput = {
      status: VacancyAdStatus.ACTIVE,
      OR: [{ advertisedUntil: null }, { advertisedUntil: { gt: now } }],
    };

    const [totalVacancies, cities, avgRent] = await Promise.all([
      this.prisma.vacancyAd.count({ where: baseWhere }),
      this.getAvailableCities(),
      this.prisma.vacancyAd.aggregate({
        where: baseWhere,
        _avg: { askingRent: true },
      }),
    ]);

    return {
      totalVacancies,
      citiesCount: cities.length,
      averageRent: Math.round(Number(avgRent._avg.askingRent ?? 0)),
    };
  }
}
