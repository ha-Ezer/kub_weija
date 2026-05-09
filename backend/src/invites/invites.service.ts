import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';
import { CreateInviteDto } from './dto';
import { randomBytes } from 'crypto';

const INVITE_EXPIRY_DAYS = 7;

@Injectable()
export class InvitesService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateInviteDto, inviterId: string) {
    await this.verifyInviterPermission(dto.organizationId, inviterId, dto.role);

    if (dto.role === Role.PROPERTY_MANAGER && !dto.propertyId) {
      throw new BadRequestException('Property ID required for manager invites');
    }

    if (dto.role === Role.TENANT && !dto.roomId) {
      throw new BadRequestException('Room ID required for tenant invites');
    }

    await this.validatePropertyAndRoom(dto);

    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (existingUser) {
      const existingMembership = await this.prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: dto.organizationId,
            userId: existingUser.id,
          },
        },
      });

      if (existingMembership) {
        throw new ConflictException('User is already a member of this organization');
      }
    }

    const existingInvite = await this.prisma.invite.findFirst({
      where: {
        email: dto.email.toLowerCase(),
        organizationId: dto.organizationId,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (existingInvite) {
      throw new ConflictException('An active invitation already exists for this email');
    }

    const token = randomBytes(32).toString('hex');

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + INVITE_EXPIRY_DAYS);

    const invite = await this.prisma.invite.create({
      data: {
        email: dto.email.toLowerCase(),
        token,
        role: dto.role,
        organizationId: dto.organizationId,
        propertyId: dto.propertyId,
        roomId: dto.roomId,
        inviterId,
        expiresAt,
      },
      include: {
        organization: { select: { name: true } },
        property: { select: { name: true } },
        room: { select: { roomNumber: true } },
        inviter: { select: { fullName: true, email: true } },
      },
    });

    return invite;
  }

  async findByToken(token: string) {
    const invite = await this.prisma.invite.findUnique({
      where: { token },
      include: {
        organization: { select: { id: true, name: true } },
        property: { select: { id: true, name: true } },
        room: { select: { id: true, roomNumber: true } },
        inviter: { select: { fullName: true } },
      },
    });

    if (!invite) {
      throw new NotFoundException('Invitation not found');
    }

    if (invite.consumedAt) {
      throw new BadRequestException('Invitation has already been used');
    }

    if (invite.expiresAt < new Date()) {
      throw new BadRequestException('Invitation has expired');
    }

    return invite;
  }

  async accept(token: string, userId: string) {
    const invite = await this.findByToken(token);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.email.toLowerCase() !== invite.email.toLowerCase()) {
      throw new ForbiddenException('Invitation is for a different email address');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.invite.update({
        where: { id: invite.id },
        data: {
          consumedAt: new Date(),
          inviteeId: userId,
        },
      });

      await tx.organizationMember.create({
        data: {
          organizationId: invite.organizationId,
          userId,
          role: invite.role,
        },
      });

      if (invite.role === Role.PROPERTY_MANAGER && invite.propertyId) {
        await tx.propertyManager.create({
          data: {
            propertyId: invite.propertyId,
            userId,
            invitedById: invite.inviterId,
          },
        });
      }
    });

    return {
      message: 'Invitation accepted successfully',
      organizationId: invite.organizationId,
      role: invite.role,
    };
  }

  async findAllForOrganization(organizationId: string, userId: string) {
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
    });

    if (!membership || membership.role === Role.TENANT) {
      throw new ForbiddenException('Access denied');
    }

    const invites = await this.prisma.invite.findMany({
      where: { organizationId },
      include: {
        property: { select: { name: true } },
        room: { select: { roomNumber: true } },
        inviter: { select: { fullName: true, email: true } },
        invitee: { select: { fullName: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return invites.map((inv) => ({
      ...inv,
      status: this.getInviteStatus(inv),
    }));
  }

  async resend(inviteId: string, userId: string) {
    const invite = await this.prisma.invite.findUnique({
      where: { id: inviteId },
      include: { organization: true },
    });

    if (!invite) {
      throw new NotFoundException('Invitation not found');
    }

    await this.verifyInviterPermission(invite.organizationId, userId, invite.role);

    if (invite.consumedAt) {
      throw new BadRequestException('Invitation has already been used');
    }

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + INVITE_EXPIRY_DAYS);

    await this.prisma.invite.update({
      where: { id: inviteId },
      data: { expiresAt },
    });

    return { message: 'Invitation resent successfully' };
  }

  async revoke(inviteId: string, userId: string) {
    const invite = await this.prisma.invite.findUnique({
      where: { id: inviteId },
    });

    if (!invite) {
      throw new NotFoundException('Invitation not found');
    }

    await this.verifyInviterPermission(invite.organizationId, userId, invite.role);

    if (invite.consumedAt) {
      throw new BadRequestException('Cannot revoke a used invitation');
    }

    await this.prisma.invite.delete({
      where: { id: inviteId },
    });

    return { message: 'Invitation revoked successfully' };
  }

  private async validatePropertyAndRoom(dto: CreateInviteDto) {
    if (dto.propertyId) {
      const prop = await this.prisma.property.findFirst({
        where: {
          id: dto.propertyId,
          organizationId: dto.organizationId,
          deletedAt: null,
        },
      });
      if (!prop) {
        throw new BadRequestException('Property not found in this organization');
      }
    }

    if (dto.roomId) {
      const room = await this.prisma.room.findFirst({
        where: {
          id: dto.roomId,
          deletedAt: null,
          property: {
            organizationId: dto.organizationId,
            deletedAt: null,
          },
        },
        include: { property: true },
      });
      if (!room) {
        throw new BadRequestException('Room not found in this organization');
      }
      if (dto.propertyId && room.propertyId !== dto.propertyId) {
        throw new BadRequestException('Room does not belong to the specified property');
      }
    }
  }

  private async verifyInviterPermission(
    organizationId: string,
    inviterId: string,
    targetRole: Role,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: inviterId },
    });

    if (user?.isSuperAdmin) {
      return;
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId: inviterId },
      },
    });

    if (!membership) {
      throw new ForbiddenException('You are not a member of this organization');
    }

    if (targetRole === Role.PROPERTY_OWNER && membership.role !== Role.PROPERTY_OWNER) {
      throw new ForbiddenException('Only owners can invite other owners');
    }

    if (
      membership.role !== Role.PROPERTY_OWNER &&
      membership.role !== Role.PROPERTY_MANAGER
    ) {
      throw new ForbiddenException('You do not have permission to send invitations');
    }
  }

  private getInviteStatus(invite: { consumedAt: Date | null; expiresAt: Date }) {
    if (invite.consumedAt) {
      return 'accepted';
    }
    if (invite.expiresAt < new Date()) {
      return 'expired';
    }
    return 'pending';
  }
}
