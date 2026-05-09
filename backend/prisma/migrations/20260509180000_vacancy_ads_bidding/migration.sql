-- Reset bidding / vacancy tables (greenfield-friendly; old shape incompatible with app WUs)
DROP TABLE IF EXISTS "vacancy_ads" CASCADE;
DROP TABLE IF EXISTS "bids" CASCADE;
DROP TYPE IF EXISTS "BidStatus";

CREATE TYPE "BidStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'EXPIRED');

CREATE TYPE "VacancyAdStatus" AS ENUM ('ACTIVE', 'PAUSED', 'FILLED', 'EXPIRED');

-- Extend notifications (append-only enum values)
ALTER TYPE "NotificationType" ADD VALUE 'BID_SUBMITTED';
ALTER TYPE "NotificationType" ADD VALUE 'BID_REJECTED';

CREATE TABLE "vacancy_ads" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "askingRent" DECIMAL(12,2) NOT NULL,
    "agentCommission" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "isCommissionPercentage" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "requirements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "advertisedUntil" TIMESTAMP(3),
    "allowBidding" BOOLEAN NOT NULL DEFAULT true,
    "status" "VacancyAdStatus" NOT NULL DEFAULT 'ACTIVE',
    "winningBidId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vacancy_ads_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "vacancy_ads_roomId_key" ON "vacancy_ads"("roomId");
CREATE UNIQUE INDEX "vacancy_ads_winningBidId_key" ON "vacancy_ads"("winningBidId");

CREATE TABLE "bids" (
    "id" TEXT NOT NULL,
    "vacancyAdId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "proposedRent" DECIMAL(12,2) NOT NULL,
    "proposedMoveIn" TIMESTAMP(3) NOT NULL,
    "proposedDeposit" DECIMAL(12,2),
    "proposedLeaseTerm" INTEGER,
    "tenantDescription" TEXT,
    "notes" TEXT,
    "status" "BidStatus" NOT NULL DEFAULT 'PENDING',
    "acceptedAt" TIMESTAMP(3),
    "acceptedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bids_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "bids_vacancyAdId_idx" ON "bids"("vacancyAdId");
CREATE INDEX "bids_agentId_idx" ON "bids"("agentId");
CREATE INDEX "bids_status_idx" ON "bids"("status");

ALTER TABLE "vacancy_ads" ADD CONSTRAINT "vacancy_ads_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "vacancy_ads" ADD CONSTRAINT "vacancy_ads_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "bids" ADD CONSTRAINT "bids_vacancyAdId_fkey" FOREIGN KEY ("vacancyAdId") REFERENCES "vacancy_ads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "bids" ADD CONSTRAINT "bids_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "bids" ADD CONSTRAINT "bids_acceptedById_fkey" FOREIGN KEY ("acceptedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "vacancy_ads" ADD CONSTRAINT "vacancy_ads_winningBidId_fkey" FOREIGN KEY ("winningBidId") REFERENCES "bids"("id") ON DELETE SET NULL ON UPDATE CASCADE;
