import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { TicketsService } from './tickets.service';
import {
  CreateTicketDto,
  UpdateTicketDto,
  TicketQueryDto,
  UpdateTicketStatusDto,
  CreateCommentDto,
  TicketAttachmentUrlDto,
} from './dto';
import { CurrentUser } from '../common/decorators';

@Controller('tickets')
export class TicketsController {
  constructor(private ticketsService: TicketsService) {}

  @Post()
  async create(@Body() dto: CreateTicketDto, @CurrentUser('id') userId: string) {
    return this.ticketsService.create(dto, userId);
  }

  @Get()
  async findAll(@Query() query: TicketQueryDto, @CurrentUser('id') userId: string) {
    return this.ticketsService.findAll(query, userId);
  }

  @Get('grouped')
  async findAllGrouped(
    @Query('propertyId', ParseUUIDPipe) propertyId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.findAllGrouped(propertyId, userId);
  }

  @Get('my')
  async getMyTickets(@CurrentUser('id') userId: string) {
    return this.ticketsService.getMyTickets(userId);
  }

  @Get(':id/comments')
  async getComments(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.ticketsService.getComments(id, userId);
  }

  @Get(':id')
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.ticketsService.findOne(id, userId);
  }

  @Put(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTicketDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.update(id, dto, userId);
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTicketStatusDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.updateStatus(id, body.status, userId);
  }

  @Post(':id/comments')
  async addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.addComment(id, dto, userId);
  }

  @Delete(':id/comments/:commentId')
  async deleteComment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('commentId', ParseUUIDPipe) commentId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.deleteComment(id, commentId, userId);
  }

  @Post(':id/attachments')
  async addAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TicketAttachmentUrlDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.addAttachment(id, body.fileUrl, userId);
  }

  @Delete(':id/attachments')
  async removeAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: TicketAttachmentUrlDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.ticketsService.removeAttachment(id, body.fileUrl, userId);
  }

  @Delete(':id')
  async delete(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string) {
    return this.ticketsService.delete(id, userId);
  }
}
