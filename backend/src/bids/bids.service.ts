import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role, BidStatus, VacancyAdStatus, Prisma } from '@prisma/client';
import { CreateBidDto, UpdateBidDto, BidQueryDto, ConfirmWinnerDto } from './dto';
import { NotificationsService } from '../notifications';
import { TenanciesService } from '../tenancies';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';

@Injectable()
export class BidsService {
  constructor(
    private prisma: PrismaService,
    private notificationsService: NotificationsService,
    private tenanciesService: TenanciesService,
    private featureFlags: FeatureFlagsService,
  ) {}

  async create(dto: CreateBidDto, userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });

    if (!user?.isSuperAdmin && !(await this.featureFlags.isEnabled('agent_bidding'))) {
      throw new ForbiddenException('Agent bidding is temporarily disabled');
    }

    const agentMembership = await this.prisma.organizationMember.findFirst({
      where: { userId, role: Role.REAL_ESTATE_AGENT },
    });

    if (!agentMembership && !user?.isSuperAdmin) {
      throw new ForbiddenException('Only real estate agents can submit bids');
    }

    const vacancyAd = await this.prisma.vacancyAd.findUnique({
      where: { id: dto.vacancyAdId },
      include: {
        room: { include: { property: true } },
      },
    });

    if (!vacancyAd) {
      throw new NotFoundException('Vacancy not found');
    }

    if (vacancyAd.status !== VacancyAdStatus.ACTIVE) {
      throw new BadRequestException('Vacancy is not active');
    }

    if (!vacancyAd.allowBidding) {
      throw new BadRequestException('This vacancy does not accept bids');
    }

    const now = new Date();
    if (vacancyAd.advertisedUntil && vacancyAd.advertisedUntil < now) {
      throw new BadRequestException('Vacancy has expired');
    }

    const existingBid = await this.prisma.bid.findFirst({
      where: {
        vacancyAdId: dto.vacancyAdId,
        agentId: userId,
        status: BidStatus.PENDING,
      },
    });

    if (existingBid) {
      throw new ConflictException(
        'You already have a pending bid on this vacancy',
      );
    }

    const bid = await this.prisma.bid.create({
      data: {
        vacancyAdId: dto.vacancyAdId,
        agentId: userId,
        proposedRent: dto.proposedRent,
        proposedMoveIn: new Date(dto.proposedMoveIn),
        proposedDeposit: dto.proposedDeposit,
        proposedLeaseTerm: dto.proposedLeaseTerm,
        tenantDescription: dto.tenantDescription,
        notes: dto.notes,
        status: BidStatus.PENDING,
      },
      include: {
        agent: { select: { id: true, fullName: true, email: true } },
        vacancyAd: {
          select: {
            askingRent: true,
            createdById: true,
            room: { select: { id: true, roomNumber: true } },
          },
        },
      },
    });

    const agentName =
      user?.fullName?.trim() || user?.email || 'An agent';

    await this.notificationsService.notifyBidSubmitted({
      recipientUserId: vacancyAd.createdById,
      agentName,
      roomNumber: vacancyAd.room.roomNumber,
      roomId: vacancyAd.roomId,
      bidId: bid.id,
      vacancyAdId: vacancyAd.id,
      proposedRent: dto.proposedRent,
    });

    return bid;
  }

  async update(bidId: string, dto: UpdateBidDto, userId: string) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
    });

    if (!bid) {
      throw new NotFoundException('Bid not found');
    }

    if (bid.agentId !== userId) {
      throw new ForbiddenException('You can only update your own bids');
    }

    if (bid.status !== BidStatus.PENDING) {
      throw new BadRequestException('Can only update pending bids');
    }

    const data: Prisma.BidUpdateInput = {};

    if (dto.proposedRent !== undefined) {
      data.proposedRent = dto.proposedRent;
    }
    if (dto.proposedMoveIn !== undefined) {
      data.proposedMoveIn = new Date(dto.proposedMoveIn);
    }
    if (dto.proposedDeposit !== undefined) {
      data.proposedDeposit = dto.proposedDeposit;
    }
    if (dto.proposedLeaseTerm !== undefined) {
      data.proposedLeaseTerm = dto.proposedLeaseTerm;
    }
    if (dto.tenantDescription !== undefined) {
      data.tenantDescription = dto.tenantDescription;
    }
    if (dto.notes !== undefined) {
      data.notes = dto.notes;
    }

    return this.prisma.bid.update({
      where: { id: bidId },
      data,
    });
  }

  async withdraw(bidId: string, userId: string) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
    });

    if (!bid) {
      throw new NotFoundException('Bid not found');
    }

    if (bid.agentId !== userId) {
      throw new ForbiddenException('You can only withdraw your own bids');
    }

    if (bid.status !== BidStatus.PENDING) {
      throw new BadRequestException('Can only withdraw pending bids');
    }

    return this.prisma.bid.update({
      where: { id: bidId },
      data: { status: BidStatus.WITHDRAWN },
    });
  }

  async accept(bidId: string, userId: string) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
      include: {
        vacancyAd: {
          include: {
            room: { include: { property: true } },
          },
        },
        agent: true,
      },
    });

    if (!bid) {
      throw new NotFoundException('Bid not found');
    }

    await this.verifyAdOwnerAccess(
      bid.vacancyAd.room.property.organizationId,
      bid.vacancyAd.room.propertyId,
      userId,
    );

    if (bid.status !== BidStatus.PENDING) {
      throw new BadRequestException('Can only accept pending bids');
    }

    const accepted = await this.prisma.$transaction(async (tx) => {
      const a = await tx.bid.update({
        where: { id: bidId },
        data: {
          status: BidStatus.ACCEPTED,
          acceptedAt: new Date(),
          acceptedById: userId,
        },
      });

      await tx.bid.updateMany({
        where: {
          vacancyAdId: bid.vacancyAdId,
          id: { not: bidId },
          status: BidStatus.PENDING,
        },
        data: { status: BidStatus.REJECTED },
      });

      await tx.vacancyAd.update({
        where: { id: bid.vacancyAdId },
        data: {
          status: VacancyAdStatus.FILLED,
          winningBidId: bidId,
        },
      });

      await tx.room.update({
        where: { id: bid.vacancyAd.roomId },
        data: { readyToRent: false, advertisedUntil: null },
      });

      return a;
    });

    await this.notificationsService.notifyBidAccepted({
      recipientUserId: bid.agentId,
      roomNumber: bid.vacancyAd.room.roomNumber,
      roomId: bid.vacancyAd.roomId,
      bidId,
      vacancyAdId: bid.vacancyAdId,
    });

    return accepted;
  }

  async reject(bidId: string, userId: string, reason?: string) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
      include: {
        vacancyAd: {
          include: {
            room: { include: { property: true } },
          },
        },
      },
    });

    if (!bid) {
      throw new NotFoundException('Bid not found');
    }

    await this.verifyAdOwnerAccess(
      bid.vacancyAd.room.property.organizationId,
      bid.vacancyAd.room.propertyId,
      userId,
    );

    if (bid.status !== BidStatus.PENDING) {
      throw new BadRequestException('Can only reject pending bids');
    }

    const mergedNotes = reason
      ? [bid.notes, `[Rejection reason]: ${reason}`].filter(Boolean).join('\n')
      : bid.notes;

    const rejected = await this.prisma.bid.update({
      where: { id: bidId },
      data: {
        status: BidStatus.REJECTED,
        notes: mergedNotes ?? undefined,
      },
    });

    await this.notificationsService.notifyBidRejected({
      recipientUserId: bid.agentId,
      roomNumber: bid.vacancyAd.room.roomNumber,
      roomId: bid.vacancyAd.roomId,
      vacancyAdId: bid.vacancyAdId,
      bidId,
    });

    return rejected;
  }

  async findAllForVacancy(
    vacancyAdId: string,
    userId: string,
    query: BidQueryDto,
  ) {
    const vacancyAd = await this.prisma.vacancyAd.findUnique({
      where: { id: vacancyAdId },
      include: { room: { include: { property: true } } },
    });

    if (!vacancyAd) {
      throw new NotFoundException('Vacancy not found');
    }

    await this.verifyAdOwnerAccess(
      vacancyAd.room.property.organizationId,
      vacancyAd.room.propertyId,
      userId,
    );

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.BidWhereInput = { vacancyAdId };
    if (query.status) {
      where.status = query.status;
    }

    const [bids, total] = await Promise.all([
      this.prisma.bid.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          agent: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phone: true,
              avatarUrl: true,
            },
          },
        },
      }),
      this.prisma.bid.count({ where }),
    ]);

    return {
      bids,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  async findMyBids(userId: string, query: BidQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.BidWhereInput = { agentId: userId };
    if (query.status) {
      where.status = query.status;
    }

    const [bids, total] = await Promise.all([
      this.prisma.bid.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          vacancyAd: {
            select: {
              id: true,
              askingRent: true,
              agentCommission: true,
              isCommissionPercentage: true,
              status: true,
              room: {
                select: {
                  id: true,
                  roomNumber: true,
                  bedrooms: true,
                  images: true,
                  property: { select: { name: true, city: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.bid.count({ where }),
    ]);

    return {
      bids,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    };
  }

  async confirmWinner(bidId: string, userId: string, tenantDetails: ConfirmWinnerDto) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
      include: {
        vacancyAd: {
          include: {
            room: { include: { property: true } },
          },
        },
        agent: true,
      },
    });

    if (!bid) {
      throw new NotFoundException('Bid not found');
    }

    await this.verifyAdOwnerAccess(
      bid.vacancyAd.room.property.organizationId,
      bid.vacancyAd.room.propertyId,
      userId,
    );

    if (bid.status !== BidStatus.ACCEPTED) {
      throw new BadRequestException('Bid must be accepted first');
    }

    const room = bid.vacancyAd.room;
    const property = room.property;

    let tenantId = tenantDetails.tenantId;
    let tenantUser = tenantId
      ? await this.prisma.user.findUnique({ where: { id: tenantId } })
      : null;

    if (!tenantId && tenantDetails.tenantEmail) {
      const email = tenantDetails.tenantEmail.toLowerCase();
      tenantUser = await this.prisma.user.findUnique({
        where: { email },
      });

      if (!tenantUser) {
        tenantUser = await this.prisma.user.create({
          data: {
            email,
            fullName: tenantDetails.tenantName,
            phone: tenantDetails.tenantPhone,
            isVerified: false,
          },
        });
      }

      tenantId = tenantUser.id;

      await this.prisma.organizationMember.upsert({
        where: {
          organizationId_userId: {
            organizationId: property.organizationId,
            userId: tenantId,
          },
        },
        update: {},
        create: {
          organizationId: property.organizationId,
          userId: tenantId,
          role: Role.TENANT,
        },
      });
    }

    if (!tenantId || !tenantUser || tenantUser.deletedAt) {
      throw new BadRequestException('Tenant ID or email required');
    }

    const startDate = tenantDetails.startDate
      ? new Date(tenantDetails.startDate)
      : bid.proposedMoveIn;

    const agentLabel =
      bid.agent.fullName?.trim() || bid.agent.email || 'Agent';

    const tenancy = await this.tenanciesService.create(
      {
        roomId: room.id,
        tenantId,
        startDate: startDate.toISOString(),
        endDate: new Date(tenantDetails.endDate).toISOString(),
        monthlyRent: Number(bid.proposedRent),
        deposit: bid.proposedDeposit ? Number(bid.proposedDeposit) : 0,
        totalDue: tenantDetails.totalDue,
        totalPaid: 0,
        notes: `Created from winning bid (${agentLabel}).`,
      },
      userId,
    );

    await this.prisma.room.update({
      where: { id: room.id },
      data: { readyToRent: false, advertisedUntil: null },
    });

    const commission = bid.vacancyAd.isCommissionPercentage
      ? (Number(bid.proposedRent) * Number(bid.vacancyAd.agentCommission)) / 100
      : Number(bid.vacancyAd.agentCommission);

    const commissionNote = `[Commission]: ${commission} (${
      bid.vacancyAd.isCommissionPercentage
        ? `${bid.vacancyAd.agentCommission}%`
        : 'fixed'
    })`;

    await this.prisma.bid.update({
      where: { id: bidId },
      data: {
        notes: [bid.notes, commissionNote].filter(Boolean).join('\n'),
      },
    });

    await this.notificationsService.notifyDealConfirmedForAgent({
      recipientUserId: bid.agentId,
      roomNumber: room.roomNumber,
      roomId: room.id,
      bidId,
      tenancyId: tenancy.id,
      commission,
      vacancyAdId: bid.vacancyAdId,
    });

    return {
      tenancy,
      commission,
      agent: {
        id: bid.agent.id,
        name: bid.agent.fullName,
        email: bid.agent.email,
      },
    };
  }

  async getAgentCommissions(agentId: string) {
    const acceptedBids = await this.prisma.bid.findMany({
      where: {
        agentId,
        status: BidStatus.ACCEPTED,
      },
      include: {
        vacancyAd: {
          include: {
            room: {
              select: {
                roomNumber: true,
                property: { select: { name: true } },
              },
            },
          },
        },
      },
      orderBy: { acceptedAt: 'desc' },
    });

    let totalCommission = 0;
    const deals = acceptedBids.map((b) => {
      const commission = b.vacancyAd.isCommissionPercentage
        ? (Number(b.proposedRent) * Number(b.vacancyAd.agentCommission)) / 100
        : Number(b.vacancyAd.agentCommission);

      totalCommission += commission;

      return {
        bidId: b.id,
        room: b.vacancyAd.room.roomNumber,
        property: b.vacancyAd.room.property.name,
        rent: Number(b.proposedRent),
        commission,
        acceptedAt: b.acceptedAt,
      };
    });

    return {
      deals,
      totalCommission,
      dealCount: deals.length,
    };
  }

  async findOne(bidId: string, userId: string) {
    const bid = await this.prisma.bid.findUnique({
      where: { id: bidId },
      include: {
        agent: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
          },
        },
        vacancyAd: {
          include: {
            room: {
              select: {
                propertyId: true,
                roomNumber: true,
                bedrooms: true,
                property: {
                  select: {
                    name: true,
                    city: true,
                    organizationId: true,
                    id: true,
                  },
                },
              },
            },
          },
        },
        acceptedBy: { select: { fullName: true } },
      },
    });

    if (!bid) {
      throw new NotFoundException('Bid not found');
    }

    if (bid.agentId !== userId) {
      await this.verifyAdOwnerAccess(
        bid.vacancyAd.room.property.organizationId,
        bid.vacancyAd.room.propertyId,
        userId,
      );
    }

    return bid;
  }

  private async verifyAdOwnerAccess(
    organizationId: string,
    propertyId: string,
    userId: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      return;
    }

    const membership = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });

    if (
      !membership ||
      membership.role === Role.TENANT ||
      membership.role === Role.REAL_ESTATE_AGENT
    ) {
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
