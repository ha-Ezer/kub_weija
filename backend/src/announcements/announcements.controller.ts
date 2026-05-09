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
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementDto, UpdateAnnouncementDto } from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('announcements')
export class AnnouncementsController {
  constructor(private announcementsService: AnnouncementsService) {}

  @Post()
  async create(
    @Body() dto: CreateAnnouncementDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.announcementsService.create(dto, userId);
  }

  @Get()
  async findAllForUser(@CurrentUser('id') userId: string) {
    return this.announcementsService.findAllForUser(userId);
  }

  @Get('manage')
  async findAllForManagement(
    @Query('organizationId', ParseUUIDPipe) organizationId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.announcementsService.findAllForManagement(organizationId, userId);
  }

  @Post('publish-scheduled')
  async publishScheduled(@CurrentUser('id') userId: string) {
    return this.announcementsService.publishScheduled(userId);
  }

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.announcementsService.findOne(id, userId);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAnnouncementDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.announcementsService.update(id, dto, userId);
  }

  @Delete(':id')
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.announcementsService.delete(id, userId);
  }
}
