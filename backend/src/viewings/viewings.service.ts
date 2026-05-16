import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationType, Role, ViewingRequestStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class ViewingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {}

  async createViewingRequest(seekerId: string, roomId: string, proposedDate: Date, message?: string) {
    const unlock = await this.prisma.contactUnlock.findUnique({
      where: { seekerId_roomId: { seekerId, roomId } },
    });

    if (!unlock || unlock.expiresAt < new Date()) {
      throw new ForbiddenException('You must unlock this listing before requesting a viewing');
    }

    const room = await this.prisma.room.findFirst({
      where: { id: roomId, deletedAt: null },
      include: {
        property: {
          include: {
            propertyManagers: { include: { user: true }, take: 1 },
            organization: {
              include: {
                members: {
                  where: { role: Role.PROPERTY_OWNER },
                  include: { user: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });

    if (!room) {
      throw new NotFoundException('Room not found');
    }

    let contactUserId: string | null = room.listingContactId;
    if (!contactUserId && room.property.propertyManagers[0]) {
      contactUserId = room.property.propertyManagers[0].userId;
    }
    if (!contactUserId && room.property.organization.members[0]) {
      contactUserId = room.property.organization.members[0].userId;
    }

    if (!contactUserId) {
      throw new BadRequestException('No contact available for this listing');
    }

    if (contactUserId === seekerId) {
      throw new BadRequestException('You cannot request a viewing with yourself as the contact');
    }

    const existingRequest = await this.prisma.viewingRequest.findFirst({
      where: {
        seekerId,
        roomId,
        status: ViewingRequestStatus.PENDING,
      },
    });

    if (existingRequest) {
      throw new BadRequestException('You already have a pending viewing request for this listing');
    }

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const maxCreates = Number(this.config.get<string>('MARKETPLACE_MAX_VIEWING_CREATES_PER_24H') ?? '30');
    if (Number.isFinite(maxCreates) && maxCreates > 0) {
      const createdLast24h = await this.prisma.viewingRequest.count({
        where: { seekerId, createdAt: { gte: since } },
      });
      if (createdLast24h >= maxCreates) {
        throw new HttpException(
          `Viewing request limit reached (${maxCreates} per 24 hours). Try again later.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const viewingRequest = await this.prisma.viewingRequest.create({
      data: {
        unlockId: unlock.id,
        seekerId,
        roomId,
        contactUserId,
        proposedDate,
        message,
        status: ViewingRequestStatus.PENDING,
      },
      include: {
        room: {
          include: { property: true },
        },
        seeker: {
          select: { id: true, fullName: true, email: true, phone: true },
        },
      },
    });

    await this.notifications.notifyInApp({
      userId: contactUserId,
      type: NotificationType.VIEWING_REQUEST,
      title: 'New viewing request',
      body: `Someone wants to view ${room.roomNumber} at ${room.property.name}`,
      data: {
        viewingRequestId: viewingRequest.id,
        roomId,
        proposedDate: proposedDate.toISOString(),
      },
    });

    return viewingRequest;
  }

  async getSeekerViewings(seekerId: string) {
    return this.prisma.viewingRequest.findMany({
      where: { seekerId },
      include: {
        room: {
          include: {
            property: {
              select: { id: true, name: true, district: true, city: true },
            },
          },
        },
        contactUser: {
          select: { id: true, fullName: true, email: true, phone: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getReceivedViewings(contactUserId: string) {
    return this.prisma.viewingRequest.findMany({
      where: { contactUserId },
      include: {
        room: {
          include: {
            property: {
              select: { id: true, name: true, district: true, city: true },
            },
          },
        },
        seeker: {
          select: { id: true, fullName: true, email: true, phone: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async respondToViewing(
    viewingId: string,
    contactUserId: string,
    status: 'CONFIRMED' | 'DECLINED',
    responseMessage?: string,
    counterDate?: Date,
  ) {
    const viewing = await this.prisma.viewingRequest.findUnique({
      where: { id: viewingId },
      include: {
        room: { include: { property: true } },
        seeker: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (!viewing) {
      throw new NotFoundException('Viewing request not found');
    }

    if (viewing.contactUserId !== contactUserId) {
      throw new ForbiddenException('You are not authorized to respond to this request');
    }

    if (viewing.status !== ViewingRequestStatus.PENDING) {
      throw new BadRequestException('This viewing request has already been responded to');
    }

    const updatedViewing = await this.prisma.viewingRequest.update({
      where: { id: viewingId },
      data: {
        status: status === 'CONFIRMED' ? ViewingRequestStatus.CONFIRMED : ViewingRequestStatus.DECLINED,
        responseMessage,
        counterDate,
        respondedAt: new Date(),
      },
      include: {
        room: { include: { property: true } },
        seeker: { select: { id: true, fullName: true, email: true } },
        contactUser: { select: { id: true, fullName: true, email: true, phone: true } },
      },
    });

    await this.notifications.notifyInApp({
      userId: viewing.seekerId,
      type: status === 'CONFIRMED' ? NotificationType.VIEWING_CONFIRMED : NotificationType.VIEWING_DECLINED,
      title: status === 'CONFIRMED' ? 'Viewing confirmed' : 'Viewing request declined',
      body:
        status === 'CONFIRMED'
          ? `Your viewing for ${viewing.room.roomNumber} at ${viewing.room.property.name} has been confirmed`
          : `Your viewing request for ${viewing.room.roomNumber} at ${viewing.room.property.name} was declined`,
      data: {
        viewingRequestId: viewingId,
        roomId: viewing.roomId,
        status,
        counterDate: counterDate?.toISOString(),
      },
    });

    return updatedViewing;
  }

  async cancelViewing(viewingId: string, seekerId: string) {
    const viewing = await this.prisma.viewingRequest.findUnique({
      where: { id: viewingId },
    });

    if (!viewing) {
      throw new NotFoundException('Viewing request not found');
    }

    if (viewing.seekerId !== seekerId) {
      throw new ForbiddenException('You can only cancel your own viewing requests');
    }

    if (viewing.status === ViewingRequestStatus.COMPLETED) {
      throw new BadRequestException('Cannot cancel a completed viewing');
    }

    return this.prisma.viewingRequest.update({
      where: { id: viewingId },
      data: { status: ViewingRequestStatus.CANCELLED },
    });
  }

  async completeViewing(viewingId: string, contactUserId: string) {
    const viewing = await this.prisma.viewingRequest.findUnique({
      where: { id: viewingId },
    });

    if (!viewing) {
      throw new NotFoundException('Viewing request not found');
    }

    if (viewing.contactUserId !== contactUserId) {
      throw new ForbiddenException('You are not authorized to complete this viewing');
    }

    if (viewing.status !== ViewingRequestStatus.CONFIRMED) {
      throw new BadRequestException('Can only complete confirmed viewings');
    }

    return this.prisma.viewingRequest.update({
      where: { id: viewingId },
      data: { status: ViewingRequestStatus.COMPLETED },
    });
  }
}
