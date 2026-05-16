import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma';

@Injectable()
export class FeatureFlagsService {
  constructor(private prisma: PrismaService) {}

  async list() {
    return this.prisma.featureFlag.findMany({
      orderBy: { key: 'asc' },
      select: {
        id: true,
        key: true,
        enabled: true,
        description: true,
        updatedAt: true,
        updatedById: true,
      },
    });
  }

  async set(key: string, enabled: boolean, updatedById: string) {
    return this.prisma.featureFlag.upsert({
      where: { key },
      create: { key, enabled, updatedById },
      update: { enabled, updatedById },
      select: {
        id: true,
        key: true,
        enabled: true,
        description: true,
        updatedAt: true,
        updatedById: true,
      },
    });
  }

  /** Returns false if the flag row does not exist. */
  async isEnabled(key: string): Promise<boolean> {
    const row = await this.prisma.featureFlag.findUnique({ where: { key } });
    return Boolean(row?.enabled);
  }
}
