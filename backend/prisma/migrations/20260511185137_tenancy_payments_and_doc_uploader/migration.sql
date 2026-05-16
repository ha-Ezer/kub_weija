-- AlterTable
ALTER TABLE "bids" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "tenancy_documents" ADD COLUMN     "uploadedByUserId" TEXT;

-- AlterTable
ALTER TABLE "vacancy_ads" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- CreateTable
CREATE TABLE "tenancy_payments" (
    "id" TEXT NOT NULL,
    "tenancyId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reference" TEXT,
    "notes" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedById" TEXT,

    CONSTRAINT "tenancy_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tenancy_payments_tenancyId_idx" ON "tenancy_payments"("tenancyId");

-- CreateIndex
CREATE INDEX "tenancy_payments_recordedAt_idx" ON "tenancy_payments"("recordedAt");

-- CreateIndex
CREATE INDEX "tenancy_documents_tenancyId_idx" ON "tenancy_documents"("tenancyId");

-- CreateIndex
CREATE INDEX "vacancy_ads_status_idx" ON "vacancy_ads"("status");

-- AddForeignKey
ALTER TABLE "tenancy_documents" ADD CONSTRAINT "tenancy_documents_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenancy_payments" ADD CONSTRAINT "tenancy_payments_tenancyId_fkey" FOREIGN KEY ("tenancyId") REFERENCES "tenancies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenancy_payments" ADD CONSTRAINT "tenancy_payments_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
