import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

const prismaConnectHelp = `
DATABASE UNAVAILABLE — the API cannot start without PostgreSQL.

1. Start Docker Desktop (or ensure the Docker daemon is running).
2. From the repository root (parent of backend/):
   docker compose up -d
3. First time or after pulling schema changes:
   cd backend && npx prisma migrate deploy
4. Start the API again:
   cd backend && npm run start:dev

Default URL is postgresql://…@localhost:5433/tenancy360 (see docker-compose.yml and backend/.env.example).
Database name 'tenancy360' is kept for migration compatibility; the platform is now Kivah.
`.trim();

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    });
  }

  async onModuleInit() {
    try {
      await this.$connect();
    } catch (err: unknown) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : '';
      if (code === 'P1001' || code === 'P1017') {
        this.logger.error(prismaConnectHelp);
      }
      throw err;
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  excludeDeleted<T extends { deletedAt?: Date | null }>(whereClause: T): T & { deletedAt: null } {
    return { ...whereClause, deletedAt: null };
  }
}
