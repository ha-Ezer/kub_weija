# WU-022: Agent Dashboard API

## Objective
Create dedicated API endpoints for real estate agents to manage their bidding activity and track commissions.

## Prerequisites
- WU-021 completed (Public vacancy API)

## Context
Agents need their own dashboard with:
- Active bids
- Won bids / Deals
- Commission tracking
- Saved searches
- Performance metrics

---

## Step-by-Step Instructions

### Step 1: Create agent module

```bash
cd /Users/pilgrim_13_1/Documents/ywbb/Mobile/kub_weija/backend
mkdir -p src/agent/dto
```

### Step 2: Create agent service

Create file: `backend/src/agent/agent.service.ts`

```typescript
import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma';
import { Role } from '@prisma/client';

@Injectable()
export class AgentService {
  constructor(private prisma: PrismaService) {}

  /**
   * Verify user is an agent
   */
  private async verifyAgent(userId: string) {
    const membership = await this.prisma.organizationMember.findFirst({
      where: { userId, role: Role.REAL_ESTATE_AGENT },
    });

    if (!membership) {
      throw new ForbiddenException('Agent access required');
    }

    return membership;
  }

  /**
   * Get agent dashboard overview
   */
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
      // Pending bids count
      this.prisma.bid.count({
        where: { agentId: userId, status: 'PENDING' },
      }),

      // Total accepted bids
      this.prisma.bid.count({
        where: { agentId: userId, status: 'ACCEPTED' },
      }),

      // Accepted bids this month
      this.prisma.bid.findMany({
        where: {
          agentId: userId,
          status: 'ACCEPTED',
          acceptedAt: { gte: startOfMonth },
        },
        include: {
          vacancyAd: { select: { agentCommission: true, isCommissionPercentage: true } },
        },
      }),

      // Accepted bids last month
      this.prisma.bid.findMany({
        where: {
          agentId: userId,
          status: 'ACCEPTED',
          acceptedAt: {
            gte: startOfLastMonth,
            lt: startOfMonth,
          },
        },
        include: {
          vacancyAd: { select: { agentCommission: true, isCommissionPercentage: true } },
        },
      }),

      // Recent activity (last 10 bid updates)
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

    // Calculate commissions
    const thisMonthCommission = this.calculateCommissions(acceptedBidsThisMonth);
    const lastMonthCommission = this.calculateCommissions(acceptedBidsLastMonth);

    return {
      stats: {
        pendingBids,
        totalDeals: acceptedBidsTotal,
        dealsThisMonth: acceptedBidsThisMonth.length,
        commissionThisMonth: thisMonthCommission,
        commissionLastMonth: lastMonthCommission,
        commissionGrowth: lastMonthCommission > 0
          ? Math.round(((thisMonthCommission - lastMonthCommission) / lastMonthCommission) * 100)
          : 100,
      },
      recentActivity: recentActivity.map((bid) => ({
        id: bid.id,
        status: bid.status,
        rent: bid.proposedRent,
        room: bid.vacancyAd.room.roomNumber,
        property: bid.vacancyAd.room.property.name,
        city: bid.vacancyAd.room.property.city,
        updatedAt: bid.updatedAt,
      })),
    };
  }

  /**
   * Get agent's bids grouped by status
   */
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

    // Group by status
    const grouped = {
      PENDING: [] as any[],
      ACCEPTED: [] as any[],
      REJECTED: [] as any[],
      WITHDRAWN: [] as any[],
      EXPIRED: [] as any[],
    };

    for (const bid of bids) {
      const enriched = {
        ...bid,
        potentialCommission: this.calculateSingleCommission(bid),
      };
      grouped[bid.status as keyof typeof grouped].push(enriched);
    }

    return grouped;
  }

  /**
   * Get commission history
   */
  async getCommissionHistory(userId: string, year?: number) {
    await this.verifyAgent(userId);

    const targetYear = year || new Date().getFullYear();

    const bids = await this.prisma.bid.findMany({
      where: {
        agentId: userId,
        status: 'ACCEPTED',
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

    // Group by month
    const monthlyData: Record<number, { deals: number; commission: number }> = {};

    for (let i = 0; i < 12; i++) {
      monthlyData[i] = { deals: 0, commission: 0 };
    }

    for (const bid of bids) {
      const month = bid.acceptedAt!.getMonth();
      monthlyData[month].deals++;
      monthlyData[month].commission += this.calculateSingleCommission(bid);
    }

    return {
      year: targetYear,
      monthly: Object.entries(monthlyData).map(([month, data]) => ({
        month: Number(month),
        monthName: new Date(2000, Number(month)).toLocaleString('default', { month: 'short' }),
        ...data,
      })),
      total: {
        deals: bids.length,
        commission: bids.reduce((sum, bid) => sum + this.calculateSingleCommission(bid), 0),
      },
    };
  }

  /**
   * Get performance metrics
   */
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
    const accepted = allBids.filter((b) => b.status === 'ACCEPTED').length;
    const pending = allBids.filter((b) => b.status === 'PENDING').length;
    const rejected = allBids.filter((b) => b.status === 'REJECTED').length;

    // Calculate average time to acceptance
    const acceptedBids = allBids.filter((b) => b.status === 'ACCEPTED' && b.acceptedAt);
    const avgTimeToAcceptance = acceptedBids.length > 0
      ? acceptedBids.reduce((sum, bid) => {
          return sum + (bid.acceptedAt!.getTime() - bid.createdAt.getTime());
        }, 0) / acceptedBids.length / (1000 * 60 * 60 * 24) // Convert to days
      : 0;

    return {
      totalBids: total,
      acceptedBids: accepted,
      pendingBids: pending,
      rejectedBids: rejected,
      successRate: total > 0 ? Math.round((accepted / total) * 100) : 0,
      avgTimeToAcceptanceDays: Math.round(avgTimeToAcceptance * 10) / 10,
      avgBidAmount: total > 0
        ? Math.round(allBids.reduce((sum, b) => sum + Number(b.proposedRent), 0) / total)
        : 0,
    };
  }

  /**
   * Save a search for later
   */
  async saveSearch(userId: string, name: string, filters: any) {
    await this.verifyAgent(userId);

    // Store in user's saved searches (could be a separate table)
    // For now, we'll use a simple JSON field approach
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    const savedSearches = (user?.metadata as any)?.savedSearches || [];
    savedSearches.push({
      id: `search_${Date.now()}`,
      name,
      filters,
      createdAt: new Date().toISOString(),
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        metadata: {
          ...(user?.metadata as object || {}),
          savedSearches,
        },
      },
    });

    return { message: 'Search saved' };
  }

  /**
   * Get saved searches
   */
  async getSavedSearches(userId: string) {
    await this.verifyAgent(userId);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    return (user?.metadata as any)?.savedSearches || [];
  }

  /**
   * Delete saved search
   */
  async deleteSavedSearch(userId: string, searchId: string) {
    await this.verifyAgent(userId);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    const savedSearches = ((user?.metadata as any)?.savedSearches || [])
      .filter((s: any) => s.id !== searchId);

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        metadata: {
          ...(user?.metadata as object || {}),
          savedSearches,
        },
      },
    });

    return { message: 'Search deleted' };
  }

  /**
   * Calculate commissions for multiple bids
   */
  private calculateCommissions(bids: any[]): number {
    return bids.reduce((sum, bid) => sum + this.calculateSingleCommission(bid), 0);
  }

  /**
   * Calculate single bid commission
   */
  private calculateSingleCommission(bid: any): number {
    if (bid.vacancyAd?.isCommissionPercentage) {
      return (Number(bid.proposedRent) * bid.vacancyAd.agentCommission) / 100;
    }
    return bid.vacancyAd?.agentCommission || 0;
  }
}
```

