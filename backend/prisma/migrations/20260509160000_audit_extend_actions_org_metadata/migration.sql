-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'LOGIN';
ALTER TYPE "AuditAction" ADD VALUE 'LOGOUT';
ALTER TYPE "AuditAction" ADD VALUE 'FAILED_LOGIN';
ALTER TYPE "AuditAction" ADD VALUE 'PASSWORD_CHANGE';
ALTER TYPE "AuditAction" ADD VALUE 'INVITE';
ALTER TYPE "AuditAction" ADD VALUE 'ACCEPT_INVITE';
ALTER TYPE "AuditAction" ADD VALUE 'PAYMENT';
ALTER TYPE "AuditAction" ADD VALUE 'STATUS_CHANGE';

-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN "organizationId" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "metadata" JSONB;

CREATE INDEX "audit_logs_organizationId_idx" ON "audit_logs"("organizationId");
