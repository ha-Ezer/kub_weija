import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma';
import { UpdateUserDto, AdminUpdateUserDto, UpdatePreferencesDto } from './dto';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async findAll(page = 1, limit = 20, search?: string) {
    const skip = (page - 1) * limit;

    const where = search
      ? {
          OR: [
            { email: { contains: search, mode: 'insensitive' as const } },
            { fullName: { contains: search, mode: 'insensitive' as const } },
          ],
          deletedAt: null,
        }
      : { deletedAt: null };

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          avatarUrl: true,
          isVerified: true,
          isSuperAdmin: true,
          createdAt: true,
          memberships: {
            select: {
              role: true,
              organization: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        isVerified: true,
        isSuperAdmin: true,
        createdAt: true,
        memberships: {
          select: {
            role: true,
            organization: {
              select: {
                id: true,
                name: true,
                slug: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async updateProfile(userId: string, dto: UpdateUserDto) {
    const data: Prisma.UserUpdateInput = {};
    if (dto.fullName !== undefined) {
      const t = dto.fullName.trim();
      data.fullName = t === '' ? null : t;
    }
    if (dto.phone !== undefined) {
      const t = dto.phone.trim();
      data.phone = t === '' ? null : t;
    }
    if (dto.avatarUrl !== undefined) {
      const t = dto.avatarUrl.trim();
      data.avatarUrl = t === '' ? null : t;
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        isVerified: true,
      },
    });

    return user;
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    const row = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { preferences: true },
    });
    if (!row) {
      throw new NotFoundException('User not found');
    }

    const current = (row.preferences as Record<string, unknown> | null) ?? {};
    const onboarding = {
      ...((current.onboarding as Record<string, unknown> | undefined) ?? {}),
    };

    if (dto.seekerWelcomeSeen !== undefined) {
      onboarding.seekerWelcomeSeen = dto.seekerWelcomeSeen;
    }
    if (dto.ownerWizardCompleted !== undefined) {
      onboarding.ownerWizardCompleted = dto.ownerWizardCompleted;
    }
    if (dto.ownerWizardStep !== undefined) {
      onboarding.ownerWizardStep = dto.ownerWizardStep;
    }

    const preferences: Record<string, unknown> = { ...current, onboarding };
    if (dto.intent !== undefined) {
      preferences.intent = dto.intent;
    }
    if (dto.primaryOrganizationId !== undefined) {
      preferences.primaryOrganizationId = dto.primaryOrganizationId;
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { preferences: preferences as Prisma.InputJsonValue },
      select: { id: true, preferences: true },
    });
  }

  async adminUpdate(userId: string, dto: AdminUpdateUserDto, adminId: string) {
    if (userId === adminId && dto.isSuperAdmin === false) {
      throw new ForbiddenException('Cannot remove your own super admin status');
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        avatarUrl: true,
        isVerified: true,
        isSuperAdmin: true,
      },
    });

    return user;
  }

  async delete(userId: string, adminId: string) {
    if (userId === adminId) {
      throw new ForbiddenException('Cannot delete yourself');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { deletedAt: new Date() },
    });

    return { message: 'User deleted successfully' };
  }

  /**
   * Super admins may verify anyone. Property owners and property managers may verify users who are
   * tenants in their organization, or who hold a tenancy on a property they own or manage.
   */
  async verifyWithAuthorization(
    targetUserId: string,
    actor: { effectiveUserId: string; canManagePlatform: boolean },
  ) {
    const target = await this.prisma.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
      select: { id: true },
    });
    if (!target) {
      throw new NotFoundException('User not found');
    }

    if (actor.canManagePlatform) {
      return this.markUserVerified(targetUserId);
    }

    if (actor.effectiveUserId === targetUserId) {
      throw new ForbiddenException('You cannot verify your own account here');
    }

    const allowed = await this.canOrgStaffVerifyUser(actor.effectiveUserId, targetUserId);
    if (!allowed) {
      throw new ForbiddenException(
        'You can only verify tenants linked to organizations or properties you manage',
      );
    }

    return this.markUserVerified(targetUserId);
  }

  private async markUserVerified(userId: string) {
    return this.prisma.user.update({
      where: { id: userId },
      data: { isVerified: true },
      select: {
        id: true,
        email: true,
        isVerified: true,
      },
    });
  }

  private async canOrgStaffVerifyUser(actorId: string, targetId: string): Promise<boolean> {
    const orgBridge = await this.prisma.organizationMember.findFirst({
      where: {
        userId: actorId,
        role: { in: [Role.PROPERTY_OWNER, Role.PROPERTY_MANAGER] },
        organization: {
          members: {
            some: {
              userId: targetId,
              role: Role.TENANT,
            },
          },
        },
      },
      select: { id: true },
    });
    if (orgBridge) return true;

    const leaseAccess = await this.prisma.tenancy.findFirst({
      where: {
        tenantId: targetId,
        room: {
          deletedAt: null,
          property: {
            OR: [
              {
                organization: {
                  members: {
                    some: {
                      userId: actorId,
                      role: Role.PROPERTY_OWNER,
                    },
                  },
                },
              },
              {
                organization: {
                  members: {
                    some: {
                      userId: actorId,
                      role: Role.PROPERTY_MANAGER,
                    },
                  },
                },
              },
              {
                propertyManagers: {
                  some: { userId: actorId },
                },
              },
            ],
          },
        },
      },
      select: { id: true },
    });
    return Boolean(leaseAccess);
  }
}
