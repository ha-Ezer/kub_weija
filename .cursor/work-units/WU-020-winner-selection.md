# WU-020: Vacancy Ads & Winner Selection

## Objective
Complete the vacancy/bidding lifecycle with winner selection and tenancy creation from accepted bids.

## Prerequisites
- WU-019 completed (Bidding system)

## Context
After a bid is accepted, the workflow continues:
1. Winner confirmed
2. Contact details exchanged
3. Tenancy created from bid details
4. Commission tracked (if any)

---

## Step-by-Step Instructions

### Step 1: Add winner confirmation flow

Add to `backend/src/bids/bids.service.ts`:

```typescript
/**
 * Confirm winner and create tenancy
 */
async confirmWinner(bidId: string, userId: string, tenantDetails: {
  tenantId?: string; // Existing user
  tenantEmail?: string; // For invitation
  tenantName?: string;
  tenantPhone?: string;
  startDate?: string; // Override bid's proposed date
  endDate: string;
  totalDue: number;
}) {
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

  await this.verifyAdOwner(bid.vacancyAd.room.property.organizationId, userId);

  if (bid.status !== 'ACCEPTED') {
    throw new BadRequestException('Bid must be accepted first');
  }

  const room = bid.vacancyAd.room;
  const property = room.property;

  // Create or get tenant
  let tenantId = tenantDetails.tenantId;
  let tenantUser: any;

  if (!tenantId && tenantDetails.tenantEmail) {
    // Check if user exists
    tenantUser = await this.prisma.user.findUnique({
      where: { email: tenantDetails.tenantEmail.toLowerCase() },
    });

    if (!tenantUser) {
      // Create placeholder user
      tenantUser = await this.prisma.user.create({
        data: {
          email: tenantDetails.tenantEmail.toLowerCase(),
          fullName: tenantDetails.tenantName,
          phone: tenantDetails.tenantPhone,
          isVerified: false,
        },
      });
    }

    tenantId = tenantUser.id;

    // Add to organization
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

  if (!tenantId) {
    throw new BadRequestException('Tenant ID or email required');
  }

  // Create tenancy
  const startDate = tenantDetails.startDate
    ? new Date(tenantDetails.startDate)
    : bid.proposedMoveIn;

  const tenancy = await this.prisma.tenancy.create({
    data: {
      roomId: room.id,
      tenantId,
      startDate,
      endDate: new Date(tenantDetails.endDate),
      monthlyRent: bid.proposedRent,
      deposit: bid.proposedDeposit || 0,
      totalDue: tenantDetails.totalDue,
      totalPaid: 0,
      status: 'ACTIVE',
      notes: `Created from bid by agent ${bid.agent.fullName}`,
    },
    include: {
      room: { select: { roomNumber: true } },
      tenant: { select: { fullName: true, email: true } },
    },
  });

  // Update room
  await this.prisma.room.update({
    where: { id: room.id },
    data: { readyToRent: false, advertisedUntil: null },
  });

  // Track commission (create record for reference)
  const commission = bid.vacancyAd.isCommissionPercentage
    ? (bid.proposedRent * bid.vacancyAd.agentCommission) / 100
    : bid.vacancyAd.agentCommission;

  // Store commission info in bid metadata
  await this.prisma.bid.update({
    where: { id: bidId },
    data: {
      notes: `${bid.notes || ''}\n[Commission]: ${commission} (${bid.vacancyAd.isCommissionPercentage ? `${bid.vacancyAd.agentCommission}%` : 'fixed'})`,
    },
  });

  // Notify agent
  await this.notificationsService.create({
    userId: bid.agentId,
    type: NotificationType.BID_ACCEPTED,
    title: 'Deal Confirmed!',
    message: `Tenancy created for ${room.roomNumber}. Commission: ${commission}`,
    linkUrl: `/agent/bids/${bidId}`,
    channel: NotificationChannel.BOTH,
    metadata: {
      bidId,
      tenancyId: tenancy.id,
      commission,
    },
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

/**
 * Get commission summary for agent
 */
async getAgentCommissions(agentId: string) {
  const acceptedBids = await this.prisma.bid.findMany({
    where: {
      agentId,
      status: 'ACCEPTED',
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
  const deals = acceptedBids.map((bid) => {
    const commission = bid.vacancyAd.isCommissionPercentage
      ? (bid.proposedRent * bid.vacancyAd.agentCommission) / 100
      : bid.vacancyAd.agentCommission;

    totalCommission += commission;

    return {
      bidId: bid.id,
      room: bid.vacancyAd.room.roomNumber,
      property: bid.vacancyAd.room.property.name,
      rent: bid.proposedRent,
      commission,
      acceptedAt: bid.acceptedAt,
    };
  });

  return {
    deals,
    totalCommission,
    dealCount: deals.length,
  };
}
```

