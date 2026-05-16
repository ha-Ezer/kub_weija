-- CreateEnum
CREATE TYPE "StaffType" AS ENUM ('MANAGER', 'AGENT');

-- CreateEnum
CREATE TYPE "PropertyCategory" AS ENUM ('APARTMENT', 'HOUSE', 'STUDIO', 'OFFICE', 'SHOP', 'EVENT_CENTER', 'WAREHOUSE', 'HOSTEL', 'LAND', 'SHORT_STAY');

-- CreateEnum
CREATE TYPE "TokenPurchaseStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "ViewingRequestStatus" AS ENUM ('PENDING', 'CONFIRMED', 'DECLINED', 'COMPLETED', 'CANCELLED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'TOKEN_PURCHASE';
ALTER TYPE "AuditAction" ADD VALUE 'CONTACT_UNLOCK';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'CONTACT_UNLOCKED';
ALTER TYPE "NotificationType" ADD VALUE 'VIEWING_REQUEST';
ALTER TYPE "NotificationType" ADD VALUE 'VIEWING_CONFIRMED';
ALTER TYPE "NotificationType" ADD VALUE 'VIEWING_DECLINED';
ALTER TYPE "NotificationType" ADD VALUE 'TOKEN_PURCHASED';

-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'SEEKER';

-- AlterTable
ALTER TABLE "properties" ADD COLUMN     "district" TEXT;

-- AlterTable
ALTER TABLE "property_managers" ADD COLUMN     "staffType" "StaffType" NOT NULL DEFAULT 'MANAGER';

-- AlterTable
ALTER TABLE "rooms" ADD COLUMN     "attributes" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "availableFrom" TIMESTAMP(3),
ADD COLUMN     "category" "PropertyCategory" NOT NULL DEFAULT 'APARTMENT',
ADD COLUMN     "coordinates" JSONB,
ADD COLUMN     "exactAddress" TEXT,
ADD COLUMN     "listedForRent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "listingContactId" TEXT,
ADD COLUMN     "listingExpiresAt" TIMESTAMP(3),
ADD COLUMN     "protectedDescription" TEXT,
ADD COLUMN     "protectedImages" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "publicDescription" TEXT,
ADD COLUMN     "publicImages" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "securityDeposit" DECIMAL(12,2),
ADD COLUMN     "toilets" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "token_packs" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenCount" INTEGER NOT NULL,
    "priceAmount" DECIMAL(12,2) NOT NULL,
    "priceCurrency" "Currency" NOT NULL DEFAULT 'GHS',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "token_packs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "token_purchases" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "packId" TEXT NOT NULL,
    "tokenCount" INTEGER NOT NULL,
    "amountPaid" DECIMAL(12,2) NOT NULL,
    "currency" "Currency" NOT NULL DEFAULT 'GHS',
    "paymentReference" TEXT,
    "paymentProvider" TEXT,
    "status" "TokenPurchaseStatus" NOT NULL DEFAULT 'PENDING',
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "token_purchases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_token_balances" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "balance" INTEGER NOT NULL DEFAULT 0,
    "totalPurchased" INTEGER NOT NULL DEFAULT 0,
    "totalSpent" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_token_balances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contact_unlocks" (
    "id" TEXT NOT NULL,
    "seekerId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "tokensSpent" INTEGER NOT NULL DEFAULT 1,
    "unlockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contact_unlocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "viewing_requests" (
    "id" TEXT NOT NULL,
    "unlockId" TEXT NOT NULL,
    "seekerId" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "contactUserId" TEXT NOT NULL,
    "proposedDate" TIMESTAMP(3) NOT NULL,
    "message" TEXT,
    "status" "ViewingRequestStatus" NOT NULL DEFAULT 'PENDING',
    "responseMessage" TEXT,
    "counterDate" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "viewing_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "token_purchases_userId_idx" ON "token_purchases"("userId");

-- CreateIndex
CREATE INDEX "token_purchases_status_idx" ON "token_purchases"("status");

-- CreateIndex
CREATE UNIQUE INDEX "user_token_balances_userId_key" ON "user_token_balances"("userId");

-- CreateIndex
CREATE INDEX "contact_unlocks_seekerId_idx" ON "contact_unlocks"("seekerId");

-- CreateIndex
CREATE INDEX "contact_unlocks_roomId_idx" ON "contact_unlocks"("roomId");

-- CreateIndex
CREATE INDEX "contact_unlocks_expiresAt_idx" ON "contact_unlocks"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "contact_unlocks_seekerId_roomId_key" ON "contact_unlocks"("seekerId", "roomId");

-- CreateIndex
CREATE INDEX "viewing_requests_seekerId_idx" ON "viewing_requests"("seekerId");

-- CreateIndex
CREATE INDEX "viewing_requests_contactUserId_idx" ON "viewing_requests"("contactUserId");

-- CreateIndex
CREATE INDEX "viewing_requests_roomId_idx" ON "viewing_requests"("roomId");

-- CreateIndex
CREATE INDEX "viewing_requests_status_idx" ON "viewing_requests"("status");

-- CreateIndex
CREATE INDEX "rooms_category_idx" ON "rooms"("category");

-- CreateIndex
CREATE INDEX "rooms_monthlyRent_idx" ON "rooms"("monthlyRent");

-- CreateIndex
CREATE INDEX "rooms_listedForRent_idx" ON "rooms"("listedForRent");

-- AddForeignKey
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_listingContactId_fkey" FOREIGN KEY ("listingContactId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_purchases" ADD CONSTRAINT "token_purchases_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "token_purchases" ADD CONSTRAINT "token_purchases_packId_fkey" FOREIGN KEY ("packId") REFERENCES "token_packs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_token_balances" ADD CONSTRAINT "user_token_balances_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_unlocks" ADD CONSTRAINT "contact_unlocks_seekerId_fkey" FOREIGN KEY ("seekerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contact_unlocks" ADD CONSTRAINT "contact_unlocks_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "viewing_requests" ADD CONSTRAINT "viewing_requests_unlockId_fkey" FOREIGN KEY ("unlockId") REFERENCES "contact_unlocks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "viewing_requests" ADD CONSTRAINT "viewing_requests_seekerId_fkey" FOREIGN KEY ("seekerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "viewing_requests" ADD CONSTRAINT "viewing_requests_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "viewing_requests" ADD CONSTRAINT "viewing_requests_contactUserId_fkey" FOREIGN KEY ("contactUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
