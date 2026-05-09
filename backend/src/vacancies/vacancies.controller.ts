import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Param,
  Query,
  Body,
  ParseUUIDPipe,
} from '@nestjs/common';
import { VacanciesService } from './vacancies.service';
import {
  VacancyQueryDto,
  SetRoomReadyDto,
  CreateVacancyAdDto,
  UpdateVacancyAdDto,
} from './dto';
import { CurrentUser, Public } from '../common/decorators';

@Controller('vacancies')
export class VacanciesController {
  constructor(private vacanciesService: VacanciesService) {}

  @Get('property/:propertyId')
  async findForProperty(
    @Param('propertyId', ParseUUIDPipe) propertyId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.findForProperty(propertyId, userId);
  }

  @Get('manage')
  async findAllForManagement(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.findAllForManagement(organizationId, userId);
  }

  @Get('ready-rooms')
  async findReadyToRentRooms(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.findReadyToRentRooms(organizationId, userId);
  }

  @Get('stats')
  async getVacancyStats(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.getVacancyStats(organizationId, userId);
  }

  @Public()
  @Get('public/:id')
  async findOnePublic(@Param('id', ParseUUIDPipe) id: string) {
    return this.vacanciesService.findOnePublic(id);
  }

  @Public()
  @Get('public')
  async findPublicVacancies(@Query() query: VacancyQueryDto) {
    return this.vacanciesService.findPublicVacancies(query);
  }

  @Get()
  async findMarket(
    @Query() query: VacancyQueryDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.findMarketVacancies(query, userId);
  }

  @Post('rooms/:roomId/ready')
  async markReadyToRent(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.markReadyToRent(roomId, userId);
  }

  @Post('rooms/:roomId/not-ready')
  async markNotReadyToRent(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.markNotReadyToRent(roomId, userId);
  }

  @Patch('rooms/:roomId/ready')
  async setRoomReady(
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Body() dto: SetRoomReadyDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.setRoomReadyToRent(roomId, dto, userId);
  }

  @Post('ads')
  async createAd(
    @Body() dto: CreateVacancyAdDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.createAd(dto, userId);
  }

  @Put('ads/:id')
  async updateAd(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVacancyAdDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.vacanciesService.updateAd(id, dto, userId);
  }
}
