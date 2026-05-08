# WU-023: Background Jobs (BullMQ)

## Objective
Set up BullMQ with Redis for background job processing, including scheduled tasks like expiring vacancies and sending reminder emails.

## Prerequisites
- WU-003 completed (Docker with Redis)
- WU-015 completed (Notifications)

## Context
Background jobs handle:
- Sending emails asynchronously
- Expiring old vacancy ads
- Sending tenancy expiration reminders
- Processing scheduled announcements
- Cleaning up old data

---

## Step-by-Step Instructions

### Step 1: Install BullMQ

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
npm install @nestjs/bullmq bullmq ioredis
```

### Step 2: Create jobs module structure

```bash
mkdir -p src/jobs/processors
```

### Step 3: Configure BullMQ module

Create file: `backend/src/jobs/jobs.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { EmailProcessor } from './processors/email.processor';
import { ScheduledProcessor } from './processors/scheduled.processor';
import { JobsService } from './jobs.service';
import { NotificationsModule } from '../notifications';
import { PrismaModule } from '../prisma';

// Queue names
export const QUEUE_NAMES = {
  EMAIL: 'email',
  SCHEDULED: 'scheduled',
  NOTIFICATIONS: 'notifications',
};

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        connection: {
          host: configService.get('REDIS_HOST', 'localhost'),
          port: configService.get('REDIS_PORT', 6379),
        },
        defaultJobOptions: {
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 1000,
          },
          removeOnComplete: 100, // Keep last 100 completed jobs
          removeOnFail: 500, // Keep last 500 failed jobs
        },
      }),
      inject: [ConfigService],
    }),
    BullModule.registerQueue(
      { name: QUEUE_NAMES.EMAIL },
      { name: QUEUE_NAMES.SCHEDULED },
      { name: QUEUE_NAMES.NOTIFICATIONS },
    ),
    NotificationsModule,
    PrismaModule,
  ],
  providers: [EmailProcessor, ScheduledProcessor, JobsService],
  exports: [JobsService, BullModule],
})
export class JobsModule {}
```

### Step 4: Create email processor

Create file: `backend/src/jobs/processors/email.processor.ts`

```typescript
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { Resend } from 'resend';

interface EmailJobData {
  to: string;
  subject: string;
  html: string;
  from?: string;
}

@Processor('email')
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);
  private resend: Resend;
  private fromEmail: string;

  constructor() {
    super();
    this.resend = new Resend(process.env.RESEND_API_KEY);
    this.fromEmail = process.env.FROM_EMAIL || 'noreply@tenancy360.com';
  }

  async process(job: Job<EmailJobData>): Promise<any> {
    this.logger.log(`Processing email job ${job.id} to ${job.data.to}`);

    try {
      const result = await this.resend.emails.send({
        from: job.data.from || this.fromEmail,
        to: job.data.to,
        subject: job.data.subject,
        html: job.data.html,
      });

      this.logger.log(`Email sent successfully: ${result.data?.id}`);
      return { success: true, messageId: result.data?.id };
    } catch (error) {
      this.logger.error(`Failed to send email to ${job.data.to}:`, error);
      throw error; // Will trigger retry
    }
  }
}
```

### Step 5: Create scheduled processor

Create file: `backend/src/jobs/processors/scheduled.processor.ts`

```typescript
import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { PrismaService } from '../../prisma';
import { NotificationsService, NotificationType, NotificationChannel } from '../../notifications';

type JobType =
  | 'expire-vacancy-ads'
  | 'send-tenancy-reminders'
  | 'publish-scheduled-announcements'
  | 'cleanup-old-notifications';

interface ScheduledJobData {
  type: JobType;
  data?: any;
}

