# WU-015: Notifications Module - Email

## Objective
Create a notifications system with in-app notifications and email delivery via Resend.

## Prerequisites
- WU-014 completed

## Context
Notifications are created for events like:
- Tenant invited
- Ticket created/updated
- Payment recorded
- Tenancy expiring soon

They can be delivered via in-app (database) and email.

---

## Step-by-Step Instructions

### Step 1: Install Resend SDK

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
npm install resend
```

### Step 2: Create notifications module structure

```bash
mkdir -p src/notifications/dto
mkdir -p src/notifications/templates
```

### Step 3: Create notification DTOs

Create file: `backend/src/notifications/dto/create-notification.dto.ts`

```typescript
import { IsString, IsOptional, IsUUID, IsEnum, IsObject } from 'class-validator';

export enum NotificationType {
  INVITE_SENT = 'INVITE_SENT',
  INVITE_ACCEPTED = 'INVITE_ACCEPTED',
  TICKET_CREATED = 'TICKET_CREATED',
  TICKET_UPDATED = 'TICKET_UPDATED',
  TICKET_COMMENT = 'TICKET_COMMENT',
  PAYMENT_RECORDED = 'PAYMENT_RECORDED',
  TENANCY_EXPIRING = 'TENANCY_EXPIRING',
  TENANCY_EXPIRED = 'TENANCY_EXPIRED',
  ANNOUNCEMENT = 'ANNOUNCEMENT',
  BID_RECEIVED = 'BID_RECEIVED',
  BID_ACCEPTED = 'BID_ACCEPTED',
}

export enum NotificationChannel {
  IN_APP = 'IN_APP',
  EMAIL = 'EMAIL',
  BOTH = 'BOTH',
}

export class CreateNotificationDto {
  @IsUUID()
  userId: string;

  @IsEnum(NotificationType)
  type: NotificationType;

  @IsString()
  title: string;

  @IsString()
  message: string;

  @IsOptional()
  @IsString()
  linkUrl?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @IsOptional()
  @IsEnum(NotificationChannel)
  channel?: NotificationChannel;
}
```

Create file: `backend/src/notifications/dto/index.ts`

```typescript
export * from './create-notification.dto';
```

### Step 4: Create email templates

Create file: `backend/src/notifications/templates/base.template.ts`

```typescript
export const baseTemplate = (content: string) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Tenancy 360</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      margin: 0;
      padding: 0;
      background-color: #f5f5f5;
    }
    .container {
      max-width: 600px;
      margin: 0 auto;
      padding: 20px;
    }
    .card {
      background: white;
      border-radius: 8px;
      padding: 32px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
    }
    .header {
      text-align: center;
      margin-bottom: 24px;
    }
    .logo {
      font-size: 24px;
      font-weight: bold;
      color: #2563eb;
    }
    .button {
      display: inline-block;
      background: #2563eb;
      color: white !important;
      padding: 12px 24px;
      border-radius: 6px;
      text-decoration: none;
      font-weight: 500;
      margin: 16px 0;
    }
    .footer {
      text-align: center;
      margin-top: 32px;
      color: #666;
      font-size: 14px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="card">
      <div class="header">
        <div class="logo">Tenancy 360</div>
      </div>
      ${content}
    </div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} Tenancy 360. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
`;
```

Create file: `backend/src/notifications/templates/invite.template.ts`

```typescript
import { baseTemplate } from './base.template';

export const inviteTemplate = (data: {
  inviterName: string;
  organizationName: string;
  propertyName?: string;
  roomNumber?: string;
  role: string;
  inviteLink: string;
  expiresAt: string;
}) => baseTemplate(`
  <h2>You've Been Invited!</h2>
  <p>
    <strong>${data.inviterName}</strong> has invited you to join 
    <strong>${data.organizationName}</strong> as a <strong>${data.role}</strong>.
  </p>
  ${data.propertyName ? `<p>Property: ${data.propertyName}</p>` : ''}
  ${data.roomNumber ? `<p>Room: ${data.roomNumber}</p>` : ''}
  <p style="text-align: center;">
    <a href="${data.inviteLink}" class="button">Accept Invitation</a>
  </p>
  <p style="color: #666; font-size: 14px;">
    This invitation expires on ${new Date(data.expiresAt).toLocaleDateString()}.
  </p>
`);
```

Create file: `backend/src/notifications/templates/ticket.template.ts`

```typescript
import { baseTemplate } from './base.template';

export const ticketCreatedTemplate = (data: {
  ticketTitle: string;
  roomNumber: string;
  propertyName: string;
  createdBy: string;
  description?: string;
  ticketLink: string;
}) => baseTemplate(`
  <h2>New Maintenance Ticket</h2>
  <p>A new ticket has been created:</p>
  <div style="background: #f9fafb; padding: 16px; border-radius: 8px; margin: 16px 0;">
    <p><strong>Title:</strong> ${data.ticketTitle}</p>
    <p><strong>Room:</strong> ${data.roomNumber} - ${data.propertyName}</p>
    <p><strong>Created by:</strong> ${data.createdBy}</p>
    ${data.description ? `<p><strong>Description:</strong> ${data.description}</p>` : ''}
  </div>
  <p style="text-align: center;">
    <a href="${data.ticketLink}" class="button">View Ticket</a>
  </p>
