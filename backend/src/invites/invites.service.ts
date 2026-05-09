import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role, TenancyStatus, Prisma } from '@prisma/client';
import { CreateInviteDto, InviteTenantDto } from './dto';
import { randomBytes } from 'crypto';
import { NotificationsService } from '../notifications';

type TenantInvitePayload = {
  startDate: string;
  endDate: string;
  monthlyRent: number;
  deposit?: number;
  totalDue?: number;
  notes?: string | null;
};

const INVITE_EXPIRY_DAYS = 7;

@Injectable()
export class InvitesService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
  ) {}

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

    await this.notificationsService.onInviteDispatched({
      inviterId,
      invite: {
        id: invite.id,
        email: invite.email,
        token: invite.token,
        role: String(invite.role),
        expiresAt: invite.expiresAt,
        organization: invite.organization,
        property: invite.property,
        room: invite.room,
        inviter: invite.inviter,
      },
    });

    return invite;
  }

  /**
   * Invite a tenant to a room with lease terms stored on the invite (accepted via POST …/accept).
   */
  async inviteTenant(dto: InviteTenantDto, inviterId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: dto.roomId },
      include: { property: true },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyInviteAccess(room.propertyId, inviterId);
    await this.verifyInviterPermission(
      room.property.organizationId,
      inviterId,
      Role.TENANT,
    );

    const existingTenancy = await this.prisma.tenancy.findFirst({
      where: {
        roomId: dto.roomId,
        status: TenancyStatus.ACTIVE,
      },
    });

    if (existingTenancy) {
      throw new ConflictException('Room already has an active tenancy');
    }

    const pendingRoomInvite = await this.prisma.invite.findFirst({
      where: {
        roomId: dto.roomId,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (pendingRoomInvite) {
      throw new ConflictException('Room already has a pending tenant invitation');
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (existingUser) {
      const existingMembership = await this.prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: room.property.organizationId,
            userId: existingUser.id,
          },
        },
      });

      if (existingMembership) {
        throw new ConflictException('User is already a member of this organization');
      }
    }

    const existingEmailInvite = await this.prisma.invite.findFirst({
      where: {
        email: dto.email.toLowerCase(),
        organizationId: room.property.organizationId,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (existingEmailInvite) {
      throw new ConflictException('An active invitation already exists for this email');
    }

    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);
    if (endDate <= startDate) {
      throw new BadRequestException('End date must be after start date');
    }

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + INVITE_EXPIRY_DAYS);

    const tenantInvitePayload: TenantInvitePayload = {
      startDate: dto.startDate,
      endDate: dto.endDate,
      monthlyRent: dto.monthlyRent,
      deposit: dto.deposit ?? 0,
      totalDue: dto.totalDue ?? 0,
      notes: dto.notes ?? null,
    };

    const invite = await this.prisma.invite.create({
      data: {
        email: dto.email.toLowerCase(),
        token,
        role: Role.TENANT,
        organizationId: room.property.organizationId,
        propertyId: room.propertyId,
        roomId: dto.roomId,
        inviterId,
        expiresAt,
        tenantInvitePayload: tenantInvitePayload as Prisma.InputJsonValue,
      },
      include: {
        organization: { select: { name: true } },
        property: { select: { name: true } },
        room: { select: { roomNumber: true } },
        inviter: { select: { fullName: true, email: true } },
      },
    });

    await this.notificationsService.onInviteDispatched({
      inviterId,
      invite: {
        id: invite.id,
        email: invite.email,
        token: invite.token,
        role: String(invite.role),
        expiresAt: invite.expiresAt,
        organization: invite.organization,
        property: invite.property,
        room: invite.room,
        inviter: invite.inviter,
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

      await tx.organizationMember.upsert({
        where: {
          organizationId_userId: {
            organizationId: invite.organizationId,
            userId,
          },
        },
        update: {},
        create: {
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

      if (
        invite.role === Role.TENANT &&
        invite.roomId &&
        invite.tenantInvitePayload != null
      ) {
        const payload = this.parseTenantInvitePayload(invite.tenantInvitePayload);

        const activeTenancy = await tx.tenancy.findFirst({
          where: {
            roomId: invite.roomId,
            status: TenancyStatus.ACTIVE,
          },
        });

        if (activeTenancy) {
          throw new ConflictException('Room is no longer available');
        }

        const u = await tx.user.findUnique({ where: { id: userId } });

        await tx.tenancy.create({
          data: {
            roomId: invite.roomId,
            tenantId: userId,
            startDate: new Date(payload.startDate),
            endDate: new Date(payload.endDate),
            monthlyRent: payload.monthlyRent,
            deposit: payload.deposit ?? 0,
            totalDue: payload.totalDue ?? 0,
            totalPaid: 0,
            status: TenancyStatus.ACTIVE,
            notes: payload.notes ?? undefined,
            tenantEmail: u?.email,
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

  private parseTenantInvitePayload(raw: Prisma.JsonValue): TenantInvitePayload {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new BadRequestException('Invalid tenant invitation payload');
    }
    const o = raw as Record<string, unknown>;
    const startDate = o.startDate;
    const endDate = o.endDate;
    const monthlyRent = o.monthlyRent;
    if (typeof startDate !== 'string' || typeof endDate !== 'string') {
      throw new BadRequestException('Invalid tenant invitation payload');
    }
    if (typeof monthlyRent !== 'number' || monthlyRent < 0) {
      throw new BadRequestException('Invalid tenant invitation payload');
    }
    return {
      startDate,
      endDate,
      monthlyRent,
      deposit: typeof o.deposit === 'number' ? o.deposit : 0,
      totalDue: typeof o.totalDue === 'number' ? o.totalDue : 0,
      notes: typeof o.notes === 'string' ? o.notes : o.notes === null ? null : undefined,
    };
  }

  private async verifyPropertyInviteAccess(propertyId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      const p = await this.prisma.property.findUnique({ where: { id: propertyId } });
      if (!p || p.deletedAt) {
        throw new NotFoundException('Property not found');
      }
      return;
    }

    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property || property.deletedAt) {
      throw new NotFoundException('Property not found');
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: property.organizationId,
          userId,
        },
      },
    });

    if (!membership) {
      throw new ForbiddenException('Access denied');
    }

    if (membership.role === Role.PROPERTY_MANAGER) {
      const assignment = await this.prisma.propertyManager.findFirst({
        where: { propertyId, userId },
      });

      if (!assignment) {
        throw new ForbiddenException('You are not assigned to this property');
      }
    }
  }
}
