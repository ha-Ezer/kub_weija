import { Module } from '@nestjs/common';
import { TenanciesController } from './tenancies.controller';
import { TenanciesService } from './tenancies.service';
import { NotificationsModule } from '../notifications';
import { UploadsModule } from '../uploads';

@Module({
  imports: [NotificationsModule, UploadsModule],
  controllers: [TenanciesController],
  providers: [TenanciesService],
  exports: [TenanciesService],
})
export class TenanciesModule {}
