import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { AppConfigService } from '../config/app-config.service';
import { DependencyHealth } from '../database/database.service';

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly redisClient: Redis;
  private readonly healthQueue: Queue;

  constructor(private readonly config: AppConfigService) {
    const connectionOptions = {
      host: this.config.redisHost,
      port: this.config.redisPort,
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
      retryStrategy: (times: number) => Math.min(times * 250, 3000),
    };

    this.redisClient = new Redis(connectionOptions);
    this.redisClient.on('error', (err) => {
      this.logger.warn(`Redis connection warning: ${err.message}`);
    });

    this.healthQueue = new Queue('health-check', {
      connection: {
        host: this.config.redisHost,
        port: this.config.redisPort,
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
        lazyConnect: true,
        retryStrategy: (times: number) => Math.min(times * 250, 3000),
      },
    });
    this.healthQueue.on('error', (err) => {
      this.logger.warn(`BullMQ queue warning: ${err.message}`);
    });
  }

  getRedisClient(): Redis {
    return this.redisClient;
  }

  async checkHealth(): Promise<DependencyHealth> {
    const startedAt = Date.now();
    try {
      const result = await Promise.race([
        this.pingRedisAndBullMQ(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Redis health check timeout')), 2000),
        ),
      ]);
      return {
        status: result ? 'up' : 'down',
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown Redis/BullMQ error';
      return {
        status: 'down',
        error: message,
      };
    }
  }

  private async pingRedisAndBullMQ(): Promise<boolean> {
    if (this.redisClient.status === 'wait') {
      await this.redisClient.connect();
    }
    const pong = await this.redisClient.ping();
    const client = await this.healthQueue.client;
    const queuePong = await client.ping();
    return pong === 'PONG' && queuePong === 'PONG';
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      this.healthQueue.close(),
      this.redisClient.status === 'ready'
        ? this.redisClient.quit()
        : Promise.resolve(this.redisClient.disconnect()),
    ]);
  }
}
