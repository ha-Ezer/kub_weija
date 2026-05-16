import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { TenancyStatus, ViewingRequestStatus } from '@prisma/client';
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
      case 'balance-overdue-reminders':
        return this.sendBalanceOverdueReminders();
      case 'expire-marketplace-listings':
        return this.expireMarketplaceListings();
      case 'notify-expired-contact-unlocks':
        return this.notifyExpiredContactUnlocks();
      case 'viewing-reminders':
        return this.sendViewingReminders();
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
          room: {
            select: {
              id: true,
              roomNumber: true,
              propertyId: true,
              property: { select: { name: true, organizationId: true } },
            },
          },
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
          roomId: t.room.id,
          propertyId: t.room.propertyId,
          organizationId: t.room.property.organizationId,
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

  private async sendBalanceOverdueReminders() {
    const tenancies = await this.prisma.tenancy.findMany({
      where: { status: TenancyStatus.ACTIVE },
      include: {
        room: {
          select: {
            id: true,
            roomNumber: true,
            propertyId: true,
            property: { select: { name: true, organizationId: true } },
          },
        },
      },
    });

    let queued = 0;
    for (const t of tenancies) {
      const balance = Number(t.totalDue) - Number(t.totalPaid);
      if (!Number.isFinite(balance) || balance <= 0) continue;
      await this.notificationsService.notifyBalanceOverdueIfNeeded({
        tenancyId: t.id,
        propertyId: t.room.propertyId,
        roomId: t.room.id,
        organizationId: t.room.property.organizationId,
        roomNumber: t.room.roomNumber,
        propertyName: t.room.property.name,
        balanceAmount: balance,
      });
      queued++;
    }

    this.logger.log(`Balance reminder pass completed (${queued} active tenancies with balance)`);
    return { queued };
  }

  private async expireMarketplaceListings() {
    const now = new Date();
    const result = await this.prisma.room.updateMany({
      where: {
        listedForRent: true,
        listingExpiresAt: { lte: now },
      },
      data: {
        listedForRent: false,
        listingExpiresAt: null,
      },
    });
    this.logger.log(`Marketplace listing expiry: unlisted ${result.count} room(s)`);
    return { unlisted: result.count };
  }

  private async notifyExpiredContactUnlocks() {
    const now = new Date();
    const since = new Date(now);
    since.setDate(since.getDate() - 14);

    const unlocks = await this.prisma.contactUnlock.findMany({
      where: {
        expiresAt: { lt: now, gte: since },
      },
      include: {
        room: {
          select: {
            id: true,
            roomNumber: true,
            property: { select: { name: true } },
          },
        },
      },
      take: 300,
    });

    let notified = 0;
    for (const u of unlocks) {
      const created = await this.notificationsService.notifyContactUnlockExpiredIfNeeded({
        unlockId: u.id,
        seekerId: u.seekerId,
        roomId: u.roomId,
        roomNumber: u.room.roomNumber,
        propertyName: u.room.property.name,
      });
      if (created) notified++;
    }

    this.logger.log(
      `Contact unlock expiry pass: scanned ${unlocks.length} recent expiry row(s), ${notified} notification(s)`,
    );
    return { scanned: unlocks.length, notified };
  }

  private async sendViewingReminders() {
    const now = new Date();
    const lower = new Date(now.getTime() + 23 * 60 * 60 * 1000);
    const upper = new Date(now.getTime() + 25 * 60 * 60 * 1000);

    const viewings = await this.prisma.viewingRequest.findMany({
      where: {
        status: { in: [ViewingRequestStatus.PENDING, ViewingRequestStatus.CONFIRMED] },
        proposedDate: { gte: lower, lte: upper },
      },
      include: {
        room: {
          select: {
            id: true,
            roomNumber: true,
            property: { select: { name: true } },
          },
        },
      },
      take: 150,
    });

    let notifications = 0;
    for (const v of viewings) {
      const n = await this.notificationsService.notifyViewingReminderIfNeeded({
        viewingRequestId: v.id,
        seekerId: v.seekerId,
        contactUserId: v.contactUserId,
        proposedDate: v.proposedDate,
        roomId: v.roomId,
        roomNumber: v.room.roomNumber,
        propertyName: v.room.property.name,
      });
      notifications += n;
    }

    this.logger.log(`Viewing reminder pass: ${viewings.length} viewing(s), ${notifications} notification(s)`);
    return { viewings: viewings.length, notifications };
  }
}