@Processor('scheduled')
export class ScheduledProcessor extends WorkerHost {
  private readonly logger = new Logger(ScheduledProcessor.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {
    super();
  }

  async process(job: Job<ScheduledJobData>): Promise<any> {
    this.logger.log(`Processing scheduled job: ${job.data.type}`);

    switch (job.data.type) {
      case 'expire-vacancy-ads':
        return this.expireVacancyAds();
      case 'send-tenancy-reminders':
        return this.sendTenancyReminders();
      case 'publish-scheduled-announcements':
        return this.publishScheduledAnnouncements();
      case 'cleanup-old-notifications':
        return this.cleanupOldNotifications();
      default:
        this.logger.warn(`Unknown job type: ${job.data.type}`);
    }
  }

  /**
   * Expire old vacancy ads
   */
  private async expireVacancyAds() {
    const result = await this.prisma.vacancyAd.updateMany({
      where: {
        status: 'ACTIVE',
        advertisedUntil: { lt: new Date() },
      },
      data: { status: 'EXPIRED' },
    });

    // Update related rooms
    const expiredAds = await this.prisma.vacancyAd.findMany({
      where: { status: 'EXPIRED' },
      select: { roomId: true },
    });

    for (const ad of expiredAds) {
      await this.prisma.room.update({
        where: { id: ad.roomId },
        data: { advertisedUntil: null },
      });
    }

    this.logger.log(`Expired ${result.count} vacancy ads`);
    return { expired: result.count };
  }

  /**
   * Send tenancy expiration reminders
   */
  private async sendTenancyReminders() {
    const reminderDays = [30, 14, 7, 3, 1]; // Days before expiration to remind
    const now = new Date();
    let totalSent = 0;

    for (const days of reminderDays) {
      const targetDate = new Date(now);
      targetDate.setDate(targetDate.getDate() + days);
      targetDate.setHours(0, 0, 0, 0);

      const nextDay = new Date(targetDate);
      nextDay.setDate(nextDay.getDate() + 1);

      // Find tenancies expiring on target date
      const tenancies = await this.prisma.tenancy.findMany({
        where: {
          status: 'ACTIVE',
          endDate: {
            gte: targetDate,
            lt: nextDay,
          },
        },
        include: {
          tenant: { select: { id: true, fullName: true, email: true } },
          room: {
            select: {
              roomNumber: true,
              property: { select: { name: true } },
            },
          },
        },
      });

      for (const tenancy of tenancies) {
        await this.notificationsService.create({
          userId: tenancy.tenantId,
          type: NotificationType.TENANCY_EXPIRING,
          title: `Tenancy Expiring in ${days} Day${days > 1 ? 's' : ''}`,
          message: `Your tenancy for ${tenancy.room.roomNumber} at ${tenancy.room.property.name} expires on ${tenancy.endDate.toLocaleDateString()}`,
          linkUrl: '/tenancies/my',
          channel: days <= 7 ? NotificationChannel.BOTH : NotificationChannel.IN_APP,
          metadata: {
            tenancyId: tenancy.id,
            daysRemaining: days,
            endDate: tenancy.endDate.toISOString(),
          },
        });
        totalSent++;
      }
    }

    this.logger.log(`Sent ${totalSent} tenancy reminders`);
    return { sent: totalSent };
  }

  /**
   * Publish scheduled announcements
   */
  private async publishScheduledAnnouncements() {
    const toPublish = await this.prisma.announcement.findMany({
      where: {
        isPublished: false,
        publishAt: { lte: new Date() },
      },
    });

    for (const announcement of toPublish) {
      await this.prisma.announcement.update({
        where: { id: announcement.id },
        data: { isPublished: true },
      });

      // TODO: Notify recipients (reuse from announcements service)
    }

    this.logger.log(`Published ${toPublish.length} scheduled announcements`);
    return { published: toPublish.length };
  }

  /**
   * Cleanup old notifications
   */
  private async cleanupOldNotifications() {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90); // 90 days

    const result = await this.prisma.notification.deleteMany({
      where: {
        createdAt: { lt: cutoffDate },
        readAt: { not: null }, // Only delete read notifications
      },
    });

    this.logger.log(`Cleaned up ${result.count} old notifications`);
    return { deleted: result.count };
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job, error: Error) {
    this.logger.error(
      `Job ${job.id} (${job.data.type}) failed after ${job.attemptsMade} attempts:`,
      error,
    );
  }
}
```

### Step 6: Create jobs service

Create file: `backend/src/jobs/jobs.service.ts`

```typescript
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUE_NAMES } from './jobs.module';

