import { Injectable } from '@nestjs/common';
import { DatabaseService, DependencyHealth } from '../database/database.service';
import { QueueService } from '../queue/queue.service';

export interface HealthReport {
  status: 'ok' | 'degraded';
  timestamp: string;
  checks: {
    application: { status: 'up' };
    database: DependencyHealth;
    redis: DependencyHealth;
  };
}

@Injectable()
export class HealthService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly queueService: QueueService,
  ) {}

  async getHealth(): Promise<HealthReport> {
    const [database, redis] = await Promise.all([
      this.databaseService.checkHealth(),
      this.queueService.checkHealth(),
    ]);

    const allHealthy = database.status === 'up' && redis.status === 'up';

    return {
      status: allHealthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      checks: {
        application: { status: 'up' },
        database,
        redis,
      },
    };
  }
}
