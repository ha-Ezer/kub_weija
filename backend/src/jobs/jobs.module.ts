import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EmailProcessor } from './processors/email.processor';
import { ScheduledProcessor } from './processors/scheduled.processor';
import { JobsService } from './jobs.service';
import { JobsController } from './jobs.controller';
import { NotificationsModule } from '../notifications';
import { VacanciesModule } from '../vacancies';
import { QUEUE_NAMES } from './jobs.constants';

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => {
        const url = config.get<string>('REDIS_URL')?.trim();
        return {
          connection: url
            ? { url }
            : {
                host: config.get<string>('REDIS_HOST', 'localhost'),
                port: Number(config.get<string>('REDIS_PORT', '6379')),
              },
          defaultJobOptions: {
            attempts: 3,
            backoff: { type: 'exponential', delay: 1000 },
            removeOnComplete: 100,
            removeOnFail: 500,
          },
        };
      },
      inject: [ConfigService],
    }),
    BullModule.registerQueue(
      { name: QUEUE_NAMES.EMAIL },
      { name: QUEUE_NAMES.SCHEDULED },
    ),
    NotificationsModule,
    VacanciesModule,
  ],
  controllers: [JobsController],
  providers: [EmailProcessor, ScheduledProcessor, JobsService],
  exports: [JobsService, BullModule],
})
export class JobsModule {}
