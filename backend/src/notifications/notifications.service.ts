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

  async getUnreadCount(userId: string) {
    return this.prisma.notification.count({
      where: { userId, readAt: null },
    });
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
      data: { inviteId: invite.id },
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
        data: { ticketId: ticket.id, action: 'created' },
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
      room: { roomNumber: string; property: { name: string } };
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
    const emailHtml = ticketUpdatedTemplate({
      ticketTitle: ticket.title,
      status: ticket.status,
      updatedBy: updatedByLabel,
      ticketLink,
    });

    for (const userId of recipients) {
      await this.createInAppAndOptionalEmail({
        userId,
        type: NotificationType.TICKET_UPDATE,
        title: 'Ticket updated',
        body: `${ticket.title} is now ${ticket.status}`,
        data: { ticketId: ticket.id, action: 'updated', status: ticket.status },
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
      },
    });
  }

  async notifyBidAccepted(options: {
    recipientUserId: string;
    roomNumber: string;
    bidId: string;
  }): Promise<void> {
    await this.createInAppAndOptionalEmail({
      userId: options.recipientUserId,
      type: NotificationType.BID_WON,
      title: 'Bid accepted',
      body: `Your bid for room ${options.roomNumber} was accepted.`,
      data: { bidId: options.bidId },
    });
  }

  async notifyBidRejected(options: {
    recipientUserId: string;
    roomNumber: string;
  }): Promise<void> {
    await this.createInAppAndOptionalEmail({
      userId: options.recipientUserId,
      type: NotificationType.BID_REJECTED,
      title: 'Bid update',
      body: `Your bid for room ${options.roomNumber} was not accepted.`,
      data: {},
    });
  }

  async notifyDealConfirmedForAgent(options: {
    recipientUserId: string;
    roomNumber: string;
    bidId: string;
    tenancyId: string;
    commission: number;
  }): Promise<void> {
    await this.createInAppAndOptionalEmail({
      userId: options.recipientUserId,
      type: NotificationType.BID_WON,
      title: 'Deal confirmed',
      body: `Tenancy created for room ${options.roomNumber}. Commission: ${options.commission}.`,
      data: {
        bidId: options.bidId,
        tenancyId: options.tenancyId,
        commission: options.commission,
      },
    });
  }
}
