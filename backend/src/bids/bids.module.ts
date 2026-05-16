import { Module } from '@nestjs/common';
import { BidsController } from './bids.controller';
import { BidsService } from './bids.service';
import { NotificationsModule } from '../notifications';
import { FeatureFlagsModule } from '../feature-flags';
import { TenanciesModule } from '../tenancies';

@Module({
  imports: [NotificationsModule, TenanciesModule, FeatureFlagsModule],
  controllers: [BidsController],
  providers: [BidsService],
  exports: [BidsService],
})
export class BidsModule {}
