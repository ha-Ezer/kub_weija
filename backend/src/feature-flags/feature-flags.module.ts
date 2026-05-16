import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma';
import { FeatureFlagsService } from './feature-flags.service';

@Module({
  imports: [PrismaModule],
  providers: [FeatureFlagsService],
  exports: [FeatureFlagsService],
})
export class FeatureFlagsModule {}
