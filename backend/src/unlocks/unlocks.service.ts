import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TokensService } from '../tokens/tokens.service';

const UNLOCK_DURATION_DAYS = 30;
const TOKENS_PER_UNLOCK = 1;

@Injectable()
export class UnlocksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokensService: TokensService,
    private readonly config: ConfigService,
  ) {}

  async checkUnlock(userId: string, roomId: string) {
    const unlock = await this.prisma.contactUnlock.findUnique({
      where: { seekerId_roomId: { seekerId: userId, roomId } },
    });

    if (!unlock) {
      return { unlocked: false };
    }

    if (unlock.expiresAt < new Date()) {
      return { unlocked: false, expired: true };
    }

    return { unlocked: true, expiresAt: unlock.expiresAt };
  }

  private async getListingContact(roomId: string) {
    const room = await this.prisma.room.findFirst({
      where: { id: roomId, deletedAt: null },
      include: {
        listingContact: true,
        property: {
          include: {
            propertyManagers: {
              include: { user: true },
              take: 1,
            },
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

    let contact = room.listingContact;

    if (!contact && room.property.propertyManagers.length > 0) {
      contact = room.property.propertyManagers[0].user;
    }

    if (!contact && room.property.organization.members.length > 0) {
      contact = room.property.organization.members[0].user;
    }

    if (!contact) {
      throw new BadRequestException('No contact available for this listing');
    }

    return {
      id: contact.id,
      name: contact.fullName || 'Property Contact',
      phone: contact.phone || null,
      email: contact.email,
    };
  }

  async unlockContact(userId: string, roomId: string) {
    const room = await this.prisma.room.findFirst({
      where: { id: roomId, deletedAt: null },
      include: { property: true },
    });

    if (!room) {
      throw new NotFoundException('Room not found');
    }

    if (!room.listedForRent && !room.readyToRent) {
      throw new BadRequestException('This listing is not currently available');
    }

    const existingUnlock = await this.checkUnlock(userId, roomId);
    if (existingUnlock.unlocked) {
      return this.getUnlockDetails(userId, roomId);
    }

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const maxPer24h = Number(this.config.get<string>('MARKETPLACE_MAX_UNLOCKS_PER_24H') ?? '40');
    if (Number.isFinite(maxPer24h) && maxPer24h > 0) {
      const recentDistinct = await this.prisma.contactUnlock.count({
        where: { seekerId: userId, unlockedAt: { gte: since } },
      });
      if (recentDistinct >= maxPer24h) {
        throw new HttpException(
          `Listing unlock limit reached (${maxPer24h} per 24 hours). Try again later or contact support.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const hasTokens = await this.tokensService.hasEnoughTokens(userId, TOKENS_PER_UNLOCK);
    if (!hasTokens) {
      throw new ForbiddenException('Insufficient token balance. Please purchase more tokens.');
    }

    const deducted = await this.tokensService.deductTokens(userId, TOKENS_PER_UNLOCK);
    if (!deducted) {
      throw new ForbiddenException('Failed to deduct tokens. Please try again.');
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + UNLOCK_DURATION_DAYS);

    await this.prisma.contactUnlock.upsert({
      where: { seekerId_roomId: { seekerId: userId, roomId } },
      create: {
        seekerId: userId,
        roomId,
        tokensSpent: TOKENS_PER_UNLOCK,
        expiresAt,
      },
      update: {
        tokensSpent: { increment: TOKENS_PER_UNLOCK },
        unlockedAt: new Date(),
        expiresAt,
      },
    });

    return this.getUnlockDetails(userId, roomId);
  }

  async getUnlockDetails(userId: string, roomId: string) {
    const unlock = await this.prisma.contactUnlock.findUnique({
      where: { seekerId_roomId: { seekerId: userId, roomId } },
    });

    if (!unlock || unlock.expiresAt < new Date()) {
      throw new ForbiddenException('You have not unlocked this listing');
    }

    const room = await this.prisma.room.findFirst({
      where: { id: roomId, deletedAt: null },
      include: { property: true },
    });

    if (!room) {
      throw new NotFoundException('Room not found');
    }

    const contactInfo = await this.getListingContact(roomId);

    return {
      unlock: {
        id: unlock.id,
        unlockedAt: unlock.unlockedAt,
        expiresAt: unlock.expiresAt,
        tokensSpent: unlock.tokensSpent,
      },
      contactInfo,
      exactAddress: room.exactAddress || room.property.address || null,
      coordinates: room.coordinates as { lat: number; lng: number } | null,
      protectedImages: room.protectedImages,
      protectedDescription: room.protectedDescription,
    };
  }

  async getUserUnlocks(userId: string) {
    const unlocks = await this.prisma.contactUnlock.findMany({
      where: {
        seekerId: userId,
        expiresAt: { gt: new Date() },
      },
      include: {
        room: {
          include: {
            property: {
              select: {
                name: true,
                district: true,
                city: true,
                organization: { select: { currency: true } },
              },
            },
          },
        },
      },
      orderBy: { unlockedAt: 'desc' },
    });

    return unlocks.map((u) => ({
      id: u.id,
      roomId: u.roomId,
      unlockedAt: u.unlockedAt,
      expiresAt: u.expiresAt,
      tokensSpent: u.tokensSpent,
      room: {
        id: u.room.id,
        roomNumber: u.room.roomNumber,
        category: u.room.category,
        monthlyRent: u.room.monthlyRent,
        currency:
          u.room.rentCurrency ?? u.room.property.organization?.currency ?? 'GHS',
        propertyName: u.room.property.name,
        district: u.room.property.district,
        city: u.room.property.city,
      },
    }));
  }
}
