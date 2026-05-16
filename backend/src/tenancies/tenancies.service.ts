import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { Prisma, TenancyStatus } from '@prisma/client';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';
import {
  CreateTenancyDto,
  UpdateTenancyDto,
  RecordPaymentDto,
  AddDocumentDto,
  TenancyQueryDto,
} from './dto';
import { NotificationsService } from '../notifications';
import { AuditService } from '../audit';
import { UploadsService } from '../uploads';

@Injectable()
export class TenanciesService {
  private readonly logger = new Logger(TenanciesService.name);

  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private auditService: AuditService,
    private uploadsService: UploadsService,
  ) {}

  async create(dto: CreateTenancyDto, userId: string) {
    const room = await this.prisma.room.findUnique({
      where: { id: dto.roomId },
      include: { property: true },
    });

    if (!room || room.deletedAt) {
      throw new NotFoundException('Room not found');
    }

    await this.verifyPropertyAccess(room.propertyId, userId);

    const existingTenancy = await this.prisma.tenancy.findFirst({
      where: {
        roomId: dto.roomId,
        status: TenancyStatus.ACTIVE,
      },
    });

    if (existingTenancy) {
      throw new ConflictException('Room already has an active tenancy');
    }

    const tenant = await this.prisma.user.findUnique({
      where: { id: dto.tenantId },
    });

    if (!tenant || tenant.deletedAt) {
      throw new NotFoundException('Tenant not found');
    }

    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    if (endDate <= startDate) {
      throw new BadRequestException('End date must be after start date');
    }

    const tenancy = await this.prisma.tenancy.create({
      data: {
        roomId: dto.roomId,
        tenantId: dto.tenantId,
        startDate,
        endDate,
        monthlyRent: dto.monthlyRent,
        deposit: dto.deposit ?? 0,
        totalDue: dto.totalDue ?? 0,
        totalPaid: dto.totalPaid ?? 0,
        status: TenancyStatus.ACTIVE,
        notes: dto.notes,
        telNumber: dto.telNumber,
        ecgMeterNo: dto.ecgMeterNo,
        tenantEmail: dto.tenantEmail,
        linkToInfo: dto.linkToInfo,
      },
      include: {
        room: { select: { roomNumber: true, propertyId: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
      },
    });

    const property = await this.prisma.property.findUnique({
      where: { id: room.propertyId },
    });

    if (property) {
      const existingMembership = await this.prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId: property.organizationId,
            userId: dto.tenantId,
          },
        },
      });

      if (!existingMembership) {
        await this.prisma.organizationMember.create({
          data: {
            organizationId: property.organizationId,
            userId: dto.tenantId,
            role: Role.TENANT,
          },
        });
      }
    }

    return this.enrichTenancy(tenancy);
  }

  async findAll(query: TenancyQueryDto, userId: string) {
    const { propertyId, status, page = 1, limit = 50 } = query;
    await this.verifyPropertyAccess(propertyId, userId);
    const skip = (page - 1) * limit;

    const where: Prisma.TenancyWhereInput = {
      room: { propertyId, deletedAt: null },
    };
    if (status) where.status = status;

    const [items, total] = await Promise.all([
      this.prisma.tenancy.findMany({
        where,
        skip,
        take: limit,
        orderBy: { startDate: 'desc' },
        include: {
          room: { select: { id: true, roomNumber: true, propertyId: true } },
          tenant: { select: { id: true, fullName: true, email: true, phone: true, isVerified: true } },
          documents: true,
        },
      }),
      this.prisma.tenancy.count({ where }),
    ]);

    return {
      tenancies: items.map((t) => this.enrichTenancy(t)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  async findOne(tenancyId: string, userId: string) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: {
        room: {
          select: {
            id: true,
            roomNumber: true,
            propertyId: true,
            property: {
              select: {
                id: true,
                name: true,
                organizationId: true,
                organization: { select: { currency: true } },
              },
            },
          },
        },
        tenant: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            avatarUrl: true,
          },
        },
        documents: true,
        payments: { orderBy: { recordedAt: 'desc' } },
      },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    await this.verifyTenancyAccess(tenancy, userId);

    return this.enrichTenancy(tenancy);
  }

  async update(tenancyId: string, dto: UpdateTenancyDto, userId: string) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: { room: { select: { propertyId: true } } },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    await this.verifyPropertyAccess(tenancy.room.propertyId, userId);

    if (dto.startDate !== undefined || dto.endDate !== undefined) {
      const startDate = dto.startDate ? new Date(dto.startDate) : tenancy.startDate;
      const endDate = dto.endDate ? new Date(dto.endDate) : tenancy.endDate;
      if (endDate <= startDate) {
        throw new BadRequestException('End date must be after start date');
      }
    }

    const data: Prisma.TenancyUpdateInput = {};
    if (dto.startDate !== undefined) data.startDate = new Date(dto.startDate);
    if (dto.endDate !== undefined) data.endDate = new Date(dto.endDate);
    if (dto.monthlyRent !== undefined) data.monthlyRent = dto.monthlyRent;
    if (dto.deposit !== undefined) data.deposit = dto.deposit;
    if (dto.totalDue !== undefined) data.totalDue = dto.totalDue;
    if (dto.totalPaid !== undefined) data.totalPaid = dto.totalPaid;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.notes !== undefined) data.notes = dto.notes;
    if (dto.telNumber !== undefined) data.telNumber = dto.telNumber;
    if (dto.ecgMeterNo !== undefined) data.ecgMeterNo = dto.ecgMeterNo;
    if (dto.tenantEmail !== undefined) data.tenantEmail = dto.tenantEmail;
    if (dto.linkToInfo !== undefined) data.linkToInfo = dto.linkToInfo;

    const updated = await this.prisma.tenancy.update({
      where: { id: tenancyId },
      data,
      include: {
        room: { select: { roomNumber: true, propertyId: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
      },
    });

    return this.enrichTenancy(updated);
  }

  async recordPayment(tenancyId: string, dto: RecordPaymentDto, userId: string) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: { room: { select: { propertyId: true } } },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    await this.verifyPropertyAccess(tenancy.room.propertyId, userId);

    const previousBalance = Number(tenancy.totalDue) - Number(tenancy.totalPaid);
    const newTotalPaid = Number(tenancy.totalPaid) + dto.amount;
    const newBalance = Number(tenancy.totalDue) - newTotalPaid;
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.tenancyPayment.create({
        data: {
          tenancyId,
          amount: dto.amount,
          reference: dto.reference ?? null,
          notes: dto.notes ?? null,
          recordedById: userId,
        },
      });
      return tx.tenancy.update({
        where: { id: tenancyId },
        data: {
          totalPaid: newTotalPaid,
        },
        include: {
          room: { select: { roomNumber: true, propertyId: true } },
          tenant: { select: { id: true, fullName: true, email: true } },
          payments: { orderBy: { recordedAt: 'desc' } },
        },
      });
    });

    const [actor, property] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true },
      }),
      this.prisma.property.findUnique({
        where: { id: tenancy.room.propertyId },
        select: { organizationId: true },
      }),
    ]);

    void this.auditService
      .logPayment(
        userId,
        actor?.email ?? 'unknown',
        tenancyId,
        dto.amount,
        previousBalance,
        newBalance,
        property?.organizationId,
      )
      .catch(() => {});

    return this.enrichTenancy(updated);
  }

  async addDocument(tenancyId: string, dto: AddDocumentDto, userId: string) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: { room: { select: { propertyId: true } } },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    await this.verifyTenancyAccess(tenancy, userId);

    return this.prisma.tenancyDocument.create({
      data: {
        tenancyId,
        title: dto.title,
        fileUrl: dto.fileUrl,
        fileType: dto.fileType,
        uploadedByUserId: userId,
      },
    });
  }

  async removeDocument(tenancyId: string, documentId: string, userId: string) {
    const document = await this.prisma.tenancyDocument.findUnique({
      where: { id: documentId },
      include: {
        tenancy: { include: { room: { select: { propertyId: true } } } },
      },
    });

    if (!document || document.tenancyId !== tenancyId) {
      throw new NotFoundException('Document not found');
    }

    const propertyId = document.tenancy.room.propertyId;
    const canManage = await this.userCanManageProperty(propertyId, userId);
    if (!canManage) {
      if (
        document.tenancy.tenantId !== userId ||
        document.uploadedByUserId !== userId
      ) {
        throw new ForbiddenException(
          'You can only remove documents you uploaded yourself',
        );
      }
    }

    const fileUrl = document.fileUrl;

    await this.prisma.tenancyDocument.delete({
      where: { id: documentId },
    });

    void this.uploadsService.deleteFile(fileUrl).catch((err) => {
      this.logger.warn(
        `Could not delete stored file for document ${documentId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    });

    return { message: 'Document removed successfully' };
  }

  async terminate(tenancyId: string, userId: string) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: { room: { select: { propertyId: true } } },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    await this.verifyPropertyAccess(tenancy.room.propertyId, userId);

    if (tenancy.status === TenancyStatus.TERMINATED) {
      throw new BadRequestException('Tenancy is already terminated');
    }

    const updated = await this.prisma.tenancy.update({
      where: { id: tenancyId },
      data: {
        status: TenancyStatus.TERMINATED,
        terminatedAt: new Date(),
      },
      include: {
        room: { select: { roomNumber: true, propertyId: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
      },
    });

    return this.enrichTenancy(updated);
  }

  async renew(tenancyId: string, newEndDate: string, additionalDue: number, userId: string) {
    const tenancy = await this.prisma.tenancy.findUnique({
      where: { id: tenancyId },
      include: { room: { select: { propertyId: true } } },
    });

    if (!tenancy) {
      throw new NotFoundException('Tenancy not found');
    }

    await this.verifyPropertyAccess(tenancy.room.propertyId, userId);

    const endDate = new Date(newEndDate);
    if (endDate <= tenancy.endDate) {
      throw new BadRequestException('New end date must be after current end date');
    }

    const updated = await this.prisma.tenancy.update({
      where: { id: tenancyId },
      data: {
        endDate,
        totalDue: Number(tenancy.totalDue) + additionalDue,
        status: TenancyStatus.ACTIVE,
      },
      include: {
        room: { select: { roomNumber: true, propertyId: true } },
        tenant: { select: { id: true, fullName: true, email: true } },
      },
    });

    return this.enrichTenancy(updated);
  }

  async getMyTenancies(userId: string) {
    const tenancies = await this.prisma.tenancy.findMany({
      where: { tenantId: userId },
      orderBy: { startDate: 'desc' },
      include: {
        tenant: { select: { fullName: true, email: true } },
        room: {
          select: {
            id: true,
            roomNumber: true,
            propertyId: true,
            property: {
              select: {
                id: true,
                name: true,
                address: true,
                organizationId: true,
                organization: { select: { currency: true } },
              },
            },
          },
        },
        documents: true,
        payments: { orderBy: { recordedAt: 'desc' } },
      },
    });

    return tenancies.map((t) => {
      const enriched = this.enrichTenancy(t);

      if (
        t.status === TenancyStatus.ACTIVE &&
        enriched.daysRemaining !== null &&
        enriched.daysRemaining <= 30 &&
        enriched.daysRemaining >= 0
      ) {
        const tenantName =
          t.tenant.fullName?.trim() || t.tenant.email || 'Tenant';
        void this.notificationsService
          .notifyTenancyExpiringIfNeeded({
            tenancyId: t.id,
            tenantId: userId,
            tenantName,
            roomNumber: t.room.roomNumber,
            propertyName: t.room.property.name,
            endDate: t.endDate,
            daysRemaining: enriched.daysRemaining,
            roomId: t.room.id,
            propertyId: t.room.propertyId,
            organizationId: t.room.property.organizationId,
          })
          .catch((err) => this.logger.error(err));
      }

      return enriched;
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private enrichTenancy(tenancy: any) {
    const balance = Number(tenancy.totalDue) - Number(tenancy.totalPaid);

    let daysRemaining: number | null = null;
    let statusLabel: string = tenancy.status;

    if (tenancy.endDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const endDate = new Date(tenancy.endDate);
      endDate.setHours(0, 0, 0, 0);

      daysRemaining = Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

      if (tenancy.status === TenancyStatus.ACTIVE) {
        if (daysRemaining <= 0) {
          statusLabel = 'EXPIRED';
        } else if (daysRemaining <= 30) {
          statusLabel = 'EXPIRING_SOON';
        }
      }
    }

    return {
      ...tenancy,
      balance,
      daysRemaining,
      statusLabel,
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async verifyTenancyAccess(tenancy: any, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) return;

    if (tenancy.tenantId === userId) return;

    const propertyId = tenancy.room?.propertyId;
    if (!propertyId) {
      throw new ForbiddenException('Access denied');
    }
    await this.verifyPropertyAccess(propertyId, userId);
  }

  /** True if the user can manage this property (owner, assigned manager, super admin). */
  private async userCanManageProperty(
    propertyId: string,
    userId: string,
  ): Promise<boolean> {
    try {
      await this.verifyPropertyAccess(propertyId, userId);
      return true;
    } catch (e) {
      if (e instanceof ForbiddenException || e instanceof NotFoundException) {
        return false;
      }
      throw e;
    }
  }

  private async verifyPropertyAccess(propertyId: string, userId: string) {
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
