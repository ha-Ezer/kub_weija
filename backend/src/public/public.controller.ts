import { Controller, Get, Param, Query, ParseUUIDPipe } from '@nestjs/common';
import { PublicService, PublicVacancySort } from './public.service';
import { Public } from '../common/decorators';

@Controller('public')
@Public()
export class PublicController {
  constructor(private publicService: PublicService) {}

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
