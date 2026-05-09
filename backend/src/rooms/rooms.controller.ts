import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Res,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { Response } from 'express';
import { RoomsService } from './rooms.service';
import { CreateRoomDto, UpdateRoomDto, RoomQueryDto } from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('rooms')
export class RoomsController {
  constructor(private roomsService: RoomsService) {}

  @Post()
  async create(@Body() dto: CreateRoomDto, @CurrentUser('id') userId: string) {
    return this.roomsService.create(dto, userId);
  }

  @Get('export')
  async exportCsv(
    @Query('propertyId') propertyId: string,
    @CurrentUser('id') userId: string,
    @Res() res: Response,
  ) {
    const csv = await this.roomsService.exportCsv(propertyId, userId);
    const filename = `rooms_${new Date().toISOString().split('T')[0]}.csv`;
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }

  @Get()
  async findAll(@Query() query: RoomQueryDto, @CurrentUser('id') userId: string) {
    return this.roomsService.findAll(query, userId);
  }

  @Get(':id/history')
  async getHistory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.roomsService.getHistory(id, userId);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.roomsService.findOne(id, userId);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoomDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.roomsService.update(id, dto, userId);
  }

  @Delete(':id')
  async delete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.roomsService.delete(id, userId);
  }
}