@Injectable()
export class JobsService implements OnModuleInit {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.EMAIL) private emailQueue: Queue,
    @InjectQueue(QUEUE_NAMES.SCHEDULED) private scheduledQueue: Queue,
  ) {}

  async onModuleInit() {
    // Set up repeating jobs
    await this.setupScheduledJobs();
  }

  /**
   * Set up scheduled/repeating jobs
   */
  private async setupScheduledJobs() {
    // Expire vacancy ads - every hour
    await this.scheduledQueue.add(
      'expire-vacancy-ads',
      { type: 'expire-vacancy-ads' },
      {
        repeat: { pattern: '0 * * * *' }, // Every hour
        jobId: 'expire-vacancy-ads', // Prevent duplicates
      },
    );

    // Send tenancy reminders - every day at 9 AM
    await this.scheduledQueue.add(
      'send-tenancy-reminders',
      { type: 'send-tenancy-reminders' },
      {
        repeat: { pattern: '0 9 * * *' }, // 9 AM daily
        jobId: 'send-tenancy-reminders',
      },
    );

    // Publish scheduled announcements - every 15 minutes
    await this.scheduledQueue.add(
      'publish-scheduled-announcements',
      { type: 'publish-scheduled-announcements' },
      {
        repeat: { pattern: '*/15 * * * *' }, // Every 15 minutes
        jobId: 'publish-scheduled-announcements',
      },
    );

    // Cleanup old notifications - every day at 3 AM
    await this.scheduledQueue.add(
      'cleanup-old-notifications',
      { type: 'cleanup-old-notifications' },
      {
        repeat: { pattern: '0 3 * * *' }, // 3 AM daily
        jobId: 'cleanup-old-notifications',
      },
    );

    this.logger.log('Scheduled jobs initialized');
  }

  /**
   * Queue an email to be sent
   */
  async queueEmail(to: string, subject: string, html: string, from?: string) {
    const job = await this.emailQueue.add('send-email', {
      to,
      subject,
      html,
      from,
    });

    this.logger.log(`Email queued: ${job.id} to ${to}`);
    return job;
  }

  /**
   * Queue a scheduled job to run immediately
   */
  async runScheduledJobNow(
    type: 'expire-vacancy-ads' | 'send-tenancy-reminders' | 'publish-scheduled-announcements' | 'cleanup-old-notifications',
  ) {
    const job = await this.scheduledQueue.add(`${type}-manual`, { type });
    this.logger.log(`Manual scheduled job queued: ${job.id} (${type})`);
    return job;
  }

  /**
   * Get queue stats
   */
  async getQueueStats(queueName: string) {
    const queue = queueName === QUEUE_NAMES.EMAIL ? this.emailQueue : this.scheduledQueue;

    const [waiting, active, completed, failed, delayed] = await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
      queue.getDelayedCount(),
    ]);

    return { waiting, active, completed, failed, delayed };
  }
}
```

### Step 7: Create jobs controller (for admin)

Create file: `backend/src/jobs/jobs.controller.ts`

```typescript
import { Controller, Get, Post, Param, UseGuards } from '@nestjs/common';
import { JobsService, QUEUE_NAMES } from './jobs.module';
import { SuperAdminGuard } from '../users/guards/super-admin.guard';

@Controller('admin/jobs')
@UseGuards(SuperAdminGuard)
export class JobsController {
  constructor(private jobsService: JobsService) {}

  @Get('stats/:queue')
  async getQueueStats(@Param('queue') queue: string) {
    return this.jobsService.getQueueStats(queue);
  }

  @Post('run/:type')
  async runJobNow(@Param('type') type: string) {
    return this.jobsService.runScheduledJobNow(type as any);
  }

  @Get('queues')
  async getQueues() {
    return Object.values(QUEUE_NAMES);
  }
}
```

Don't forget to add `JobsController` to the providers and controllers in `JobsModule`.

### Step 8: Update .env.example

Add to `backend/.env.example`:

```env
# Redis (for BullMQ)
REDIS_HOST=localhost
REDIS_PORT=6379
```

### Step 9: Update notifications service to use queue

Update `backend/src/notifications/notifications.service.ts` to use the job queue:

```typescript
import { JobsService } from '../jobs';

constructor(
  private prisma: PrismaService,
  private jobsService: JobsService,
) {
  // ...
}

// Replace direct email sending with queue:
private async sendEmail(to: string, dto: CreateNotificationDto) {
  const html = this.getEmailTemplate(dto.type, dto.metadata || {});
  if (!html) return;

  // Queue instead of sending directly
  await this.jobsService.queueEmail(to, dto.title, html);
}
```

### Step 10: Update app.module.ts

Add JobsModule to imports.

---

## API Endpoints (Admin Only)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/admin/jobs/queues` | SuperAdmin | List queues |
| GET | `/api/admin/jobs/stats/:queue` | SuperAdmin | Queue statistics |
| POST | `/api/admin/jobs/run/:type` | SuperAdmin | Run job manually |

---

## Scheduled Jobs Summary

| Job | Schedule | Description |
|-----|----------|-------------|
| expire-vacancy-ads | Hourly | Expire old ads |
| send-tenancy-reminders | 9 AM daily | Expiration reminders |
| publish-scheduled-announcements | Every 15 min | Publish announcements |
| cleanup-old-notifications | 3 AM daily | Clean old notifications |

---

## Acceptance Criteria

- [ ] Emails sent via queue
- [ ] Scheduled jobs run on time
- [ ] Retry logic works
- [ ] Admin can view queue stats
- [ ] Admin can trigger jobs manually

---

## Next Work Unit

Proceed to **WU-025: Auth Pages - Login/Register**
