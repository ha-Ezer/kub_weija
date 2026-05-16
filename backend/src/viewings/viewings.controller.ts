import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ViewingsService } from './viewings.service';
import { CreateViewingDto } from './dto/create-viewing.dto';
import { RespondViewingDto } from './dto/respond-viewing.dto';
import { CurrentUser } from '../common/decorators';

@Controller('viewings')
export class ViewingsController {
  constructor(private readonly viewingsService: ViewingsService) {}

  @Post()
  @Throttle({ default: { limit: 25, ttl: 60_000 } })
  async createViewing(@CurrentUser('id') userId: string, @Body() dto: CreateViewingDto) {
    return this.viewingsService.createViewingRequest(
      userId,
      dto.roomId,
      new Date(dto.proposedDate),
      dto.message,
    );
  }

  @Get('mine')
  async getMyViewings(@CurrentUser('id') userId: string) {
    return this.viewingsService.getSeekerViewings(userId);
  }

  @Get('received')
  async getReceivedViewings(@CurrentUser('id') userId: string) {
    return this.viewingsService.getReceivedViewings(userId);
  }

  @Patch(':id/respond')
  async respondToViewing(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RespondViewingDto,
  ) {
    return this.viewingsService.respondToViewing(
      id,
      userId,
      dto.status,
      dto.responseMessage,
      dto.counterDate ? new Date(dto.counterDate) : undefined,
    );
  }

  @Patch(':id/cancel')
  async cancelViewing(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.viewingsService.cancelViewing(id, userId);
  }

  @Patch(':id/complete')
  async completeViewing(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.viewingsService.completeViewing(id, userId);
  }
}
