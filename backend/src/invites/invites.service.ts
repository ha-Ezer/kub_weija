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

type TenantInviteDocument = {
  title: string;
  fileUrl: string;
  fileType: string;
};

type TenantInvitePayload = {
  startDate: string;
  endDate: string;
  monthlyRent: number;
  deposit?: number;
  totalDue?: number;
  notes?: string | null;
  fullName?: string | null;
  phone?: string | null;
  documents?: TenantInviteDocument[];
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
      ...(dto.fullName?.trim() ? { fullName: dto.fullName.trim() } : {}),
      ...(dto.phone?.trim() ? { phone: dto.phone.trim() } : {}),
      ...(dto.documents?.length
        ? {
            documents: dto.documents.map((d) => ({
              title: d.title.trim(),
              fileUrl: d.fileUrl.trim(),
              fileType: d.fileType,
            })),
          }
        : {}),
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

  /**
   * Public invite metadata for landing/register flows (no secrets beyond the URL token).
   * Includes optional name/phone hints from tenant room invites when the inviter provided them.
   */
  async getPublicInvitePreview(token: string) {
    const invite = await this.findByToken(token);
    const prefill = this.tenantPrefillFromPayload(invite.role, invite.tenantInvitePayload);
    return {
      id: invite.id,
      email: invite.email,
      role: invite.role,
      organization: invite.organization,
      property: invite.property,
      room: invite.room,
      inviter: invite.inviter,
      expiresAt: invite.expiresAt,
      prefillFullName: prefill?.fullName ?? null,
      prefillPhone: prefill?.phone ?? null,
    };
  }

  private tenantPrefillFromPayload(
    role: Role,
    raw: Prisma.JsonValue | null | undefined,
  ): { fullName?: string; phone?: string } | null {
    if (role !== Role.TENANT || raw == null || typeof raw !== 'object' || Array.isArray(raw)) {
      return null;
    }
    const o = raw as Record<string, unknown>;
    const fullName = typeof o.fullName === 'string' ? o.fullName.trim() : '';
    const phone = typeof o.phone === 'string' ? o.phone.trim() : '';
    if (!fullName && !phone) return null;
    return {
      ...(fullName ? { fullName } : {}),
      ...(phone ? { phone } : {}),
    };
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

        const phone = payload.phone;
        const fullName = payload.fullName;
        if (phone || fullName) {
          await tx.user.update({
            where: { id: userId },
            data: {
              ...(phone ? { phone } : {}),
              ...(fullName ? { fullName } : {}),
            },
          });
        }

        const tenancy = await tx.tenancy.create({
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
            telNumber: phone || undefined,
          },
        });

        if (payload.documents?.length) {
          for (const doc of payload.documents) {
            await tx.tenancyDocument.create({
              data: {
                tenancyId: tenancy.id,
                title: doc.title,
                fileUrl: doc.fileUrl,
                fileType: doc.fileType,
                uploadedByUserId: invite.inviterId,
              },
            });
          }
        }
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

    if (
      targetRole === Role.PROPERTY_MANAGER &&
      membership.role !== Role.PROPERTY_OWNER
    ) {
      throw new ForbiddenException('Only property owners can invite property managers');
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
    const allowedTypes = new Set(['lease', 'id', 'receipt', 'other']);
    let documents: TenantInviteDocument[] | undefined;
    if (o.documents !== undefined) {
      if (!Array.isArray(o.documents)) {
        throw new BadRequestException('Invalid tenant invitation payload');
      }
      documents = [];
      for (const item of o.documents) {
        if (item === null || typeof item !== 'object' || Array.isArray(item)) {
          throw new BadRequestException('Invalid tenant invitation payload');
        }
        const row = item as Record<string, unknown>;
        const title = row.title;
        const fileUrl = row.fileUrl;
        const fileType = row.fileType;
        if (typeof title !== 'string' || title.length > 200) {
          throw new BadRequestException('Invalid tenant invitation payload');
        }
        if (typeof fileUrl !== 'string' || fileUrl.length > 2000) {
          throw new BadRequestException('Invalid tenant invitation payload');
        }
        if (typeof fileType !== 'string' || !allowedTypes.has(fileType)) {
          throw new BadRequestException('Invalid tenant invitation payload');
        }
        documents.push({ title: title.trim(), fileUrl: fileUrl.trim(), fileType });
      }
      if (documents.length > 20) {
        throw new BadRequestException('Invalid tenant invitation payload');
      }
    }

    let phone: string | undefined;
    if (o.phone !== undefined && o.phone !== null) {
      if (typeof o.phone !== 'string' || o.phone.length > 40) {
        throw new BadRequestException('Invalid tenant invitation payload');
      }
      const t = o.phone.trim();
      phone = t || undefined;
    }

    let fullName: string | undefined;
    if (o.fullName !== undefined && o.fullName !== null) {
      if (typeof o.fullName !== 'string' || o.fullName.length > 120) {
        throw new BadRequestException('Invalid tenant invitation payload');
      }
      const n = o.fullName.trim();
      fullName = n || undefined;
    }

    return {
      startDate,
      endDate,
      monthlyRent,
      deposit: typeof o.deposit === 'number' ? o.deposit : 0,
      totalDue: typeof o.totalDue === 'number' ? o.totalDue : 0,
      notes: typeof o.notes === 'string' ? o.notes : o.notes === null ? null : undefined,
      ...(fullName ? { fullName } : {}),
      ...(phone ? { phone } : {}),
      ...(documents?.length ? { documents } : {}),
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
