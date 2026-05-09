import { Injectable, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role, BidStatus, Prisma } from '@prisma/client';

type SavedSearch = {
  id: string;
  name: string;
  filters: Record<string, unknown>;
  createdAt: string;
};

type UserPreferences = {
  savedSearches?: SavedSearch[];
};

@Injectable()
export class AgentService {
  constructor(private prisma: PrismaService) {}

  private async verifyAgent(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (user?.isSuperAdmin) {
      return;
    }

    const membership = await this.prisma.organizationMember.findFirst({
      where: { userId, role: Role.REAL_ESTATE_AGENT },
    });

    if (!membership) {
      throw new ForbiddenException('Agent access required');
    }
  }

  private readPreferences(raw: Prisma.JsonValue | null): UserPreferences {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return {};
    }
    return raw as UserPreferences;
  }

  async getDashboard(userId: string) {
    await this.verifyAgent(userId);

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const [
      pendingBids,
      acceptedBidsTotal,
      acceptedBidsThisMonth,
      acceptedBidsLastMonth,
      recentActivity,
    ] = await Promise.all([
      this.prisma.bid.count({
        where: { agentId: userId, status: BidStatus.PENDING },
      }),
      this.prisma.bid.count({
        where: { agentId: userId, status: BidStatus.ACCEPTED },
      }),
      this.prisma.bid.findMany({
        where: {
          agentId: userId,
          status: BidStatus.ACCEPTED,
          acceptedAt: { gte: startOfMonth },
        },
        include: {
          vacancyAd: {
            select: { agentCommission: true, isCommissionPercentage: true },
          },
        },
      }),
      this.prisma.bid.findMany({
        where: {
          agentId: userId,
          status: BidStatus.ACCEPTED,
          acceptedAt: {
            gte: startOfLastMonth,
            lt: startOfMonth,
          },
        },
        include: {
          vacancyAd: {
            select: { agentCommission: true, isCommissionPercentage: true },
          },
        },
      }),
      this.prisma.bid.findMany({
        where: { agentId: userId },
        orderBy: { updatedAt: 'desc' },
        take: 10,
        select: {
          id: true,
          status: true,
          proposedRent: true,
          updatedAt: true,
          vacancyAd: {
            select: {
              room: {
                select: {
                  roomNumber: true,
                  property: { select: { name: true, city: true } },
                },
              },
            },
          },
        },
      }),
    ]);

    const thisMonthCommission = this.calculateCommissions(acceptedBidsThisMonth);
    const lastMonthCommission = this.calculateCommissions(acceptedBidsLastMonth);

    return {
      stats: {
        pendingBids,
        totalDeals: acceptedBidsTotal,
        dealsThisMonth: acceptedBidsThisMonth.length,
        commissionThisMonth: thisMonthCommission,
        commissionLastMonth: lastMonthCommission,
        commissionGrowth:
          lastMonthCommission > 0
            ? Math.round(
                ((thisMonthCommission - lastMonthCommission) /
                  lastMonthCommission) *
                  100,
              )
            : thisMonthCommission > 0
              ? 100
              : 0,
      },
      recentActivity: recentActivity.map((bid) => ({
        id: bid.id,
        status: bid.status,
        rent: Number(bid.proposedRent),
        room: bid.vacancyAd.room.roomNumber,
        property: bid.vacancyAd.room.property.name,
        city: bid.vacancyAd.room.property.city,
        updatedAt: bid.updatedAt,
      })),
    };
  }

  async getBidsGrouped(userId: string) {
    await this.verifyAgent(userId);

    const bids = await this.prisma.bid.findMany({
      where: { agentId: userId },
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
                roomNumber: true,
                bedrooms: true,
                images: true,
                property: { select: { name: true, city: true } },
              },
            },
          },
        },
      },
    });

    const grouped: Record<
      BidStatus,
      Array<(typeof bids)[number] & { potentialCommission: number }>
    > = {
      [BidStatus.PENDING]: [],
      [BidStatus.ACCEPTED]: [],
      [BidStatus.REJECTED]: [],
      [BidStatus.WITHDRAWN]: [],
      [BidStatus.EXPIRED]: [],
    };

    for (const bid of bids) {
      grouped[bid.status].push({
        ...bid,
        potentialCommission: this.calculateSingleCommission(bid),
      });
    }

    return grouped;
  }

  async getCommissionHistory(userId: string, year?: number) {
    await this.verifyAgent(userId);

    const targetYear = year ?? new Date().getFullYear();

    const bids = await this.prisma.bid.findMany({
      where: {
        agentId: userId,
        status: BidStatus.ACCEPTED,
        acceptedAt: {
          gte: new Date(targetYear, 0, 1),
          lt: new Date(targetYear + 1, 0, 1),
        },
      },
      include: {
        vacancyAd: {
          select: {
            agentCommission: true,
            isCommissionPercentage: true,
            room: {
              select: {
                roomNumber: true,
                property: { select: { name: true } },
              },
            },
          },
        },
      },
      orderBy: { acceptedAt: 'asc' },
    });

    const monthlyData: Record<number, { deals: number; commission: number }> =
      {};
    for (let i = 0; i < 12; i++) {
      monthlyData[i] = { deals: 0, commission: 0 };
    }

    for (const bid of bids) {
      if (!bid.acceptedAt) {
        continue;
      }
      const month = bid.acceptedAt.getMonth();
      monthlyData[month].deals++;
      monthlyData[month].commission += this.calculateSingleCommission(bid);
    }

    return {
      year: targetYear,
      monthly: Object.entries(monthlyData).map(([month, data]) => ({
        month: Number(month),
        monthName: new Date(2000, Number(month)).toLocaleString('default', {
          month: 'short',
        }),
        ...data,
      })),
      total: {
        deals: bids.length,
        commission: bids.reduce(
          (sum, bid) => sum + this.calculateSingleCommission(bid),
          0,
        ),
      },
    };
  }

  async getPerformanceMetrics(userId: string) {
    await this.verifyAgent(userId);

    const allBids = await this.prisma.bid.findMany({
      where: { agentId: userId },
      select: {
        status: true,
        proposedRent: true,
        createdAt: true,
        acceptedAt: true,
      },
    });

    const total = allBids.length;
    const accepted = allBids.filter((b) => b.status === BidStatus.ACCEPTED).length;
    const pending = allBids.filter((b) => b.status === BidStatus.PENDING).length;
    const rejected = allBids.filter((b) => b.status === BidStatus.REJECTED).length;

    const acceptedBids = allBids.filter(
      (b) => b.status === BidStatus.ACCEPTED && b.acceptedAt,
    );
    const avgTimeToAcceptance =
      acceptedBids.length > 0
        ? acceptedBids.reduce((sum, bid) => {
            return sum + (bid.acceptedAt!.getTime() - bid.createdAt.getTime());
          }, 0) /
          acceptedBids.length /
          (1000 * 60 * 60 * 24)
        : 0;

    return {
      totalBids: total,
      acceptedBids: accepted,
      pendingBids: pending,
      rejectedBids: rejected,
      successRate: total > 0 ? Math.round((accepted / total) * 100) : 0,
      avgTimeToAcceptanceDays: Math.round(avgTimeToAcceptance * 10) / 10,
      avgBidAmount:
        total > 0
          ? Math.round(
              allBids.reduce((sum, b) => sum + Number(b.proposedRent), 0) /
                total,
            )
          : 0,
    };
  }

  async saveSearch(userId: string, name: string, filters: Record<string, unknown>) {
    await this.verifyAgent(userId);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new ForbiddenException('User not found');
    }

    const prefs = this.readPreferences(user.preferences);
    const savedSearches = [...(prefs.savedSearches ?? [])];
    savedSearches.push({
      id: `search_${Date.now()}`,
      name,
      filters,
      createdAt: new Date().toISOString(),
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        preferences: {
          ...prefs,
          savedSearches,
        } as Prisma.InputJsonValue,
      },
    });

    return { message: 'Search saved' };
  }

  async getSavedSearches(userId: string) {
    await this.verifyAgent(userId);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return [];
    }

    return this.readPreferences(user.preferences).savedSearches ?? [];
  }

  async deleteSavedSearch(userId: string, searchId: string) {
    await this.verifyAgent(userId);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new ForbiddenException('User not found');
    }

    const prefs = this.readPreferences(user.preferences);
    const savedSearches = (prefs.savedSearches ?? []).filter(
      (s) => s.id !== searchId,
    );

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        preferences: {
          ...prefs,
          savedSearches,
        } as Prisma.InputJsonValue,
      },
    });

    return { message: 'Search deleted' };
  }

  private calculateCommissions(
    bids: Array<{
      proposedRent: Prisma.Decimal;
      vacancyAd: {
        agentCommission: Prisma.Decimal;
        isCommissionPercentage: boolean;
      };
    }>,
  ): number {
    return bids.reduce((sum, bid) => sum + this.calculateSingleCommission(bid), 0);
  }

  private calculateSingleCommission(bid: {
    proposedRent: Prisma.Decimal;
    vacancyAd: {
      agentCommission: Prisma.Decimal;
      isCommissionPercentage: boolean;
    };
  }): number {
    if (bid.vacancyAd?.isCommissionPercentage) {
      return (
        (Number(bid.proposedRent) * Number(bid.vacancyAd.agentCommission)) / 100
      );
    }
    return Number(bid.vacancyAd?.agentCommission ?? 0);
  }
}
