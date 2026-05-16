import { Module } from '@nestjs/common';
import { AuthModule } from '../auth';
import { FeatureFlagsModule } from '../feature-flags';
import { PublicController } from './public.controller';
import { PublicService } from './public.service';

@Module({
  imports: [FeatureFlagsModule, AuthModule],
  controllers: [PublicController],
  providers: [PublicService],
  exports: [PublicService],
})
export class PublicModule {}
