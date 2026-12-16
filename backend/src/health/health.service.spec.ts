import { DatabaseService } from '../database/database.service';
import { QueueService } from '../queue/queue.service';
import { HealthService } from './health.service';

describe('HealthService', () => {
  it('returns status ok when database and redis are up', async () => {
    const mockDb = {
      checkHealth: jest.fn().mockResolvedValue({ status: 'up', latencyMs: 2 }),
    } as unknown as DatabaseService;

    const mockQueue = {
      checkHealth: jest.fn().mockResolvedValue({ status: 'up', latencyMs: 1 }),
    } as unknown as QueueService;

    const service = new HealthService(mockDb, mockQueue);
    const result = await service.getHealth();

    expect(result.status).toBe('ok');
    expect(result.checks.application.status).toBe('up');
    expect(result.checks.database.status).toBe('up');
    expect(result.checks.redis.status).toBe('up');
  });

  it('returns degraded status when redis is down instead of throwing', async () => {
    const mockDb = {
      checkHealth: jest.fn().mockResolvedValue({ status: 'up', latencyMs: 2 }),
    } as unknown as DatabaseService;

    const mockQueue = {
      checkHealth: jest.fn().mockResolvedValue({ status: 'down', error: 'ECONNREFUSED' }),
    } as unknown as QueueService;

    const service = new HealthService(mockDb, mockQueue);
    const result = await service.getHealth();

    expect(result.status).toBe('degraded');
    expect(result.checks.application.status).toBe('up');
    expect(result.checks.database.status).toBe('up');
    expect(result.checks.redis).toEqual({ status: 'down', error: 'ECONNREFUSED' });
  });
});
