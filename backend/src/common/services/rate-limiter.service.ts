import { Injectable } from '@nestjs/common';
import { QueueService } from '../../queue/queue.service';

interface MemoryBucket {
  count: number;
  expiresAt: number;
}

@Injectable()
export class RateLimiterService {
  private readonly memoryStore = new Map<string, MemoryBucket>();

  constructor(private readonly queueService: QueueService) {}

  async consume(
    key: string,
    maxAttempts: number,
    windowSeconds: number,
  ): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
    const redis = this.queueService.getRedisClient();

    if (redis && redis.status === 'ready') {
      try {
        const count = await redis.incr(key);
        if (count === 1) {
          await redis.expire(key, windowSeconds);
        }
        const ttl = await redis.ttl(key);
        const retryAfterSeconds = ttl > 0 ? ttl : windowSeconds;
        return {
          allowed: count <= maxAttempts,
          remaining: Math.max(0, maxAttempts - count),
          retryAfterSeconds,
        };
      } catch {
        // Fall back to in-memory bucket if Redis errors transiently.
      }
    }

    const now = Date.now();
    const existing = this.memoryStore.get(key);
    if (!existing || existing.expiresAt <= now) {
      this.memoryStore.set(key, {
        count: 1,
        expiresAt: now + windowSeconds * 1000,
      });
      return {
        allowed: true,
        remaining: Math.max(0, maxAttempts - 1),
        retryAfterSeconds: windowSeconds,
      };
    }

    existing.count += 1;
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.expiresAt - now) / 1000));
    return {
      allowed: existing.count <= maxAttempts,
      remaining: Math.max(0, maxAttempts - existing.count),
      retryAfterSeconds,
    };
  }

  async reset(key: string): Promise<void> {
    this.memoryStore.delete(key);
    const redis = this.queueService.getRedisClient();
    if (redis && redis.status === 'ready') {
      try {
        await redis.del(key);
      } catch {
        // Ignore transient Redis cleanup errors.
      }
    }
  }
}
