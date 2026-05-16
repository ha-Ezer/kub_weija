import { Controller, Get, Patch, Body, Param, HttpCode, HttpStatus, UseGuards } from '@nestjs/common';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';
import { CurrentUser } from '../common/decorators';
import { PlatformHealthService } from './platform-health.service';
import { PlatformTokenAnalyticsService } from './platform-token-analytics.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { UpdateFeatureFlagDto } from './dto/update-feature-flag.dto';

@Controller('admin/health')
@UseGuards(SuperAdminGuard)
export class AdminHealthController {
  constructor(private readonly health: PlatformHealthService) {}

  @Get()
  getSnapshot() {
    return this.health.snapshot();
  }
}

@Controller('admin/feature-flags')
@UseGuards(SuperAdminGuard)
export class AdminFeatureFlagsController {
  constructor(private readonly flags: FeatureFlagsService) {}

  @Get()
  list() {
    return this.flags.list();
  }

  @Patch(':key')
  @HttpCode(HttpStatus.OK)
  update(
    @Param('key') key: string,
    @Body() dto: UpdateFeatureFlagDto,
    @CurrentUser('sessionOwnerId') actorId: string,
  ) {
    return this.flags.set(key, dto.enabled, actorId);
  }
}

@Controller('admin/token-analytics')
@UseGuards(SuperAdminGuard)
export class AdminTokenAnalyticsController {
  constructor(private readonly tokenAnalytics: PlatformTokenAnalyticsService) {}

  @Get()
  summary() {
    return this.tokenAnalytics.getSummary();
  }
}
