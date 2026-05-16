import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma';
import { JobsModule } from '../jobs';
import { FeatureFlagsModule } from '../feature-flags';
import { PlatformHealthService } from './platform-health.service';
import { PlatformTokenAnalyticsService } from './platform-token-analytics.service';
import { AdminHealthController, AdminFeatureFlagsController, AdminTokenAnalyticsController } from './admin-platform.controller';

@Module({
  imports: [PrismaModule, JobsModule, FeatureFlagsModule],
  controllers: [AdminHealthController, AdminFeatureFlagsController, AdminTokenAnalyticsController],
  providers: [PlatformHealthService, PlatformTokenAnalyticsService],
})
export class AdminPlatformModule {}
