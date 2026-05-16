import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { CurrentUser } from '../common/decorators';

@Controller('notifications')
export class NotificationsController {
  constructor(private notificationsService: NotificationsService) {}

  /** Register specific routes before the generic list route. */
  @Get('count')
  async getUnreadCount(
    @CurrentUser('id') userId: string,
    @Query('type') type?: string,
  ) {
    const count = await this.notificationsService.getUnreadCount(userId, type);
    return { count };
  }

  @Get()
  async findAll(
    @CurrentUser('id') userId: string,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    return this.notificationsService.findAllForUser(
      userId,
      unreadOnly === 'true' || unreadOnly === '1',
    );
  }

  @Delete()
  async clearAll(@CurrentUser('id') userId: string) {
    return this.notificationsService.clearAllForUser(userId);
  }

  @Post('read-all')
  async markAllAsRead(@CurrentUser('id') userId: string) {
    return this.notificationsService.markAllAsRead(userId);
  }

  @Post(':id/read')
  async markAsRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.notificationsService.markAsRead(id, userId);
  }
}
