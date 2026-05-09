import { Controller, Get, Post, Param, UseGuards } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { QUEUE_NAMES, ScheduledJobType } from './jobs.constants';
import { SuperAdminGuard } from '../common/guards/super-admin.guard';

@Controller('admin/jobs')
@UseGuards(SuperAdminGuard)
export class JobsController {
  constructor(private jobsService: JobsService) {}

  @Get('queues')
  getQueues() {
    return Object.values(QUEUE_NAMES);
  }

  @Get('stats/:queue')
  getQueueStats(@Param('queue') queue: string) {
    return this.jobsService.getQueueStats(queue);
  }

  @Post('run/:type')
  runJobNow(@Param('type') type: string) {
    return this.jobsService.runScheduledJobNow(type as ScheduledJobType);
  }
}
