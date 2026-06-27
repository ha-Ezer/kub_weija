import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma, TenancyStatus } from '@prisma/client';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';
import {
  CreatePropertyDto,
  UpdatePropertyDto,
  PropertyQueryDto,
  UpdateManagerVisibilityDto,
} from './dto';

@Injectable()
export class PropertiesService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreatePropertyDto, userId: string) {
    await this.verifyOrgOwner(dto.organizationId, userId);

    const property = await this.prisma.property.create({
      data: {
        organizationId: dto.organizationId,
        name: dto.name,
        address: dto.address,
        city: dto.city,
        district: dto.district,
        country: dto.country || 'Ghana',
        description: dto.description,
        amenities: dto.amenities || [],
        images: dto.images || [],
        latitude: dto.latitude,
        longitude: dto.longitude,
      },
      include: {
        _count: { select: { rooms: true } },
      },
    });

    return property;
  }

  async findAll(query: PropertyQueryDto, userId: string) {
    const { organizationId, search, city, page = 1, limit = 20 } = query;
    const skip = (page - 1) * limit;

    const accessibleIds = await this.getAccessiblePropertyIds(userId, organizationId);
    if (accessibleIds.length === 0) {
      return {
        properties: [],
        pagination: { page, limit, total: 0, totalPages: 0 },
      };
    }

    const and: Prisma.PropertyWhereInput[] = [
      { deletedAt: null },
      { id: { in: accessibleIds } },
    ];

    if (search) {
      and.push({
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { address: { contains: search, mode: 'insensitive' } },
          { city: { contains: search, mode: 'insensitive' } },
        ],
      });
    }

    if (city) {
      and.push({ city: { equals: city, mode: 'insensitive' } });
    }

    const where: Prisma.PropertyWhereInput = { AND: and };

    const [properties, total] = await Promise.all([
      this.prisma.property.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          organization: { select: { id: true, name: true, currency: true } },
          _count: { select: { rooms: true } },
        },
      }),
      this.prisma.property.count({ where }),
    ]);

    return {
      properties,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(propertyId: string, userId: string) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      include: {
        organization: { select: { id: true, name: true, currency: true } },
        rooms: {
          where: { deletedAt: null },
          orderBy: { roomNumber: 'asc' },
          include: {
            tenancies: {
              where: { status: TenancyStatus.ACTIVE },
              include: {
                tenant: { select: { id: true, fullName: true, email: true } },
              },
            },
          },
        },
        _count: { select: { rooms: true } },
      },
    });

    if (!property || property.deletedAt) {
      throw new NotFoundException('Property not found');
    }

    await this.verifyPropertyAccess(propertyId, userId);

    const stats = await this.getPropertyStats(propertyId);

    return { ...property, stats };
  }

  async update(propertyId: string, dto: UpdatePropertyDto, userId: string) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property || property.deletedAt) {
      throw new NotFoundException('Property not found');
    }

    await this.verifyOrgOwner(property.organizationId, userId);

    const updated = await this.prisma.property.update({
      where: { id: propertyId },
      data: dto,
      include: {
        organization: { select: { id: true, name: true } },
        _count: { select: { rooms: true } },
      },
    });

    return updated;
  }

  async delete(propertyId: string, userId: string) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property || property.deletedAt) {
      throw new NotFoundException('Property not found');
    }

    await this.verifyOrgOwner(property.organizationId, userId);

    await this.prisma.property.update({
      where: { id: propertyId },
      data: { deletedAt: new Date() },
    });

    return { message: 'Property deleted successfully' };
  }

  async getManagers(propertyId: string, userId: string) {
    await this.verifyPropertyAccess(propertyId, userId);

    const managers = await this.prisma.propertyManager.findMany({
      where: { propertyId },
    });

    const userIds = managers.map((m) => m.userId);
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, email: true, fullName: true, avatarUrl: true },
    });

    const userMap = new Map(users.map((u) => [u.id, u]));

    return managers.map((m) => ({
      ...m,
      user: userMap.get(m.userId),
    }));
  }

  async getListingContactCandidates(propertyId: string, userId: string) {
    await this.verifyPropertyAccess(propertyId, userId);
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
      select: { organizationId: true },
    });
    if (!property) {
      throw new NotFoundException('Property not found');
    }

    const owners = await this.prisma.organizationMember.findMany({
      where: { organizationId: property.organizationId, role: Role.PROPERTY_OWNER },
      include: { user: { select: { id: true, email: true, fullName: true } } },
    });

    const managerRows = await this.prisma.propertyManager.findMany({
      where: { propertyId },
      include: { user: { select: { id: true, email: true, fullName: true } } },
    });

    const map = new Map<string, { id: string; email: string; fullName: string | null; role: string }>();
    for (const m of owners) {
      if (m.user) {
        map.set(m.user.id, {
          id: m.user.id,
          email: m.user.email,
          fullName: m.user.fullName,
          role: 'PROPERTY_OWNER',
        });
      }
    }
    for (const pm of managerRows) {
      if (!pm.user || map.has(pm.user.id)) continue;
      map.set(pm.user.id, {
        id: pm.user.id,
        email: pm.user.email,
        fullName: pm.user.fullName,
        role: 'PROPERTY_MANAGER',
      });
    }

    return [...map.values()].sort((a, b) => (a.fullName || a.email).localeCompare(b.fullName || b.email));
  }

  async updateManagerVisibility(
    propertyId: string,
    managerId: string,
    dto: UpdateManagerVisibilityDto,
    userId: string,
  ) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundException('Property not found');
    }

    await this.verifyOrgOwner(property.organizationId, userId);

    const manager = await this.prisma.propertyManager.findFirst({
      where: { propertyId, userId: managerId },
    });

    if (!manager) {
      throw new NotFoundException('Manager not found');
    }

    return this.prisma.propertyManager.update({
      where: { id: manager.id },
      data: { columnVisibility: dto.columnVisibility as Prisma.InputJsonValue },
    });
  }

  async removeManager(propertyId: string, managerId: string, userId: string) {
    const property = await this.prisma.property.findUnique({
      where: { id: propertyId },
    });

    if (!property) {
      throw new NotFoundException('Property not found');
    }

    await this.verifyOrgOwner(property.organizationId, userId);

    const manager = await this.prisma.propertyManager.findFirst({
      where: { propertyId, userId: managerId },
    });

    if (!manager) {
      throw new NotFoundException('Manager not found');
    }

    await this.prisma.propertyManager.delete({
      where: { id: manager.id },
    });

    return { message: 'Manager removed successfully' };
  }

  async getPropertyStats(propertyId: string) {
    const rooms = await this.prisma.room.findMany({
      where: { propertyId, deletedAt: null },
      include: {
        tenancies: {
          where: { status: TenancyStatus.ACTIVE },
        },
      },
    });

    const totalRooms = rooms.length;
    const occupiedRooms = rooms.filter((r) => r.tenancies.length > 0).length;
    const vacantRooms = totalRooms - occupiedRooms;
    const occupancyRate = totalRooms > 0 ? (occupiedRooms / totalRooms) * 100 : 0;

    let totalDue = 0;
    let totalPaid = 0;

    for (const room of rooms) {
      for (const tenancy of room.tenancies) {
        totalDue += Number(tenancy.totalDue);
        totalPaid += Number(tenancy.totalPaid);
      }
    }

    return {
      totalRooms,
      occupiedRooms,
      vacantRooms,
      occupancyRate: Math.round(occupancyRate * 10) / 10,
      totalDue,
      totalPaid,
      totalBalance: totalDue - totalPaid,
    };
  }

  private async getAccessiblePropertyIds(
    userId: string,
    organizationId?: string,
  ): Promise<string[]> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      const where: Prisma.PropertyWhereInput = { deletedAt: null };
      if (organizationId) where.organizationId = organizationId;
      const ps = await this.prisma.property.findMany({
        where,
        select: { id: true },
      });
      return ps.map((p) => p.id);
    }

    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId },
      select: { organizationId: true, role: true },
    });

    if (!memberships.length) return [];

    if (organizationId) {
      const allowed = memberships.some((m) => m.organizationId === organizationId);
      if (!allowed) throw new ForbiddenException('Access denied');
    }

    const orgFilter = organizationId
      ? [organizationId]
      : [...new Set(memberships.map((m) => m.organizationId))];

    const ownerOrgIds = memberships
      .filter((m) => m.role === Role.PROPERTY_OWNER && orgFilter.includes(m.organizationId))
      .map((m) => m.organizationId);

    const ownerProps =
      ownerOrgIds.length > 0
        ? await this.prisma.property.findMany({
            where: { organizationId: { in: ownerOrgIds }, deletedAt: null },
            select: { id: true },
          })
        : [];

    const managerAssignments = await this.prisma.propertyManager.findMany({
      where: { userId },
      select: { propertyId: true },
    });

    const managerProps =
      managerAssignments.length > 0
        ? await this.prisma.property.findMany({
            where: {
              id: { in: managerAssignments.map((a) => a.propertyId) },
              deletedAt: null,
              organizationId: { in: orgFilter },
            },
            select: { id: true },
          })
        : [];

    return [...new Set([...ownerProps.map((p) => p.id), ...managerProps.map((p) => p.id)])];
  }

  private async verifyOrgOwner(organizationId: string, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) return;

    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });

    if (!membership || membership.role !== Role.PROPERTY_OWNER) {
      throw new ForbiddenException('Only property owners can perform this action');
    }
  }

  private async verifyPropertyAccess(propertyId: string, userId: string) {
    const ids = await this.getAccessiblePropertyIds(userId);
    if (!ids.includes(propertyId)) {
      throw new ForbiddenException('Access denied');
    }
  }
}
