import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUE_NAMES, ScheduledJobType } from './jobs.constants';
import type { EmailJobData } from './processors/email.processor';
import type { ScheduledJobData } from './processors/scheduled.processor';

@Injectable()
export class JobsService implements OnModuleInit {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.EMAIL) private emailQueue: Queue<EmailJobData>,
    @InjectQueue(QUEUE_NAMES.SCHEDULED)
    private scheduledQueue: Queue<ScheduledJobData>,
  ) {}

  async onModuleInit() {
    try {
      await this.setupScheduledJobs();
    } catch (err) {
      this.logger.error('Failed to register repeatable jobs (is Redis up?)', err);
    }
  }

  private async setupScheduledJobs() {
    await this.scheduledQueue.add(
      'expire-vacancy-ads',
      { type: 'expire-vacancy-ads' },
      {
        repeat: { pattern: '0 * * * *' },
        jobId: 'repeat-expire-vacancy-ads',
      },
    );

    await this.scheduledQueue.add(
      'send-tenancy-reminders',
      { type: 'send-tenancy-reminders' },
      {
        repeat: { pattern: '0 9 * * *' },
        jobId: 'repeat-send-tenancy-reminders',
      },
    );

    await this.scheduledQueue.add(
      'balance-overdue-reminders',
      { type: 'balance-overdue-reminders' },
      {
        repeat: { pattern: '30 9 * * 1' },
        jobId: 'repeat-balance-overdue-reminders',
      },
    );

    await this.scheduledQueue.add(
      'publish-scheduled-announcements',
      { type: 'publish-scheduled-announcements' },
      {
        repeat: { pattern: '*/15 * * * *' },
        jobId: 'repeat-publish-scheduled-announcements',
      },
    );

    await this.scheduledQueue.add(
      'cleanup-old-notifications',
      { type: 'cleanup-old-notifications' },
      {
        repeat: { pattern: '0 3 * * *' },
        jobId: 'repeat-cleanup-old-notifications',
      },
    );

    await this.scheduledQueue.add(
      'expire-marketplace-listings',
      { type: 'expire-marketplace-listings' },
      {
        repeat: { pattern: '15 2 * * *' },
        jobId: 'repeat-expire-marketplace-listings',
      },
    );

    await this.scheduledQueue.add(
      'notify-expired-contact-unlocks',
      { type: 'notify-expired-contact-unlocks' },
      {
        repeat: { pattern: '45 2 * * *' },
        jobId: 'repeat-notify-expired-contact-unlocks',
      },
    );

    await this.scheduledQueue.add(
      'viewing-reminders',
      { type: 'viewing-reminders' },
      {
        repeat: { pattern: '5 * * * *' },
        jobId: 'repeat-viewing-reminders',
      },
    );

    this.logger.log('Repeatable scheduled jobs registered');
  }

  async queueEmail(to: string, subject: string, html: string, from?: string) {
    const job = await this.emailQueue.add('send-email', {
      to,
      subject,
      html,
      from,
    });
    this.logger.log(`Email queued: ${job.id}`);
    return job;
  }

  async runScheduledJobNow(type: ScheduledJobType) {
    const job = await this.scheduledQueue.add(`${type}-manual`, { type });
    this.logger.log(`Manual job queued: ${job.id} (${type})`);
    return job;
  }

  async getQueueStats(queueName: string) {
    const queue =
      queueName === QUEUE_NAMES.EMAIL ? this.emailQueue : this.scheduledQueue;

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