### Step 3: Create agent controller

Create file: `backend/src/agent/agent.controller.ts`

```typescript
import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
} from '@nestjs/common';
import { AgentService } from './agent.service';
import { CurrentUser } from '../common/decorators';

@Controller('agent')
export class AgentController {
  constructor(private agentService: AgentService) {}

  @Get('dashboard')
  async getDashboard(@CurrentUser('id') userId: string) {
    return this.agentService.getDashboard(userId);
  }

  @Get('bids/grouped')
  async getBidsGrouped(@CurrentUser('id') userId: string) {
    return this.agentService.getBidsGrouped(userId);
  }

  @Get('commissions')
  async getCommissionHistory(
    @CurrentUser('id') userId: string,
    @Query('year') year?: string,
  ) {
    return this.agentService.getCommissionHistory(
      userId,
      year ? Number(year) : undefined,
    );
  }

  @Get('performance')
  async getPerformanceMetrics(@CurrentUser('id') userId: string) {
    return this.agentService.getPerformanceMetrics(userId);
  }

  @Get('searches')
  async getSavedSearches(@CurrentUser('id') userId: string) {
    return this.agentService.getSavedSearches(userId);
  }

  @Post('searches')
  async saveSearch(
    @CurrentUser('id') userId: string,
    @Body() body: { name: string; filters: any },
  ) {
    return this.agentService.saveSearch(userId, body.name, body.filters);
  }

  @Delete('searches/:id')
  async deleteSavedSearch(
    @CurrentUser('id') userId: string,
    @Param('id') searchId: string,
  ) {
    return this.agentService.deleteSavedSearch(userId, searchId);
  }
}
```

### Step 4: Create agent module

Create file: `backend/src/agent/agent.module.ts`

```typescript
import { Module } from '@nestjs/common';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';

@Module({
  controllers: [AgentController],
  providers: [AgentService],
  exports: [AgentService],
})
export class AgentModule {}
```

Create file: `backend/src/agent/index.ts`

```typescript
export * from './agent.module';
export * from './agent.service';
```

### Step 5: Update app.module.ts

Add AgentModule to imports.

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/agent/dashboard` | Agent | Dashboard overview |
| GET | `/api/agent/bids/grouped` | Agent | Bids by status |
| GET | `/api/agent/commissions` | Agent | Commission history |
| GET | `/api/agent/performance` | Agent | Performance metrics |
| GET | `/api/agent/searches` | Agent | Saved searches |
| POST | `/api/agent/searches` | Agent | Save search |
| DELETE | `/api/agent/searches/:id` | Agent | Delete search |

---

## Dashboard Response Example

```json
{
  "stats": {
    "pendingBids": 5,
    "totalDeals": 23,
    "dealsThisMonth": 3,
    "commissionThisMonth": 4500,
    "commissionLastMonth": 3000,
    "commissionGrowth": 50
  },
  "recentActivity": [
    {
      "id": "uuid",
      "status": "ACCEPTED",
      "rent": 1500,
      "room": "A101",
      "property": "Sunset Apartments",
      "city": "Accra",
      "updatedAt": "2024-01-15T10:30:00Z"
    }
  ]
}
```

---

## Acceptance Criteria

- [ ] Dashboard shows accurate stats
- [ ] Commission calculations correct
- [ ] Performance metrics accurate
- [ ] Saved searches persist
- [ ] Only agents can access

---

## Next Work Unit

Proceed to **WU-023: Background Jobs (BullMQ)**
