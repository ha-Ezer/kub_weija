import { IoAdapter } from '@nestjs/platform-socket.io';
import { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ServerOptions } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { createClient } from 'redis';

/**
 * Socket.IO with optional Redis adapter for horizontal scaling.
 * If Redis is unreachable, falls back to in-memory (single instance only).
 */
export class RedisIoAdapter extends IoAdapter {
  private adapterConstructor: ReturnType<typeof createAdapter> | null = null;

  constructor(
    app: INestApplicationContext,
    private readonly config: ConfigService,
  ) {
    super(app);
  }

  async connectToRedis(): Promise<void> {
    const url =
      this.config.get<string>('REDIS_URL')?.trim() ||
      `redis://${this.config.get<string>('REDIS_HOST', 'localhost')}:${this.config.get<string>('REDIS_PORT', '6379')}`;
    try {
      const pubClient = createClient({ url });
      const subClient = pubClient.duplicate();
      await Promise.all([pubClient.connect(), subClient.connect()]);
      this.adapterConstructor = createAdapter(pubClient, subClient);
      // eslint-disable-next-line no-console
      console.log('[WebSocket] Redis adapter enabled');
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('[WebSocket] Redis adapter disabled (single-node mode):', err);
    }
  }

  createIOServer(port: number, options?: ServerOptions) {
    const corsOrigin = this.config.get<string>('CORS_ORIGIN', 'http://localhost:5173');
    const server = super.createIOServer(port, {
      ...options,
      cors: { origin: corsOrigin, credentials: true },
    });
    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }
    return server;
  }
}
