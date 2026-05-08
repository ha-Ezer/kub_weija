# WU-021: Public Vacancy API

## Objective
Create a clean public API for vacancy listings that can be consumed by agents without authentication.

## Prerequisites
- WU-020 completed

## Context
The public vacancy API allows real estate agents and the public to browse available rooms without logging in. Authentication is only required for bidding.

---

## Step-by-Step Instructions

### Step 1: Create public module

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/public/dto
```

### Step 2: Create public API service

Create file: `backend/src/public/public.service.ts`

```typescript
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma';

interface VacancySearchParams {
  city?: string;
  minRent?: number;
  maxRent?: number;
  bedrooms?: number;
  bathrooms?: number;
  isFurnished?: boolean;
  minSize?: number;
  maxSize?: number;
  amenities?: string[];
  sortBy?: 'rent_asc' | 'rent_desc' | 'newest' | 'size';
  page?: number;
  limit?: number;
}

@Injectable()
export class PublicService {
  constructor(private prisma: PrismaService) {}

  /**
   * Search vacancies with filters
   */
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

    // Build where clause
    const where: any = {
      status: 'ACTIVE',
      advertisedUntil: { gt: new Date() },
      room: {
        deletedAt: null,
        tenancies: { none: { status: 'ACTIVE' } },
      },
    };

    if (city) {
      where.room = {
        ...where.room,
        property: { city: { equals: city, mode: 'insensitive' } },
      };
    }

    if (minRent !== undefined || maxRent !== undefined) {
      where.askingRent = {};
      if (minRent !== undefined) where.askingRent.gte = minRent;
      if (maxRent !== undefined) where.askingRent.lte = maxRent;
    }

    if (bedrooms !== undefined) {
      where.room = { ...where.room, bedrooms: { gte: bedrooms } };
    }

    if (bathrooms !== undefined) {
      where.room = { ...where.room, bathrooms: { gte: bathrooms } };
    }

    if (isFurnished !== undefined) {
      where.room = { ...where.room, isFurnished };
    }

    if (minSize !== undefined || maxSize !== undefined) {
      where.room = { ...where.room, sizeSqm: {} };
      if (minSize !== undefined) where.room.sizeSqm.gte = minSize;
      if (maxSize !== undefined) where.room.sizeSqm.lte = maxSize;
    }

    // Sort options
    let orderBy: any = { createdAt: 'desc' };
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

    // Post-filter amenities if specified
    let filteredVacancies = vacancies;
    if (amenities && amenities.length > 0) {
      filteredVacancies = vacancies.filter((v) => {
        const roomAmenities = v.room.amenities as string[];
        const propertyAmenities = v.room.property.amenities as string[];
        const allAmenities = [...roomAmenities, ...propertyAmenities].map((a) =>
          a.toLowerCase(),
        );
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
        totalPages: Math.ceil(total / limit),
      },
      filters: {
        cities: await this.getAvailableCities(),
      },
    };
  }

  /**
   * Get single vacancy detail
   */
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

    if (vacancy.status !== 'ACTIVE') {
      throw new NotFoundException('Vacancy is no longer available');
    }

    if (vacancy.advertisedUntil && vacancy.advertisedUntil < new Date()) {
      throw new NotFoundException('Vacancy has expired');
    }

    // Calculate commission display
    const commissionDisplay = vacancy.isCommissionPercentage
      ? `${vacancy.agentCommission}% of first month rent`
      : `${vacancy.agentCommission} fixed`;