`);

export const ticketUpdatedTemplate = (data: {
  ticketTitle: string;
  status: string;
  updatedBy: string;
  ticketLink: string;
}) => baseTemplate(`
  <h2>Ticket Updated</h2>
  <p>A ticket you're following has been updated:</p>
  <div style="background: #f9fafb; padding: 16px; border-radius: 8px; margin: 16px 0;">
    <p><strong>Title:</strong> ${data.ticketTitle}</p>
    <p><strong>New Status:</strong> ${data.status}</p>
    <p><strong>Updated by:</strong> ${data.updatedBy}</p>
  </div>
  <p style="text-align: center;">
    <a href="${data.ticketLink}" class="button">View Ticket</a>
  </p>
`);
```

Create file: `backend/src/notifications/templates/tenancy.template.ts`

```typescript
import { baseTemplate } from './base.template';

export const tenancyExpiringTemplate = (data: {
  tenantName: string;
  roomNumber: string;
  propertyName: string;
  endDate: string;
  daysRemaining: number;
  dashboardLink: string;
}) => baseTemplate(`
  <h2>Tenancy Expiring Soon</h2>
  <p>Hello ${data.tenantName},</p>
  <p>Your tenancy is expiring in <strong>${data.daysRemaining} days</strong>.</p>
  <div style="background: #fef3c7; padding: 16px; border-radius: 8px; margin: 16px 0;">
    <p><strong>Room:</strong> ${data.roomNumber}</p>
    <p><strong>Property:</strong> ${data.propertyName}</p>
    <p><strong>End Date:</strong> ${new Date(data.endDate).toLocaleDateString()}</p>
  </div>
  <p>Please contact your property manager to discuss renewal options.</p>
  <p style="text-align: center;">
    <a href="${data.dashboardLink}" class="button">View Dashboard</a>
  </p>
`);
```

### Step 5: Create notifications service

