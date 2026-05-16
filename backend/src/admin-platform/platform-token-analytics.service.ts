import { Injectable } from '@nestjs/common';
import { Prisma, TokenPurchaseStatus } from '@prisma/client';
import { PrismaService } from '../prisma';

function isoDayUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function lastNDaysUtcKeys(n: number): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - i));
    keys.push(isoDayUtc(d));
  }
  return keys;
}

@Injectable()
export class PlatformTokenAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary() {
    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 30);
    const fourteenDaysAgo = new Date(now);
    fourteenDaysAgo.setUTCDate(fourteenDaysAgo.getUTCDate() - 14);

    const statusGroups = await this.prisma.tokenPurchase.groupBy({
      by: ['status'],
      _count: { _all: true },
    });

    const statusCounts: Record<string, number> = {};
    for (const g of statusGroups) {
      statusCounts[g.status] = g._count._all;
    }

    const totalPurchases = Object.values(statusCounts).reduce((a, b) => a + b, 0);
    const completedPurchases = statusCounts[TokenPurchaseStatus.COMPLETED] ?? 0;

    const [revenueByCurrency, revenue30ByCurrency, tokensAgg, tokens30Agg, unlockAgg, unlock30Count, unlock30Tokens] =
      await Promise.all([
        this.prisma.tokenPurchase.groupBy({
          by: ['currency'],
          where: { status: TokenPurchaseStatus.COMPLETED },
          _sum: { amountPaid: true },
          _count: { _all: true },
        }),
        this.prisma.tokenPurchase.groupBy({
          by: ['currency'],
          where: {
            status: TokenPurchaseStatus.COMPLETED,
            OR: [{ completedAt: { gte: thirtyDaysAgo } }, { completedAt: null, createdAt: { gte: thirtyDaysAgo } }],
          },
          _sum: { amountPaid: true },
          _count: { _all: true },
        }),
        this.prisma.tokenPurchase.aggregate({
          where: { status: TokenPurchaseStatus.COMPLETED },
          _sum: { tokenCount: true },
        }),
        this.prisma.tokenPurchase.aggregate({
          where: {
            status: TokenPurchaseStatus.COMPLETED,
            OR: [{ completedAt: { gte: thirtyDaysAgo } }, { completedAt: null, createdAt: { gte: thirtyDaysAgo } }],
          },
          _sum: { tokenCount: true },
        }),
        this.prisma.contactUnlock.aggregate({
          _count: { _all: true },
          _sum: { tokensSpent: true },
        }),
        this.prisma.contactUnlock.count({
          where: { unlockedAt: { gte: thirtyDaysAgo } },
        }),
        this.prisma.contactUnlock.aggregate({
          where: { unlockedAt: { gte: thirtyDaysAgo } },
          _sum: { tokensSpent: true },
        }),
      ]);

    const packGroups = await this.prisma.tokenPurchase.groupBy({
      by: ['packId'],
      where: { status: TokenPurchaseStatus.COMPLETED },
      _sum: { amountPaid: true },
      _count: { _all: true },
    });
    const packIds = packGroups.map((g) => g.packId);
    const packs = await this.prisma.tokenPack.findMany({
      where: { id: { in: packIds } },
      select: { id: true, name: true, priceCurrency: true },
    });
    const packMeta = new Map(packs.map((p) => [p.id, p]));
    const topPacks = [...packGroups]
      .map((g) => {
        const meta = packMeta.get(g.packId);
        return {
          packId: g.packId,
          packName: meta?.name ?? 'Unknown pack',
          currency: meta?.priceCurrency ?? 'GHS',
          purchaseCount: g._count._all,
          revenueTotal: g._sum.amountPaid?.toString() ?? '0',
        };
      })
      .sort((a, b) => b.purchaseCount - a.purchaseCount)
      .slice(0, 12);

    const mergeCurrency = (
      rows: Array<{ currency: string; _sum: { amountPaid: Prisma.Decimal | null }; _count: { _all: number } }>,
    ) => {
      const map = new Map<
        string,
        { currency: string; completedTotal: string; purchaseCount: number }
      >();
      for (const r of rows) {
        const cur = r.currency;
        const prev = map.get(cur) ?? { currency: cur, completedTotal: '0', purchaseCount: 0 };
        const sum = new Prisma.Decimal(prev.completedTotal).add(r._sum.amountPaid ?? 0);
        map.set(cur, {
          currency: cur,
          completedTotal: sum.toString(),
          purchaseCount: prev.purchaseCount + r._count._all,
        });
      }
      return [...map.values()].sort((a, b) => a.currency.localeCompare(b.currency));
    };

    const revenueAll = mergeCurrency(revenueByCurrency);
    const revenue30 = mergeCurrency(revenue30ByCurrency);

    const revenue30Map = new Map(revenue30.map((r) => [r.currency, r]));

    const currencyKeys = new Set<string>();
    for (const r of revenueAll) currencyKeys.add(r.currency);
    for (const r of revenue30) currencyKeys.add(r.currency);
    const revenueRows = [...currencyKeys].sort().map((currency) => {
      const all = revenueAll.find((r) => r.currency === currency);
      return {
        currency,
        completedTotal: all?.completedTotal ?? '0',
        purchaseCount: all?.purchaseCount ?? 0,
        last30Days: revenue30Map.get(currency) ?? {
          currency,
          completedTotal: '0',
          purchaseCount: 0,
        },
      };
    });

    const purchases14d = await this.prisma.tokenPurchase.findMany({
      where: {
        status: TokenPurchaseStatus.COMPLETED,
        OR: [{ completedAt: { gte: fourteenDaysAgo } }, { completedAt: null, createdAt: { gte: fourteenDaysAgo } }],
      },
      select: { completedAt: true, createdAt: true, amountPaid: true, currency: true },
    });

    const unlocks14d = await this.prisma.contactUnlock.findMany({
      where: { unlockedAt: { gte: fourteenDaysAgo } },
      select: { unlockedAt: true },
    });

    const dayBuckets = new Map<string, { purchases: number; revenueGhs: number; unlocks: number }>();
    for (const p of purchases14d) {
      const t = p.completedAt ?? p.createdAt;
      const key = isoDayUtc(t);
      const row = dayBuckets.get(key) ?? { purchases: 0, revenueGhs: 0, unlocks: 0 };
      row.purchases += 1;
      if (p.currency === 'GHS') {
        row.revenueGhs += Number(p.amountPaid);
      }
      dayBuckets.set(key, row);
    }
    for (const u of unlocks14d) {
      const key = isoDayUtc(u.unlockedAt);
      const row = dayBuckets.get(key) ?? { purchases: 0, revenueGhs: 0, unlocks: 0 };
      row.unlocks += 1;
      dayBuckets.set(key, row);
    }

    const dayKeys = lastNDaysUtcKeys(14);
    const dailySeries = dayKeys.map((date) => {
      const b = dayBuckets.get(date);
      return {
        date,
        purchases: b?.purchases ?? 0,
        revenueGhs: Math.round((b?.revenueGhs ?? 0) * 100) / 100,
        unlocks: b?.unlocks ?? 0,
      };
    });

    const completedLast30 = await this.prisma.tokenPurchase.count({
      where: {
        status: TokenPurchaseStatus.COMPLETED,
        OR: [{ completedAt: { gte: thirtyDaysAgo } }, { completedAt: null, createdAt: { gte: thirtyDaysAgo } }],
      },
    });

    return {
      generatedAt: now.toISOString(),
      purchases: {
        totalRows: totalPurchases,
        completed: completedPurchases,
        pending: statusCounts[TokenPurchaseStatus.PENDING] ?? 0,
        failed: statusCounts[TokenPurchaseStatus.FAILED] ?? 0,
        refunded: statusCounts[TokenPurchaseStatus.REFUNDED] ?? 0,
        completedLast30Days: completedLast30,
      },
      revenueByCurrency: revenueRows,
      tokensDelivered: {
        allTime: tokensAgg._sum.tokenCount ?? 0,
        last30Days: tokens30Agg._sum.tokenCount ?? 0,
      },
      unlocks: {
        allTime: unlockAgg._count._all,
        last30Days: unlock30Count,
        tokensSpentAllTime: unlockAgg._sum.tokensSpent ?? 0,
        tokensSpentLast30Days: unlock30Tokens._sum.tokensSpent ?? 0,
      },
      topPacks,
      dailySeriesLast14Days: dailySeries,
    };
  }
}
