import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { PrismaService } from '../prisma';
import {
  NotificationType,
  NotificationChannel,
  Role,
  TenancyStatus,
  Prisma,
} from '@prisma/client';
import { inviteTemplate } from './templates/invite.template';
import { formatTicketStatusLabel } from '../common/ticket-status';
import { ticketCreatedTemplate, ticketUpdatedTemplate } from './templates/ticket.template';
import { tenancyExpiringTemplate } from './templates/tenancy.template';
import { baseTemplate } from './templates/base.template';
import { escapeHtml } from './templates/escape';

type InAppNotificationInput = {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sendEmail?: boolean;
  emailHtml?: string;
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly resend: Resend | null;
  private readonly fromEmail: string;
  private readonly frontendUrl: string;

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {
    const key = this.config.get<string>('RESEND_API_KEY')?.trim();
    this.resend = key ? new Resend(key) : null;
    this.fromEmail = this.config.get<string>('FROM_EMAIL', 'onboarding@resend.dev');
    this.frontendUrl = (
      this.config.get<string>('FRONTEND_URL') ||
      this.config.get<string>('CORS_ORIGIN', 'http://localhost:5173')
    ).replace(/\/$/, '');
  }

  private async createInAppAndOptionalEmail(params: InAppNotificationInput): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: params.userId } });
    if (!user || user.deletedAt) {
      this.logger.warn(`User not found for notification: ${params.userId}`);
      return;
    }

    const dataPayload =
      params.data === undefined ? undefined : (params.data as Prisma.InputJsonValue);

    const row = await this.prisma.notification.create({
      data: {
        userId: params.userId,
        type: params.type,
        channel: NotificationChannel.IN_APP,
        title: params.title,
        body: params.body,
        data: dataPayload,
      },
    });

    if (params.sendEmail && params.emailHtml && this.resend) {
      try {
        await this.resend.emails.send({
          from: this.fromEmail,
          to: user.email,
          subject: params.title,
          html: params.emailHtml,
        });
        await this.prisma.notification.update({
          where: { id: row.id },
          data: { sentAt: new Date() },
        });
      } catch (err) {
        this.logger.error(`Failed to send email to ${user.email}`, err);
      }
    }
  }

  /** In-app notification (used by marketplace viewings, etc.). */
  async notifyInApp(params: {
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    data?: Record<string, unknown>;
  }): Promise<void> {
    await this.createInAppAndOptionalEmail({
      userId: params.userId,
      type: params.type,
      title: params.title,
      body: params.body,
      data: params.data,
    });
  }

  async findAllForUser(userId: string, unreadOnly = false) {
    const where: Prisma.NotificationWhereInput = { userId };
    if (unreadOnly) {
      where.readAt = null;
    }
    return this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async getUnreadCount(userId: string, typeFilter?: string) {
    const where: Prisma.NotificationWhereInput = { userId, readAt: null };
    const raw = typeFilter?.trim();
    if (raw) {
      const normalized = raw.toUpperCase();
      if ((Object.values(NotificationType) as string[]).includes(normalized)) {
        where.type = normalized as NotificationType;
      }
    }
    return this.prisma.notification.count({ where });
  }

  async markAsRead(notificationId: string, userId: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!notification || notification.userId !== userId) {
      throw new NotFoundException('Notification not found');
    }
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }

  async markAllAsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { message: 'All notifications marked as read' };
  }

  async clearAllForUser(userId: string) {
    const result = await this.prisma.notification.deleteMany({
      where: { userId },
    });
    return { deleted: result.count };
  }

  async notifyAnnouncementRecipient(params: {
    userId: string;
    subject: string;
    bodySnippet: string;
    announcementId: string;
  }): Promise<void> {
    const link = `${this.frontendUrl}/announcements/${params.announcementId}`;
    const truncated =
      params.bodySnippet.length > 500
        ? `${params.bodySnippet.slice(0, 500)}…`
        : params.bodySnippet;

    const safeSubject = escapeHtml(params.subject);
    const safeTruncated = escapeHtml(truncated);
    const safeLink = escapeHtml(link);

    const html = baseTemplate(`
      <h2>${safeSubject}</h2>
      <p style="white-space: pre-wrap;">${safeTruncated}</p>
      <p style="text-align: center;">
        <a href="${safeLink}" class="button">View announcement</a>
      </p>
    `);

    await this.createInAppAndOptionalEmail({
      userId: params.userId,
      type: NotificationType.ANNOUNCEMENT,
      title: params.subject,
      body: params.bodySnippet.slice(0, 2000),
      data: { announcementId: params.announcementId, linkUrl: link },
      sendEmail: true,
      emailHtml: html,
    });
  }

  async onInviteDispatched(options: {
    inviterId: string;
    invite: {
      id: string;
      email: string;
      token: string;
      role: string;
      expiresAt: Date;
      organization?: { name: string } | null;
      property?: { name: string } | null;
      room?: { roomNumber: string } | null;
      inviter?: { fullName: string | null; email: string } | null;
    };
  }): Promise<void> {
    const { inviterId, invite } = options;

    await this.createInAppAndOptionalEmail({
      userId: inviterId,
      type: NotificationType.INVITE,
      title: 'Invitation sent',
      body: `Invitation sent to ${invite.email}`,
      data: { inviteId: invite.id, role: invite.role },
    });

    await this.sendInviteEmail(invite);
  }

  private async sendInviteEmail(invite: {
    email: string;
    token: string;
    role: string;
    expiresAt: Date;
    organization?: { name: string } | null;
    property?: { name: string } | null;
    room?: { roomNumber: string } | null;
    inviter?: { fullName: string | null; email: string } | null;
  }): Promise<void> {
    if (!this.resend) {
      this.logger.debug('Resend not configured; skipping invite email');
      return;
    }

    try {
      const inviteLink = `${this.frontendUrl}/invite/${invite.token}`;
      const inviterName =
        invite.inviter?.fullName?.trim() ||
        invite.inviter?.email ||
        'Property manager';
      const roleLabel = invite.role.replace(/_/g, ' ');
      const html = inviteTemplate({
        inviterName,
        organizationName: invite.organization?.name ?? 'Organization',
        propertyName: invite.property?.name ?? undefined,
        roomNumber: invite.room?.roomNumber ?? undefined,
        role: roleLabel,
        inviteLink,
        expiresAt: invite.expiresAt.toISOString(),
      });

      await this.resend.emails.send({
        from: this.fromEmail,
        to: invite.email,
        subject: "You've been invited to Tenancy 360",
        html,
      });
      this.logger.log(`Invite email sent to ${invite.email}`);
    } catch (err) {
      this.logger.error(`Failed to send invite email to ${invite.email}`, err);
    }
  }

  async notifyTicketCreated(options: {
    ticket: {
      id: string;
      title: string;
      description: string | null;
      room: {
        roomNumber: string;
        property: { name: string; id: string; organizationId: string };
      };
    };
    createdById: string;
    createdByLabel: string;
    roomId: string;
    propertyId: string;
  }): Promise<void> {
    const { ticket, createdById, createdByLabel, roomId, propertyId } = options;
    const recipients = await this.getTicketRecipientUserIds(roomId, propertyId, createdById);
    const staffIds = await this.filterStaffUserIds(recipients, propertyId);

    const ticketLink = `${this.frontendUrl}/tickets/${ticket.id}`;
    const emailHtml = ticketCreatedTemplate({
      ticketTitle: ticket.title,
      roomNumber: ticket.room.roomNumber,
      propertyName: ticket.room.property.name,
      createdBy: createdByLabel,
      description: ticket.description ?? undefined,
      ticketLink,
    });

    for (const userId of recipients) {
      await this.createInAppAndOptionalEmail({
        userId,
        type: NotificationType.TICKET_UPDATE,
        title: 'New maintenance ticket',
        body: `${ticket.title} — ${ticket.room.property.name} · Room ${ticket.room.roomNumber}`,
        data: {
          ticketId: ticket.id,
          action: 'created',
          propertyId,
          organizationId: ticket.room.property.organizationId,
        },
        sendEmail: staffIds.has(userId),
        emailHtml,
      });
    }
  }

  async notifyTicketUpdated(options: {
    ticket: {
      id: string;
      title: string;
      status: string;
      room: { roomNumber: string; property: { name: string; id: string; organizationId: string } };
    };
    updatedById: string;
    updatedByLabel: string;
    roomId: string;
    propertyId: string;
  }): Promise<void> {
    const { ticket, updatedById, updatedByLabel, roomId, propertyId } = options;
    const recipients = await this.getTicketRecipientUserIds(roomId, propertyId, updatedById);
    const staffIds = await this.filterStaffUserIds(recipients, propertyId);

    const ticketLink = `${this.frontendUrl}/tickets/${ticket.id}`;
    const statusLabel = formatTicketStatusLabel(ticket.status);
    const emailHtml = ticketUpdatedTemplate({
      ticketTitle: ticket.title,
      status: statusLabel,
      updatedBy: updatedByLabel,
      ticketLink,
    });

    for (const userId of recipients) {
      await this.createInAppAndOptionalEmail({
        userId,
        type: NotificationType.TICKET_UPDATE,
        title: 'Ticket updated',
        body: `${ticket.title} is now ${statusLabel}`,
        data: {
          ticketId: ticket.id,
          action: 'updated',
          status: ticket.status,
          propertyId,
          organizationId: ticket.room.property.organizationId,
        },
        sendEmail: staffIds.has(userId),
        emailHtml,
      });
    }
  }

  /**
   * Idempotent for 7 days per tenancy; call from tenant-facing flows (e.g. my-tenancies) or a cron job.
   */
  async notifyTenancyExpiringIfNeeded(options: {
    tenancyId: string;
    tenantId: string;
    tenantName: string;
    roomNumber: string;
    propertyName: string;
    endDate: Date;
    daysRemaining: number;
    roomId?: string;
    propertyId?: string;
    organizationId?: string;
  }): Promise<void> {
    const since = new Date();
    since.setDate(since.getDate() - 7);

    const existing = await this.prisma.notification.findFirst({
      where: {
        userId: options.tenantId,
        type: NotificationType.TENANCY_EXPIRY,
        createdAt: { gte: since },
        data: {
          path: ['tenancyId'],
          equals: options.tenancyId,
        },
      },
    });

    if (existing) {
      return;
    }

    const dashboardLink = `${this.frontendUrl}/my-tenancy`;
    const emailHtml = tenancyExpiringTemplate({
      tenantName: options.tenantName,
      roomNumber: options.roomNumber,
      propertyName: options.propertyName,
      endDate: options.endDate.toISOString(),
      daysRemaining: options.daysRemaining,
      dashboardLink,
    });

    await this.createInAppAndOptionalEmail({
      userId: options.tenantId,
      type: NotificationType.TENANCY_EXPIRY,
      title: 'Tenancy expiring soon',
      body: `Your lease ends in ${options.daysRemaining} day(s).`,
      data: {
        tenancyId: options.tenancyId,
        daysRemaining: options.daysRemaining,
        roomId: options.roomId,
        propertyId: options.propertyId,
        organizationId: options.organizationId,
      },
      sendEmail: true,
      emailHtml,
    });
  }

  private async getTicketRecipientUserIds(
    roomId: string,
    propertyId: string,
    excludeUserId: string,
  ): Promise<string[]> {
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: {
        property: true,
        tenancies: {
          where: { status: TenancyStatus.ACTIVE },
          select: { tenantId: true },
        },
      },
    });

    if (!room || room.deletedAt) {
      return [];
    }

    const orgId = room.property.organizationId;

    const owners = await this.prisma.organizationMember.findMany({
      where: { organizationId: orgId, role: Role.PROPERTY_OWNER },
      select: { userId: true },
    });

    const managers = await this.prisma.propertyManager.findMany({
      where: { propertyId },
      select: { userId: true },
    });

    const ids = new Set<string>();
    for (const o of owners) ids.add(o.userId);
    for (const m of managers) ids.add(m.userId);
    for (const t of room.tenancies) ids.add(t.tenantId);
    ids.delete(excludeUserId);
    return [...ids];
  }

  private async filterStaffUserIds(
    userIds: string[],
    propertyId: string,
  ): Promise<Set<string>> {
    const staff = new Set<string>();
    if (userIds.length === 0) {
      return staff;
    }

    const memberships = await this.prisma.organizationMember.findMany({
      where: {
        userId: { in: userIds },
        role: { in: [Role.PROPERTY_OWNER, Role.PROPERTY_MANAGER] },
      },
      select: { userId: true, role: true },
    });

    for (const m of memberships) {
      if (m.role === Role.PROPERTY_OWNER) {
        staff.add(m.userId);
      }
    }

    const assigned = await this.prisma.propertyManager.findMany({
      where: { propertyId, userId: { in: userIds } },
      select: { userId: true },
    });
    for (const a of assigned) {
      staff.add(a.userId);
    }

    return staff;
  }

  async notifyBidSubmitted(options: {
    recipientUserId: string;
    agentName: string;
    roomNumber: string;
    roomId: string;
    bidId: string;
    vacancyAdId: string;
    proposedRent: number;
  }): Promise<void> {
    await this.createInAppAndOptionalEmail({
      userId: options.recipientUserId,
      type: NotificationType.BID_SUBMITTED,
      title: 'New bid received',
      body: `${options.agentName} proposed rent ${options.proposedRent} for room ${options.roomNumber}.`,
      data: {
        bidId: options.bidId,
        vacancyAdId: options.vacancyAdId,
        roomId: options.roomId,
      },
    });
  }

  async notifyBidAccepted(options: {
    recipientUserId: string;
    roomNumber: string;
    roomId: string;
    bidId: string;
    vacancyAdId?: string;
  }): Promise<void> {
    await this.createInAppAndOptionalEmail({
      userId: options.recipientUserId,
      type: NotificationType.BID_WON,
      title: 'Bid accepted',
      body: `Your bid for room ${options.roomNumber} was accepted.`,
      data: { bidId: options.bidId, vacancyAdId: options.vacancyAdId, roomId: options.roomId },
    });
  }

  async notifyBidRejected(options: {
    recipientUserId: string;
    roomNumber: string;
    roomId: string;
    vacancyAdId?: string;
    bidId?: string;
  }): Promise<void> {
    await this.createInAppAndOptionalEmail({
      userId: options.recipientUserId,
      type: NotificationType.BID_REJECTED,
      title: 'Bid update',
      body: `Your bid for room ${options.roomNumber} was not accepted.`,
      data: {
        vacancyAdId: options.vacancyAdId,
        bidId: options.bidId,
        roomId: options.roomId,
      },
    });
  }

  async notifyDealConfirmedForAgent(options: {
    recipientUserId: string;
    roomNumber: string;
    roomId: string;
    bidId: string;
    tenancyId: string;
    commission: number;
    vacancyAdId?: string;
  }): Promise<void> {
    await this.createInAppAndOptionalEmail({
      userId: options.recipientUserId,
      type: NotificationType.BID_WON,
      title: 'Deal confirmed',
      body: `Tenancy created for room ${options.roomNumber}. Commission: ${options.commission}.`,
      data: {
        bidId: options.bidId,
        vacancyAdId: options.vacancyAdId,
        commission: options.commission,
        tenancyId: options.tenancyId,
        roomId: options.roomId,
      },
    });
  }

  private async getTenancyStakeholderUserIds(tenancyId: string): Promise<string[]> {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: { room: { include: { property: true } } },
    });
    if (!tenancy || tenancy.room.deletedAt) {
      return [];
    }
    const orgId = tenancy.room.property.organizationId;
    const propertyId = tenancy.room.propertyId;
    const ids = new Set<string>();
    ids.add(tenancy.tenantId);
    const owners = await this.prisma.organizationMember.findMany({
      where: { organizationId: orgId, role: Role.PROPERTY_OWNER },
      select: { userId: true },
    });
    for (const o of owners) ids.add(o.userId);
    const orgManagers = await this.prisma.organizationMember.findMany({
      where: { organizationId: orgId, role: Role.PROPERTY_MANAGER },
      select: { userId: true },
    });
    for (const m of orgManagers) ids.add(m.userId);
    const assigned = await this.prisma.propertyManager.findMany({
      where: { propertyId },
      select: { userId: true },
    });
    for (const a of assigned) ids.add(a.userId);
    return [...ids];
  }

  /**
   * At most once per 7 days per tenancy (any recipient). Notifies tenant + org/property managers.
   */
  async notifyBalanceOverdueIfNeeded(options: {
    tenancyId: string;
    propertyId: string;
    roomId: string;
    organizationId: string;
    roomNumber: string;
    propertyName: string;
    balanceAmount: number;
  }): Promise<void> {
    const since = new Date();
    since.setDate(since.getDate() - 7);

    const existing = await this.prisma.notification.findFirst({
      where: {
        type: NotificationType.BALANCE_OVERDUE,
        createdAt: { gte: since },
        data: {
          path: ['tenancyId'],
          equals: options.tenancyId,
        },
      },
    });
    if (existing) {
      return;
    }

    const stakeholderIds = await this.getTenancyStakeholderUserIds(options.tenancyId);
    const payload = {
      tenancyId: options.tenancyId,
      propertyId: options.propertyId,
      roomId: options.roomId,
      organizationId: options.organizationId,
      roomNumber: options.roomNumber,
      balanceAmount: options.balanceAmount,
    };

    for (const userId of stakeholderIds) {
      await this.createInAppAndOptionalEmail({
        userId,
        type: NotificationType.BALANCE_OVERDUE,
        title: 'Rent balance outstanding',
        body: `${options.propertyName} · Room ${options.roomNumber} has an outstanding balance.`,
        data: payload,
        sendEmail: false,
      });
    }
  }

  async notifyVacancyPublished(params: {
    vacancyAdId: string;
    roomId: string;
    roomNumber: string;
    propertyName: string;
    askingRent: number;
    organizationId: string;
  }): Promise<void> {
    const agents = await this.prisma.organizationMember.findMany({
      where: { organizationId: params.organizationId, role: Role.REAL_ESTATE_AGENT },
      select: { userId: true },
    });
    for (const a of agents) {
      await this.createInAppAndOptionalEmail({
        userId: a.userId,
        type: NotificationType.VACANCY_PUBLISHED,
        title: 'New vacancy listing',
        body: `${params.propertyName} · Room ${params.roomNumber} — asking from ₵${params.askingRent}.`,
        data: {
          vacancyAdId: params.vacancyAdId,
          roomId: params.roomId,
          organizationId: params.organizationId,
        },
        sendEmail: false,
      });
    }
  }

  /** At most one in-app row per unlock (lifetime) for this type. @returns true if a notification was created */
  async notifyContactUnlockExpiredIfNeeded(options: {
    unlockId: string;
    seekerId: string;
    roomId: string;
    roomNumber: string;
    propertyName: string;
  }): Promise<boolean> {
    const existing = await this.prisma.notification.findFirst({
      where: {
        userId: options.seekerId,
        type: NotificationType.CONTACT_UNLOCK_EXPIRED,
        data: {
          path: ['unlockId'],
          equals: options.unlockId,
        },
      },
    });
    if (existing) {
      return false;
    }

    await this.notifyInApp({
      userId: options.seekerId,
      type: NotificationType.CONTACT_UNLOCK_EXPIRED,
      title: 'Listing access expired',
      body: `Your contact unlock for ${options.propertyName} · Room ${options.roomNumber} has expired. Unlock again to reach the host.`,
      data: {
        unlockId: options.unlockId,
        roomId: options.roomId,
      },
    });
    return true;
  }

  /**
   * Remind seeker + host ~24h before proposed viewing. At most once per user per viewing in a 20h window.
   * @returns number of notifications created (0–2)
   */
  async notifyViewingReminderIfNeeded(options: {
    viewingRequestId: string;
    seekerId: string;
    contactUserId: string;
    proposedDate: Date;
    roomId: string;
    roomNumber: string;
    propertyName: string;
  }): Promise<number> {
    const since = new Date();
    since.setHours(since.getHours() - 20);

    const when = options.proposedDate.toLocaleString('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Africa/Accra',
    });

    const baseData = {
      viewingRequestId: options.viewingRequestId,
      roomId: options.roomId,
    };

    let sent = 0;

    const maybeNotify = async (userId: string, title: string, body: string) => {
      const existing = await this.prisma.notification.findFirst({
        where: {
          userId,
          type: NotificationType.VIEWING_REMINDER,
          createdAt: { gte: since },
          data: {
            path: ['viewingRequestId'],
            equals: options.viewingRequestId,
          },
        },
      });
      if (existing) {
        return;
      }
      await this.notifyInApp({
        userId,
        type: NotificationType.VIEWING_REMINDER,
        title,
        body,
        data: baseData,
      });
      sent++;
    };

    await maybeNotify(
      options.seekerId,
      'Viewing coming up',
      `Reminder: ${options.propertyName} · Room ${options.roomNumber} — ${when}.`,
    );
    await maybeNotify(
      options.contactUserId,
      'Scheduled viewing',
      `Reminder: viewing at ${options.propertyName} · Room ${options.roomNumber} — ${when}.`,
    );

    return sent;
  }
}
