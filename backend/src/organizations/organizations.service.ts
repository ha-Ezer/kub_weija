import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';
import { CreateOrganizationDto, UpdateOrganizationDto, AddMemberDto } from './dto';

@Injectable()
export class OrganizationsService {
  constructor(private prisma: PrismaService) {}

  async isSlugTaken(slug: string): Promise<boolean> {
    const existing = await this.prisma.organization.findUnique({
      where: { slug },
      select: { id: true },
    });
    return Boolean(existing);
  }

  async create(dto: CreateOrganizationDto, creatorId: string) {
    const existing = await this.prisma.organization.findUnique({
      where: { slug: dto.slug },
    });

    if (existing) {
      throw new ConflictException('Organization slug already exists');
    }

    const organization = await this.prisma.organization.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        currency: dto.currency,
        timezone: dto.timezone,
        logoUrl: dto.logoUrl,
        members: {
          create: {
            userId: creatorId,
            role: Role.PROPERTY_OWNER,
          },
        },
      },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                fullName: true,
              },
            },
          },
        },
      },
    });

    return organization;
  }

  async findAllForUser(userId: string, platformScope = false) {
    if (platformScope) {
      const orgs = await this.prisma.organization.findMany({
        where: { deletedAt: null },
        orderBy: { name: 'asc' },
        include: {
          _count: {
            select: {
              properties: true,
              members: true,
            },
          },
        },
      });

      return orgs.map((o) => ({
        id: o.id,
        name: o.name,
        slug: o.slug,
        currency: o.currency,
        timezone: o.timezone,
        logoUrl: o.logoUrl,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
        role: 'PLATFORM',
        propertyCount: o._count.properties,
        memberCount: o._count.members,
      }));
    }

    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId, organization: { deletedAt: null } },
      include: {
        organization: {
          include: {
            _count: {
              select: {
                properties: true,
                members: true,
              },
            },
          },
        },
      },
    });

    return memberships.map((m) => ({
      ...m.organization,
      role: m.role,
      propertyCount: m.organization._count.properties,
      memberCount: m.organization._count.members,
    }));
  }

  async findOne(organizationId: string, userId: string) {
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
      include: {
        organization: {
          include: {
            members: {
              include: {
                user: {
                  select: {
                    id: true,
                    email: true,
                    fullName: true,
                    avatarUrl: true,
                  },
                },
              },
            },
            _count: {
              select: {
                properties: true,
              },
            },
          },
        },
      },
    });

    if (!membership || membership.organization.deletedAt) {
      throw new ForbiddenException('You are not a member of this organization');
    }

    return {
      ...membership.organization,
      currentUserRole: membership.role,
    };
  }

  async update(organizationId: string, dto: UpdateOrganizationDto, userId: string) {
    await this.checkOwnerPermission(organizationId, userId);

    const organization = await this.prisma.organization.update({
      where: { id: organizationId },
      data: dto,
    });

    return organization;
  }

  async addMember(organizationId: string, dto: AddMemberDto, inviterId: string) {
    await this.checkOwnerPermission(organizationId, inviterId);

    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (!user) {
      throw new NotFoundException('User not found. They must register first.');
    }

    const existingMembership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId: user.id },
      },
    });

    if (existingMembership) {
      throw new ConflictException('User is already a member of this organization');
    }

    const membership = await this.prisma.organizationMember.create({
      data: {
        organizationId,
        userId: user.id,
        role: dto.role,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
          },
        },
      },
    });

    return membership;
  }

  async updateMemberRole(
    organizationId: string,
    memberUserId: string,
    role: Role,
    userId: string,
  ) {
    await this.checkOwnerPermission(organizationId, userId);

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId: memberUserId },
      },
    });

    if (!membership) {
      throw new NotFoundException('Member not found');
    }

    if (memberUserId === userId) {
      throw new ForbiddenException('Cannot change your own role');
    }

    const updated = await this.prisma.organizationMember.update({
      where: { id: membership.id },
      data: { role },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
          },
        },
      },
    });

    return updated;
  }

  async removeMember(organizationId: string, memberId: string, userId: string) {
    await this.checkOwnerPermission(organizationId, userId);

    if (memberId === userId) {
      throw new ForbiddenException('Cannot remove yourself');
    }

    const membership = await this.prisma.organizationMember.findFirst({
      where: {
        organizationId,
        userId: memberId,
      },
    });

    if (!membership) {
      throw new NotFoundException('Member not found');
    }

    await this.prisma.organizationMember.delete({
      where: { id: membership.id },
    });

    return { message: 'Member removed successfully' };
  }

  async delete(organizationId: string, userId: string) {
    await this.checkOwnerPermission(organizationId, userId);

    await this.prisma.organization.update({
      where: { id: organizationId },
      data: { deletedAt: new Date() },
    });

    return { message: 'Organization deleted successfully' };
  }

  private async checkOwnerPermission(organizationId: string, userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (user?.isSuperAdmin) {
      return;
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
    });

    if (!membership || membership.role !== Role.PROPERTY_OWNER) {
      throw new ForbiddenException('Only organization owners can perform this action');
    }
  }

  async getUserRole(organizationId: string, userId: string): Promise<Role | null> {
    const membership = await this.prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: { organizationId, userId },
      },
    });

    return membership?.role || null;
  }
}
