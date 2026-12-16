import { ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { computeLevelFromXp, RewardsService } from './rewards.service';

describe('RewardsService (Phase 3)', () => {
  it('computes XP levels accurately', () => {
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
        .mockResolvedValueOnce({ rows: [{ id: 'ch-1', name: 'Heap Wolf', price: 600 }] }) // character
        .mockResolvedValueOnce({ rows: [] }) // not owned
        .mockResolvedValueOnce({ rows: [{ balance: '250' }] }), // insufficient balance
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
        .mockResolvedValueOnce({ rows: [{ id: 'ch-1', name: 'Heap Wolf', price: 600 }] })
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
        .mockResolvedValueOnce({ rows: [{ id: 'ch-1', name: 'Syntax Fox', price: 100 }] })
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
    expect(res.coinBalance).toBe(250);
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO coin_ledger'),
      ['stu-1', -100, 'Unlocked character: Syntax Fox', 'unlock_character:stu-1:ch-1'],
    );
  });
});
