import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { Prisma, PropertyCategory, Role, VacancyAdStatus, TenancyStatus, Currency } from '@prisma/client';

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
  constructor(
    private prisma: PrismaService,
    private featureFlags: FeatureFlagsService,
  ) {}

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

    if (!(await this.featureFlags.isEnabled('public_vacancy_browse'))) {
      return {
        vacancies: [],
        pagination: {
          page,
          limit,
          total: 0,
          totalPages: 0,
        },
        filters: {
          cities: [] as string[],
        },
      };
    }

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
    if (!(await this.featureFlags.isEnabled('public_vacancy_browse'))) {
      throw new NotFoundException('Vacancy not found');
    }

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
    if (!(await this.featureFlags.isEnabled('public_vacancy_browse'))) {
      return [];
    }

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
    if (!(await this.featureFlags.isEnabled('public_vacancy_browse'))) {
      return {
        totalVacancies: 0,
        citiesCount: 0,
        averageRent: 0,
      };
    }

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

  // --- Room-based marketplace listings (Kivah) ---

  async searchListings(query: {
    category?: PropertyCategory;
    district?: string;
    city?: string;
    minPrice?: number;
    maxPrice?: number;
    rentCurrency?: Currency;
    bedrooms?: number;
    bathrooms?: number;
    furnished?: boolean;
    internetReady?: boolean;
    parking?: boolean;
    security?: boolean;
    backupPower?: boolean;
    airConditioning?: boolean;
    petAllowed?: boolean;
    selfContained?: boolean;
    ensuite?: boolean;
    prepaidMeter?: boolean;
    reliableWater?: boolean;
    tiledFloor?: boolean;
    fittedKitchen?: boolean;
    wardrobe?: boolean;
    balcony?: boolean;
    listingSubtype?: string;
    listingCondition?: string;
    page?: number;
    limit?: number;
    sortBy?: 'newest' | 'price_asc' | 'price_desc';
  }) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? Math.min(query.limit, 50) : 20;
    const skip = (page - 1) * limit;

    if (!(await this.featureFlags.isEnabled('public_vacancy_browse'))) {
      return { listings: [], total: 0, page, limit, pages: 0 };
    }

    const hasPriceBound = query.minPrice !== undefined || query.maxPrice !== undefined;
    if (hasPriceBound && query.rentCurrency === undefined) {
      throw new BadRequestException('rentCurrency is required when minPrice or maxPrice is set');
    }

    const where: Prisma.RoomWhereInput = {
      deletedAt: null,
      OR: [{ listedForRent: true }, { readyToRent: true }],
    };

    if (query.category) {
      where.category = query.category;
    }

    const propLoc: Prisma.PropertyWhereInput = { deletedAt: null };
    if (query.district) {
      propLoc.district = { contains: query.district, mode: 'insensitive' };
    }
    if (query.city) {
      propLoc.city = { contains: query.city, mode: 'insensitive' };
    }

    if (query.rentCurrency !== undefined) {
      const curr = query.rentCurrency;
      const currencyClause: Prisma.RoomWhereInput = {
        OR: [
          { rentCurrency: curr, property: { ...propLoc } },
          { rentCurrency: null, property: { ...propLoc, organization: { currency: curr } } },
        ],
      };
      const existingAnd = Array.isArray(where.AND) ? where.AND : [];
      where.AND = [...existingAnd, currencyClause];
    } else if (query.district || query.city) {
      where.property = propLoc;
    } else {
      where.property = { deletedAt: null };
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.monthlyRent = {};
      if (query.minPrice !== undefined) {
        where.monthlyRent.gte = query.minPrice;
      }
      if (query.maxPrice !== undefined) {
        where.monthlyRent.lte = query.maxPrice;
      }
    }

    if (query.bedrooms !== undefined) {
      where.bedrooms = { gte: query.bedrooms };
    }
    if (query.bathrooms !== undefined) {
      where.bathrooms = { gte: query.bathrooms };
    }
    if (query.furnished !== undefined) {
      where.isFurnished = query.furnished;
    }

    const jsonAttrKeys: [string, boolean][] = [];
    if (query.internetReady !== undefined) jsonAttrKeys.push(['internetReady', query.internetReady]);
    if (query.parking !== undefined) jsonAttrKeys.push(['parking', query.parking]);
    if (query.security !== undefined) jsonAttrKeys.push(['security', query.security]);
    if (query.backupPower !== undefined) jsonAttrKeys.push(['backupPower', query.backupPower]);
    if (query.airConditioning !== undefined) jsonAttrKeys.push(['airConditioning', query.airConditioning]);
    if (query.petAllowed !== undefined) jsonAttrKeys.push(['petAllowed', query.petAllowed]);
    if (query.selfContained !== undefined) jsonAttrKeys.push(['selfContained', query.selfContained]);
    if (query.ensuite !== undefined) jsonAttrKeys.push(['ensuite', query.ensuite]);
    if (query.prepaidMeter !== undefined) jsonAttrKeys.push(['prepaidMeter', query.prepaidMeter]);
    if (query.reliableWater !== undefined) jsonAttrKeys.push(['reliableWater', query.reliableWater]);
    if (query.tiledFloor !== undefined) jsonAttrKeys.push(['tiledFloor', query.tiledFloor]);
    if (query.fittedKitchen !== undefined) jsonAttrKeys.push(['fittedKitchen', query.fittedKitchen]);
    if (query.wardrobe !== undefined) jsonAttrKeys.push(['wardrobe', query.wardrobe]);
    if (query.balcony !== undefined) jsonAttrKeys.push(['balcony', query.balcony]);

    if (jsonAttrKeys.length > 0) {
      const attrClauses = jsonAttrKeys.map(([key, val]) => ({
        attributes: { path: [key], equals: val },
      }));
      const existingAnd = Array.isArray(where.AND) ? where.AND : [];
      where.AND = [...existingAnd, ...attrClauses];
    }

    const stringAttrFilters: Prisma.RoomWhereInput[] = [];
    if (query.listingSubtype?.trim()) {
      stringAttrFilters.push({
        attributes: { path: ['listingSubtype'], equals: query.listingSubtype.trim() },
      });
    }
    if (query.listingCondition?.trim()) {
      stringAttrFilters.push({
        attributes: { path: ['listingCondition'], equals: query.listingCondition.trim() },
      });
    }
    if (stringAttrFilters.length > 0) {
      const existingAnd = Array.isArray(where.AND) ? where.AND : [];
      where.AND = [...existingAnd, ...stringAttrFilters];
    }

    const sortBy = query.sortBy ?? 'newest';
    let orderBy: Prisma.RoomOrderByWithRelationInput;
    switch (sortBy) {
      case 'price_asc':
        orderBy = { monthlyRent: 'asc' };
        break;
      case 'price_desc':
        orderBy = { monthlyRent: 'desc' };
        break;
      default:
        orderBy = { createdAt: 'desc' };
    }

    const [listings, total] = await Promise.all([
      this.prisma.room.findMany({
        where,
        include: {
          property: {
            select: {
              id: true,
              name: true,
              district: true,
              city: true,
              country: true,
              organization: { select: { currency: true } },
            },
          },
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.room.count({ where }),
    ]);

    const publicListings = listings.map((room) => this.toPublicListing(room));

    return {
      listings: publicListings,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit) || 0,
    };
  }

  async getPublicListing(roomId: string) {
    if (!(await this.featureFlags.isEnabled('public_vacancy_browse'))) {
      return null;
    }

    const room = await this.prisma.room.findFirst({
      where: {
        id: roomId,
        deletedAt: null,
        property: { deletedAt: null },
        OR: [{ listedForRent: true }, { readyToRent: true }],
      },
      include: {
        property: {
          select: {
            id: true,
            name: true,
            district: true,
            city: true,
            country: true,
            organization: { select: { currency: true } },
          },
        },
      },
    });

    if (!room) {
      return null;
    }

    return this.toPublicListing(room);
  }

  private toPublicListing(room: {
    id: string;
    roomNumber: string;
    category: PropertyCategory;
    floor: string | null;
    bedrooms: number;
    bathrooms: number;
    toilets: number;
    sizeSqm: number | null;
    isFurnished: boolean;
    monthlyRent: Prisma.Decimal;
    rentCurrency: Currency | null;
    securityDeposit: Prisma.Decimal | null;
    availableFrom: Date | null;
    attributes: Prisma.JsonValue;
    publicImages: string[];
    images: string[];
    publicDescription: string | null;
    createdAt: Date;
    listingExpiresAt: Date | null;
    property: {
      id: string;
      name: string;
      district: string | null;
      city: string | null;
      country: string;
      organization: { currency: Currency };
    };
  }) {
    const images =
      Array.isArray(room.publicImages) && room.publicImages.length > 0
        ? room.publicImages
        : room.images ?? [];

    const orgCurrency = room.property.organization?.currency ?? Currency.GHS;
    const currency = room.rentCurrency ?? orgCurrency;

    return {
      id: room.id,
      roomNumber: room.roomNumber,
      category: room.category,
      floor: room.floor,
      bedrooms: room.bedrooms,
      bathrooms: room.bathrooms,
      toilets: room.toilets,
      sizeSqm: room.sizeSqm,
      isFurnished: room.isFurnished,
      monthlyRent: room.monthlyRent.toString(),
      currency,
      organizationCurrency: orgCurrency,
      rentCurrencyOverride: room.rentCurrency,
      securityDeposit: room.securityDeposit?.toString() ?? null,
      availableFrom: room.availableFrom,
      attributes: room.attributes,
      images,
      description: room.publicDescription,
      listedAt: room.createdAt,
      listingExpiresAt: room.listingExpiresAt,
      property: {
        id: room.property.id,
        name: room.property.name,
        district: room.property.district,
        city: room.property.city,
        country: room.property.country,
      },
    };
  }

  async getListingWithUnlockStatus(roomId: string, userId?: string) {
    const publicListing = await this.getPublicListing(roomId);
    if (!publicListing) {
      return null;
    }

    let unlocked = false;
    let unlockDetails: {
      expiresAt: Date;
      contactInfo: { name: string; phone: string | null; email: string } | null;
      exactAddress: string | null;
      coordinates: Prisma.JsonValue;
      protectedImages: string[];
      protectedDescription: string | null;
    } | null = null;

    if (userId) {
      const unlock = await this.prisma.contactUnlock.findUnique({
        where: { seekerId_roomId: { seekerId: userId, roomId } },
      });

      if (unlock && unlock.expiresAt > new Date()) {
        unlocked = true;

        const room = await this.prisma.room.findFirst({
          where: { id: roomId, deletedAt: null },
          include: {
            listingContact: true,
            property: {
              include: {
                propertyManagers: { include: { user: true }, take: 1 },
                organization: {
                  include: {
                    members: {
                      where: { role: Role.PROPERTY_OWNER },
                      include: { user: true },
                      take: 1,
                    },
                  },
                },
              },
            },
          },
        });

        if (room) {
          let contact = room.listingContact;
          if (!contact && room.property.propertyManagers[0]) {
            contact = room.property.propertyManagers[0].user;
          }
          if (!contact && room.property.organization.members[0]) {
            contact = room.property.organization.members[0].user;
          }

          unlockDetails = {
            expiresAt: unlock.expiresAt,
            contactInfo: contact
              ? {
                  name: contact.fullName || 'Property Contact',
                  phone: contact.phone,
                  email: contact.email,
                }
              : null,
            exactAddress: room.exactAddress || room.property.address || null,
            coordinates: room.coordinates,
            protectedImages: room.protectedImages,
            protectedDescription: room.protectedDescription,
          };
        }
      }
    }

    return {
      ...publicListing,
      unlocked,
      unlockDetails,
    };
  }
}
