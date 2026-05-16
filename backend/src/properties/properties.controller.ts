import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { PropertiesService } from './properties.service';
import {
  CreatePropertyDto,
  UpdatePropertyDto,
  PropertyQueryDto,
  UpdateManagerVisibilityDto,
} from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('properties')
export class PropertiesController {
  constructor(private propertiesService: PropertiesService) {}

  @Post()
  async create(@Body() dto: CreatePropertyDto, @CurrentUser('id') userId: string) {
    return this.propertiesService.create(dto, userId);
  }

  @Get()
  async findAll(@Query() query: PropertyQueryDto, @CurrentUser('id') userId: string) {
    return this.propertiesService.findAll(query, userId);
  }

  @Get(':id/stats')
  async getStats(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    await this.propertiesService.findOne(id, userId);
    return this.propertiesService.getPropertyStats(id);
  }

  @Get(':id/managers')
  async getManagers(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.propertiesService.getManagers(id, userId);
  }

  @Get(':id/listing-contacts')
  async getListingContacts(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.propertiesService.getListingContactCandidates(id, userId);
  }

  @Put(':id/managers/:managerId/visibility')
  async updateManagerVisibility(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('managerId', ParseUUIDPipe) managerId: string,
    @Body() dto: UpdateManagerVisibilityDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.propertiesService.updateManagerVisibility(id, managerId, dto, userId);
  }

  @Delete(':id/managers/:managerId')
  async removeManager(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('managerId', ParseUUIDPipe) managerId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.propertiesService.removeManager(id, managerId, userId);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.propertiesService.findOne(id, userId);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePropertyDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.propertiesService.update(id, dto, userId);
  }

  @Delete(':id')
  async delete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.propertiesService.delete(id, userId);
  }
}