### Step 2: Add confirm winner endpoint

Add to `backend/src/bids/bids.controller.ts`:

```typescript
@Post(':id/confirm-winner')
async confirmWinner(
  @Param('id', ParseUUIDPipe) id: string,
  @CurrentUser('id') userId: string,
  @Body() tenantDetails: {
    tenantId?: string;
    tenantEmail?: string;
    tenantName?: string;
    tenantPhone?: string;
    startDate?: string;
    endDate: string;
    totalDue: number;
  },
) {
  return this.bidsService.confirmWinner(id, userId, tenantDetails);
}

@Get('agent/commissions')
async getAgentCommissions(@CurrentUser('id') userId: string) {
  return this.bidsService.getAgentCommissions(userId);
}
```

### Step 3: Create vacancy lifecycle summary

Add to `backend/src/vacancies/vacancies.service.ts`:

```typescript
/**
 * Get vacancy statistics
 */
async getVacancyStats(organizationId: string, userId: string) {
  await this.verifyPropertyAccess(organizationId, userId);

  const [
    totalVacantRooms,
    activeAds,
    totalBids,
    acceptedBids,
    filledThisMonth,
  ] = await Promise.all([
    // Rooms marked ready to rent
    this.prisma.room.count({
      where: {
        readyToRent: true,
        deletedAt: null,
        property: { organizationId },
      },
    }),

    // Active advertisements
    this.prisma.vacancyAd.count({
      where: {
        status: 'ACTIVE',
        room: { property: { organizationId } },
      },
    }),

    // Total pending bids
    this.prisma.bid.count({
      where: {
        status: 'PENDING',
        vacancyAd: { room: { property: { organizationId } } },
      },
    }),

    // Accepted bids this month
    this.prisma.bid.count({
      where: {
        status: 'ACCEPTED',
        acceptedAt: { gte: new Date(new Date().setDate(1)) },
        vacancyAd: { room: { property: { organizationId } } },
      },
    }),

    // Vacancies filled this month
    this.prisma.vacancyAd.count({
      where: {
        status: 'FILLED',
        updatedAt: { gte: new Date(new Date().setDate(1)) },
        room: { property: { organizationId } },
      },
    }),
  ]);

  return {
    totalVacantRooms,
    activeAds,
    totalBids,
    acceptedBids,
    filledThisMonth,
    adsWithoutBids: activeAds - (await this.prisma.vacancyAd.count({
      where: {
        status: 'ACTIVE',
        room: { property: { organizationId } },
        bids: { some: { status: 'PENDING' } },
      },
    })),
  };
}
```

Add endpoint:

```typescript
@Get('stats')
async getVacancyStats(
  @Query('organizationId', ParseUUIDPipe) organizationId: string,
  @CurrentUser('id') userId: string,
) {
  return this.vacanciesService.getVacancyStats(organizationId, userId);
}
```

---

## Vacancy Lifecycle Flow

```
1. Room Vacant (tenancy expired/terminated)
       ↓
2. Owner marks "Ready to Rent"
       ↓
3. Owner creates Vacancy Ad (optional)
       ↓
4. Agents view public listings
       ↓
5. Agent submits Bid
       ↓
6. Owner reviews Bids
       ↓
7. Owner Accepts best Bid
   (other bids auto-rejected)
       ↓
8. Owner confirms Winner
   (enters tenant details)
       ↓
9. Tenancy created
   Commission tracked
       ↓
10. Vacancy Ad marked FILLED
    Room marked not-ready-to-rent
```

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/bids/:id/confirm-winner` | Owner | Confirm & create tenancy |
| GET | `/api/bids/agent/commissions` | Agent | Agent commission summary |
| GET | `/api/vacancies/stats` | Owner | Vacancy statistics |

---

## Acceptance Criteria

- [ ] Winner confirmation creates tenancy
- [ ] Room automatically marked not-ready
- [ ] Commission calculated and tracked
- [ ] Agent notified with commission details
- [ ] Statistics accurate for dashboard

---

## Next Work Unit

Proceed to **WU-021: Public Vacancy API**
