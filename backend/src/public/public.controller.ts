import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PublicService, PublicVacancySort } from './public.service';
import { Public } from '../common/decorators';
import { ListingQueryDto } from './dto/listing-query.dto';
import type { JwtPayload } from '../auth/strategies/jwt.strategy';

@Controller('public')
@Public()
@Throttle({ default: { limit: 100, ttl: 60_000 } })
export class PublicController {
  constructor(
    private publicService: PublicService,
    private jwtService: JwtService,
  ) {}

  @Get('listings')
  async searchListings(@Query() query: ListingQueryDto) {
    return this.publicService.searchListings(query);
  }

  @Get('listings/:roomId/full')
  async getListingFull(@Param('roomId', ParseUUIDPipe) roomId: string, @Req() req: Request) {
    let userId: string | undefined;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const token = authHeader.slice(7);
        const payload = this.jwtService.verify<JwtPayload>(token);
        userId = payload.sub;
      } catch {
        // optional auth: ignore invalid token
      }
    }

    const listing = await this.publicService.getListingWithUnlockStatus(roomId, userId);
    if (!listing) {
      throw new NotFoundException('Listing not found');
    }
    return listing;
  }

  @Get('listings/:roomId')
  async getPublicListing(@Param('roomId', ParseUUIDPipe) roomId: string) {
    const listing = await this.publicService.getPublicListing(roomId);
    if (!listing) {
      throw new NotFoundException('Listing not found');
    }
    return listing;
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
      isFurnished:
        isFurnished === undefined ? undefined : isFurnished === 'true',
      minSize: minSize ? Number(minSize) : undefined,
      maxSize: maxSize ? Number(maxSize) : undefined,
      amenities: amenities ? amenities.split(',').map((a) => a.trim()) : undefined,
      sortBy: sortBy as PublicVacancySort | undefined,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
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
