import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma';
import { JobsService } from '../jobs/jobs.service';
import { QUEUE_NAMES } from '../jobs/jobs.constants';

@Injectable()
export class PlatformHealthService {
  constructor(
    private prisma: PrismaService,
    private jobsService: JobsService,
  ) {}

  async snapshot() {
    let database: 'ok' | 'error' = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'error';
    }

    const queues: Record<string, 'ok' | 'error'> = {};
    for (const name of Object.values(QUEUE_NAMES)) {
      try {
        await this.jobsService.getQueueStats(name);
        queues[name] = 'ok';
      } catch {
        queues[name] = 'error';
      }
    }

    return {
      database,
      redisQueues: queues,
      uptimeSeconds: Math.floor(process.uptime()),
      nodeEnv: process.env.NODE_ENV ?? 'development',
      timeUtc: new Date().toISOString(),
    };
  }
}