Create file: `backend/src/notifications/notifications.service.ts`

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { Resend } from 'resend';
import { PrismaService } from '../prisma';
import {
  CreateNotificationDto,
  NotificationType,
  NotificationChannel,
} from './dto';
import { inviteTemplate } from './templates/invite.template';
import { ticketCreatedTemplate, ticketUpdatedTemplate } from './templates/ticket.template';
import { tenancyExpiringTemplate } from './templates/tenancy.template';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private resend: Resend;
  private fromEmail: string;

  constructor(private prisma: PrismaService) {
    this.resend = new Resend(process.env.RESEND_API_KEY);
    this.fromEmail = process.env.FROM_EMAIL || 'noreply@tenancy360.com';
  }

  /**
   * Create and send notification
   */
  async create(dto: CreateNotificationDto) {
    const channel = dto.channel || NotificationChannel.BOTH;

    // Get user
    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
    });

    if (!user) {
      this.logger.warn(`User not found for notification: ${dto.userId}`);
      return null;
    }

    // Create in-app notification
    let notification = null;
    if (channel !== NotificationChannel.EMAIL) {
      notification = await this.prisma.notification.create({
        data: {
          userId: dto.userId,
          type: dto.type,
          title: dto.title,
          message: dto.message,
          linkUrl: dto.linkUrl,
          metadata: dto.metadata || {},
        },
      });
    }

    // Send email
    if (channel !== NotificationChannel.IN_APP) {
      await this.sendEmail(user.email, dto);
    }

    return notification;
  }

  /**
   * Get notifications for user
   */
  async findAllForUser(userId: string, unreadOnly = false) {
    const where: any = { userId };

    if (unreadOnly) {
      where.readAt = null;
    }

    return this.prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  /**
   * Get unread count
   */
  async getUnreadCount(userId: string) {
    return this.prisma.notification.count({
      where: { userId, readAt: null },
    });
  }

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId: string, userId: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!notification || notification.userId !== userId) {
      return null;
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }

  /**
   * Mark all as read
   */
  async markAllAsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });

    return { message: 'All notifications marked as read' };
  }

  /**
   * Send invitation notification
   */
  async notifyInvite(invite: any) {
    await this.create({
      userId: invite.inviterId, // Notify inviter of sent invite
      type: NotificationType.INVITE_SENT,
      title: 'Invitation Sent',
      message: `Invitation sent to ${invite.email}`,
      channel: NotificationChannel.IN_APP,
    });

    // Send email to invitee
    await this.sendInviteEmail(invite);
  }

  /**
   * Send ticket created notification
   */
  async notifyTicketCreated(ticket: any, recipients: string[]) {
    for (const userId of recipients) {
      await this.create({
        userId,
        type: NotificationType.TICKET_CREATED,
        title: 'New Maintenance Ticket',
        message: `New ticket: ${ticket.title}`,
        linkUrl: `/tickets/${ticket.id}`,
        metadata: { ticketId: ticket.id },
      });
    }
  }

  /**
   * Send ticket updated notification
   */
  async notifyTicketUpdated(ticket: any, updatedBy: string, recipients: string[]) {
    for (const userId of recipients) {
      if (userId === updatedBy) continue; // Don't notify the updater

      await this.create({
        userId,
        type: NotificationType.TICKET_UPDATED,
        title: 'Ticket Updated',
        message: `Ticket "${ticket.title}" updated to ${ticket.status}`,
        linkUrl: `/tickets/${ticket.id}`,
        metadata: { ticketId: ticket.id, status: ticket.status },
      });
    }
  }

  /**
   * Send tenancy expiring notification
   */
  async notifyTenancyExpiring(tenancy: any, daysRemaining: number) {
    await this.create({
      userId: tenancy.tenantId,
      type: NotificationType.TENANCY_EXPIRING,
      title: 'Tenancy Expiring Soon',
      message: `Your tenancy expires in ${daysRemaining} days`,
      linkUrl: '/tenancies/my',
      metadata: { tenancyId: tenancy.id, daysRemaining },
    });
  }

  /**
   * Send email using Resend
   */
  private async sendEmail(to: string, dto: CreateNotificationDto) {
    try {
      const html = this.getEmailTemplate(dto.type, dto.metadata || {});

      if (!html) {
        this.logger.warn(`No email template for type: ${dto.type}`);
        return;
      }

      await this.resend.emails.send({
        from: this.fromEmail,
        to,
        subject: dto.title,
        html,
      });

      this.logger.log(`Email sent to ${to}: ${dto.title}`);
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}:`, error);
    }
  }

  /**
   * Send invite email directly
   */
  private async sendInviteEmail(invite: any) {
    try {
      const inviteLink = `${process.env.FRONTEND_URL}/invite/${invite.token}`;

      const html = inviteTemplate({
        inviterName: invite.inviter?.fullName || 'Property Manager',
        organizationName: invite.organization?.name || 'Organization',
        propertyName: invite.property?.name,
        roomNumber: invite.room?.roomNumber,
        role: invite.role.replace('_', ' '),
        inviteLink,
        expiresAt: invite.expiresAt.toISOString(),
      });

      await this.resend.emails.send({
        from: this.fromEmail,
        to: invite.email,
        subject: `You've been invited to Tenancy 360`,
        html,
      });

      this.logger.log(`Invite email sent to ${invite.email}`);
    } catch (error) {
      this.logger.error(`Failed to send invite email to ${invite.email}:`, error);
    }
  }

  /**
   * Get email template by type
   */
  private getEmailTemplate(type: NotificationType, metadata: any): string | null {
    switch (type) {
      case NotificationType.TICKET_CREATED:
        return ticketCreatedTemplate(metadata);
      case NotificationType.TICKET_UPDATED:
        return ticketUpdatedTemplate(metadata);
      case NotificationType.TENANCY_EXPIRING:
        return tenancyExpiringTemplate(metadata);
      default:
        return null;
    }
  }
}
```

### Step 6: Create notifications controller

Create file: `backend/src/notifications/notifications.controller.ts`

```typescript
import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { CurrentUser } from '../common/decorators';

@Controller('notifications')
export class NotificationsController {
  constructor(private notificationsService: NotificationsService) {}

  @Get()
  async findAll(
    @CurrentUser('id') userId: string,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    return this.notificationsService.findAllForUser(
      userId,
      unreadOnly === 'true',
    );
  }

  @Get('count')
  async getUnreadCount(@CurrentUser('id') userId: string) {
    const count = await this.notificationsService.getUnreadCount(userId);
    return { count };
  }

  @Post(':id/read')
  async markAsRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.notificationsService.markAsRead(id, userId);
  }

  @Post('read-all')
  async markAllAsRead(@CurrentUser('id') userId: string) {
    return this.notificationsService.markAllAsRead(userId);
  }
}
```

### Step 7: Create notifications module

Create file: `backend/src/notifications/notifications.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
```

Create file: `backend/src/notifications/index.ts`

```typescript
export * from './notifications.module';
export * from './notifications.service';
```

### Step 8: Update .env.example

Add to `backend/.env.example`:

```env
# Resend (Email)
RESEND_API_KEY=
FROM_EMAIL=noreply@tenancy360.com

# Frontend URL (for email links)
FRONTEND_URL=http://localhost:5173
```

### Step 9: Update app.module.ts

Add NotificationsModule to imports.

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/notifications` | User | List notifications |
| GET | `/api/notifications/count` | User | Get unread count |
| POST | `/api/notifications/:id/read` | User | Mark as read |
| POST | `/api/notifications/read-all` | User | Mark all as read |

---

## Acceptance Criteria

- [ ] In-app notifications stored in database
- [ ] Notifications can be marked as read
- [ ] Emails sent via Resend
- [ ] Invite emails sent correctly
- [ ] Ticket notifications sent to relevant users
- [ ] Tenancy expiring notifications work

---

## Next Work Unit

Proceed to **WU-016: Announcements Module**
