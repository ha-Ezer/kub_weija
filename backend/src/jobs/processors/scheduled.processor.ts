import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { TenancyStatus } from '@prisma/client';
import { PrismaService } from '../../prisma';
import { NotificationsService } from '../../notifications';
import { VacanciesService } from '../../vacancies';
import { QUEUE_NAMES, ScheduledJobType } from '../jobs.constants';

export interface ScheduledJobData {
  type: ScheduledJobType;
}

@Processor(QUEUE_NAMES.SCHEDULED)
export class ScheduledProcessor extends WorkerHost {
  private readonly logger = new Logger(ScheduledProcessor.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private vacanciesService: VacanciesService,
  ) {
    super();
  }

  async process(job: Job<ScheduledJobData>): Promise<unknown> {
    this.logger.log(`Scheduled job: ${job.data.type}`);

    switch (job.data.type) {
      case 'expire-vacancy-ads':
        return this.vacanciesService.expireOldAds();
      case 'send-tenancy-reminders':
        return this.sendTenancyReminders();
      case 'publish-scheduled-announcements':
        return this.publishScheduledAnnouncements();
      case 'cleanup-old-notifications':
        return this.cleanupOldNotifications();
      default:
        this.logger.warn(`Unknown job type: ${job.data.type}`);
        return { ok: false };
    }
  }

  private async sendTenancyReminders() {
    const now = new Date();
    let sent = 0;

    for (const days of [30, 14, 7, 3, 1]) {
      const target = new Date(now);
      target.setDate(target.getDate() + days);
      target.setHours(0, 0, 0, 0);
      const next = new Date(target);
      next.setDate(next.getDate() + 1);

      const tenancies = await this.prisma.tenancy.findMany({
        where: {
          status: TenancyStatus.ACTIVE,
          endDate: { gte: target, lt: next },
        },
        include: {
          tenant: { select: { fullName: true, email: true } },
          room: { include: { property: { select: { name: true } } } },
        },
      });

      for (const t of tenancies) {
        await this.notificationsService.notifyTenancyExpiringIfNeeded({
          tenancyId: t.id,
          tenantId: t.tenantId,
          tenantName: t.tenant.fullName ?? t.tenant.email ?? 'Tenant',
          roomNumber: t.room.roomNumber,
          propertyName: t.room.property.name,
          endDate: t.endDate,
          daysRemaining: days,
        });
        sent++;
      }
    }

    this.logger.log(`Tenancy reminder pass completed (${sent} candidates)`);
    return { sent };
  }

  private async publishScheduledAnnouncements() {
    const result = await this.prisma.announcement.updateMany({
      where: {
        isPublished: false,
        publishAt: { lte: new Date() },
      },
      data: { isPublished: true },
    });

    this.logger.log(`Published ${result.count} scheduled announcements`);
    return { published: result.count };
  }

  private async cleanupOldNotifications() {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 90);

    const result = await this.prisma.notification.deleteMany({
      where: {
        createdAt: { lt: cutoffDate },
        readAt: { not: null },
      },
    });

    this.logger.log(`Deleted ${result.count} old read notifications`);
    return { deleted: result.count };
  }
}
