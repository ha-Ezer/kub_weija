import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { UnlocksService } from './unlocks.service';
import { UnlockContactDto } from './dto/unlock-contact.dto';
import { CurrentUser } from '../common/decorators';

@Controller('unlocks')
export class UnlocksController {
  constructor(private readonly unlocksService: UnlocksService) {}

  @Post()
  @Throttle({ default: { limit: 25, ttl: 60_000 } })
  async unlockContact(@CurrentUser('id') userId: string, @Body() dto: UnlockContactDto) {
    return this.unlocksService.unlockContact(userId, dto.roomId);
  }

  @Get()
  async getMyUnlocks(@CurrentUser('id') userId: string) {
    return this.unlocksService.getUserUnlocks(userId);
  }

  @Get('check/:roomId')
  async checkUnlock(@CurrentUser('id') userId: string, @Param('roomId', ParseUUIDPipe) roomId: string) {
    return this.unlocksService.checkUnlock(userId, roomId);
  }

  @Get('details/:roomId')
  async getUnlockDetails(@CurrentUser('id') userId: string, @Param('roomId', ParseUUIDPipe) roomId: string) {
    return this.unlocksService.getUnlockDetails(userId, roomId);
  }
}