    return {
      ...vacancy,
      commissionDisplay,
      bidCount: vacancy._count.bids,
      _count: undefined,
    };
  }

  /**
   * Get featured vacancies (for homepage)
   */
  async getFeaturedVacancies(limit = 6) {
    return this.prisma.vacancyAd.findMany({
      where: {
        status: 'ACTIVE',
        advertisedUntil: { gt: new Date() },
        room: { deletedAt: null },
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

  /**
   * Get available cities for filter
   */
  async getAvailableCities() {
    const properties = await this.prisma.property.findMany({
      where: {
        deletedAt: null,
        rooms: {
          some: {
            deletedAt: null,
            vacancyAds: {
              some: {
                status: 'ACTIVE',
                advertisedUntil: { gt: new Date() },
              },
            },
          },
        },
      },
      select: { city: true },
      distinct: ['city'],
    });

    return properties.map((p) => p.city).filter(Boolean);
  }

  /**
   * Get vacancy statistics (public)
   */
  async getPublicStats() {
    const [totalVacancies, cities, avgRent] = await Promise.all([
      this.prisma.vacancyAd.count({
        where: {
          status: 'ACTIVE',
          advertisedUntil: { gt: new Date() },
        },
      }),
      this.getAvailableCities(),
      this.prisma.vacancyAd.aggregate({
        where: {
          status: 'ACTIVE',
          advertisedUntil: { gt: new Date() },
        },
        _avg: { askingRent: true },
      }),
    ]);

    return {
      totalVacancies,
      citiesCount: cities.length,
      averageRent: Math.round(avgRent._avg.askingRent || 0),
    };
  }
}
```

### Step 3: Create public controller

Create file: `backend/src/public/public.controller.ts`

```typescript
import { Controller, Get, Param, Query, ParseUUIDPipe } from '@nestjs/common';
import { PublicService } from './public.service';
import { Public } from '../common/decorators';

@Controller('public')
@Public() // All endpoints are public
export class PublicController {
  constructor(private publicService: PublicService) {}

  @Get('vacancies')
  async searchVacancies(
    @Query('city') city?: string,
    @Query('minRent') minRent?: string,
    @Query('maxRent') maxRent?: string,
    @Query('bedrooms') bedrooms?: string,
    @Query('bathrooms') bathrooms?: string,
    @Query('isFurnished') isFurnished?: string,
    @Query('minSize') minSize?: string,
    @Query('maxSize') maxSize?: string,
    @Query('amenities') amenities?: string,
    @Query('sortBy') sortBy?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.publicService.searchVacancies({
      city,
      minRent: minRent ? Number(minRent) : undefined,
      maxRent: maxRent ? Number(maxRent) : undefined,
      bedrooms: bedrooms ? Number(bedrooms) : undefined,
      bathrooms: bathrooms ? Number(bathrooms) : undefined,
      isFurnished: isFurnished ? isFurnished === 'true' : undefined,
      minSize: minSize ? Number(minSize) : undefined,
      maxSize: maxSize ? Number(maxSize) : undefined,
      amenities: amenities ? amenities.split(',') : undefined,
      sortBy: sortBy as any,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Get('vacancies/featured')
  async getFeaturedVacancies(@Query('limit') limit?: string) {
    return this.publicService.getFeaturedVacancies(
      limit ? Number(limit) : undefined,
    );
  }

  @Get('vacancies/:id')
  async getVacancyDetail(@Param('id', ParseUUIDPipe) id: string) {
    return this.publicService.getVacancyDetail(id);
  }

  @Get('stats')
  async getPublicStats() {
    return this.publicService.getPublicStats();
  }

  @Get('cities')
  async getAvailableCities() {
    return this.publicService.getAvailableCities();
  }
}
```

### Step 4: Create public module

Create file: `backend/src/public/public.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { PublicController } from './public.controller';
import { PublicService } from './public.service';

@Module({
  controllers: [PublicController],
  providers: [PublicService],
  exports: [PublicService],
})
export class PublicModule {}
```

Create file: `backend/src/public/index.ts`

```typescript
export * from './public.module';
export * from './public.service';
```

### Step 5: Update app.module.ts

Add PublicModule to imports.

---

## API Endpoints (All Public)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/public/vacancies` | Search vacancies |
| GET | `/api/public/vacancies/featured` | Featured listings |
| GET | `/api/public/vacancies/:id` | Vacancy detail |
| GET | `/api/public/stats` | Public statistics |
| GET | `/api/public/cities` | Available cities |

---

## Query Parameters for Search

| Parameter | Type | Description |
|-----------|------|-------------|
| `city` | string | Filter by city |
| `minRent` | number | Minimum rent |
| `maxRent` | number | Maximum rent |
| `bedrooms` | number | Minimum bedrooms |
| `bathrooms` | number | Minimum bathrooms |
| `isFurnished` | boolean | Furnished only |
| `minSize` | number | Minimum size (sqm) |
| `maxSize` | number | Maximum size (sqm) |
| `amenities` | string | Comma-separated amenities |
| `sortBy` | string | rent_asc, rent_desc, newest, size |
| `page` | number | Page number |
| `limit` | number | Results per page |

---

## Response Example

```json
{
  "vacancies": [
    {
      "id": "uuid",
      "askingRent": 1500,
      "agentCommission": 10,
      "isCommissionPercentage": true,
      "allowBidding": true,
      "room": {
        "bedrooms": 2,
        "bathrooms": 1,
        "sizeSqm": 45,
        "isFurnished": true,
        "amenities": ["AC", "Parking"],
        "images": ["url1", "url2"],
        "property": {
          "name": "Sunset Apartments",
          "city": "Accra",
          "address": "123 Main St"
        }
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 45,
    "totalPages": 3
  },
  "filters": {
    "cities": ["Accra", "Kumasi", "Tema"]
  }
}
```

---

## Acceptance Criteria

- [ ] No authentication required
- [ ] All filters work correctly
- [ ] Sorting options work
- [ ] Expired vacancies excluded
- [ ] Sensitive data not exposed

---

## Next Work Unit

Proceed to **WU-022: Agent Dashboard API**
