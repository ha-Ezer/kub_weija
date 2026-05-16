import { Body, Controller, Get, Post } from '@nestjs/common';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { TokensService } from './tokens.service';
import { PurchaseTokensDto } from './dto/purchase-tokens.dto';
import { Public, CurrentUser } from '../common/decorators';

@Controller('tokens')
export class TokensController {
  constructor(private readonly tokensService: TokensService) {}

  @Public()
  @SkipThrottle()
  @Get('packs')
  async getPacks() {
    return this.tokensService.getActivePacks();
  }

  @Get('balance')
  async getBalance(@CurrentUser('id') userId: string) {
    return this.tokensService.getBalance(userId);
  }

  @Post('purchase')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async purchaseTokens(
    @CurrentUser('id') userId: string,
    @Body() dto: PurchaseTokensDto,
  ) {
    return this.tokensService.purchaseTokens(userId, dto.packId, dto.paymentReference);
  }

  @Get('purchases')
  async getPurchaseHistory(@CurrentUser('id') userId: string) {
    return this.tokensService.getPurchaseHistory(userId);
  }
}
