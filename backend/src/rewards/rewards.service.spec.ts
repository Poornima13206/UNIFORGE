import { ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { computeLevelFromXp, RewardsService } from './rewards.service';

describe('RewardsService (Uniforge Coins, XP & Characters)', () => {
  it('computes XP levels independently from coin spending', () => {
    expect(computeLevelFromXp(0)).toBe(1);
    expect(computeLevelFromXp(249)).toBe(1);
    expect(computeLevelFromXp(250)).toBe(2);
    expect(computeLevelFromXp(500)).toBe(3);
  });

  it('prevents unlock when coin balance is insufficient or character already owned', async () => {
    const mockClientLow = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ user_id: 'stu-1' }] }) // FOR UPDATE
        .mockResolvedValueOnce({ rows: [{ id: 'ch-1', name: 'Code Ninja', price: 200 }] }) // character
        .mockResolvedValueOnce({ rows: [] }) // not owned
        .mockResolvedValueOnce({ rows: [{ balance: '150' }] }), // insufficient balance
    };

    const dbLow = {
      withTransaction: jest.fn(async (fn: (c: typeof mockClientLow) => Promise<unknown>) =>
        fn(mockClientLow),
      ),
    } as unknown as DatabaseService;

    const svcLow = new RewardsService(dbLow);
    await expect(svcLow.unlockCharacter('stu-1', 'ch-1')).rejects.toThrow(
      UnprocessableEntityException,
    );

    const mockClientOwned = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ user_id: 'stu-1' }] })
        .mockResolvedValueOnce({ rows: [{ id: 'ch-1', name: 'Code Ninja', price: 200 }] })
        .mockResolvedValueOnce({ rows: [{ character_id: 'ch-1' }] }), // already owned
    };
    const dbOwned = {
      withTransaction: jest.fn(async (fn: (c: typeof mockClientOwned) => Promise<unknown>) =>
        fn(mockClientOwned),
      ),
    } as unknown as DatabaseService;
    const svcOwned = new RewardsService(dbOwned);
    await expect(svcOwned.unlockCharacter('stu-1', 'ch-1')).rejects.toThrow(ConflictException);
  });

  it('deducts coins in ledger and inserts student_characters atomically on valid unlock', async () => {
    const mockClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({ rows: [{ user_id: 'stu-1' }] })
        .mockResolvedValueOnce({ rows: [{ id: 'ch-1', name: 'Code Ninja', price: 200 }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ balance: '350' }] })
        .mockResolvedValueOnce({ rows: [] }) // insert negative coin_ledger
        .mockResolvedValueOnce({ rows: [] }), // insert student_characters
    };
    const db = {
      withTransaction: jest.fn(async (fn: (c: typeof mockClient) => Promise<unknown>) =>
        fn(mockClient),
      ),
    } as unknown as DatabaseService;

    const svc = new RewardsService(db);
    const res = await svc.unlockCharacter('stu-1', 'ch-1');
    expect(res.coinBalance).toBe(150);
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO coin_ledger'),
      ['stu-1', -200, 'Character Purchase: Code Ninja', 'unlock_character:stu-1:ch-1'],
    );
  });

  it('awards daily streak coins idempotently once per IST date and once per milestone', async () => {
    const queries: Array<{ sql: string; params: unknown[] }> = [];
    const mockClient = {
      query: jest.fn(async (sql: string, params: unknown[] = []) => {
        queries.push({ sql, params });
        if (sql.includes('SELECT COALESCE(SUM(amount), 0) AS total')) {
          return { rows: [{ total: '250' }] };
        }
        return { rows: [{ id: 'row-1' }] };
      }),
    };
    const db = {
      query: jest.fn(async (sql: string, params: unknown[] = []) => {
        queries.push({ sql, params });
        if (sql.includes('FROM badges')) return { rows: [] };
        return { rows: [{ id: 'coin-1' }] };
      }),
      withTransaction: jest.fn(async (fn: (c: typeof mockClient) => Promise<unknown>) =>
        fn(mockClient),
      ),
    } as unknown as DatabaseService;

    const svc = new RewardsService(db);
    await svc.awardDailyRewards({
      studentId: 'stu-1',
      dateIst: '2026-12-17',
      diffEasy: 1,
      diffMedium: 0,
      diffHard: 0,
      currentStreak: 7,
    });

    const dailyCoinCall = queries.find((q) =>
      q.params.includes('daily_streak_coins:stu-1:2026-12-17'),
    );
    const milestoneCall = queries.find((q) => q.params.includes('streak_milestone_coins:stu-1:7'));
    expect(dailyCoinCall?.params[1]).toBe(10);
    expect(milestoneCall?.params[1]).toBe(25);
  });
});
