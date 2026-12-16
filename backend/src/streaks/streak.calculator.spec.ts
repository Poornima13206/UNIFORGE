import {
  evaluateDailyStreak,
  getIstMonthKey,
  previousIstDateString,
  toIstDateString,
} from './streak.calculator';

describe('StreakCalculator', () => {
  it('handles IST midnight boundaries accurately (+05:30)', () => {
    const beforeIstMidnight = new Date('2026-12-11T18:29:59.000Z');
    const afterIstMidnight = new Date('2026-12-11T18:30:00.000Z');

    expect(toIstDateString(beforeIstMidnight)).toBe('2026-12-11');
    expect(toIstDateString(afterIstMidnight)).toBe('2026-12-12');
    expect(previousIstDateString('2026-12-01')).toBe('2026-11-30');
    expect(getIstMonthKey('2026-12-11')).toBe('2026-12');
  });

  it('increments streak on a solved day and is idempotent on repeat evaluation', () => {
    const first = evaluateDailyStreak({
      state: {
        currentStreak: 2,
        longestStreak: 2,
        lastActiveDate: '2026-12-10',
        freezesLeft: 2,
        lastFreezeRefillMonth: '2026-12',
      },
      targetDateIst: '2026-12-11',
      solvedToday: true,
    });

    expect(first.currentStreak).toBe(3);
    expect(first.longestStreak).toBe(3);
    expect(first.lastActiveDate).toBe('2026-12-11');

    const second = evaluateDailyStreak({
      state: first,
      targetDateIst: '2026-12-11',
      solvedToday: true,
    });

    expect(second.currentStreak).toBe(3);
  });

  it('consumes a freeze automatically on a missed day without breaking streak', () => {
    const next = evaluateDailyStreak({
      state: {
        currentStreak: 5,
        longestStreak: 5,
        lastActiveDate: '2026-12-10',
        freezesLeft: 2,
        lastFreezeRefillMonth: '2026-12',
      },
      targetDateIst: '2026-12-11',
      solvedToday: false,
    });

    expect(next.currentStreak).toBe(5);
    expect(next.freezesLeft).toBe(1);
  });

  it('resets streak on a missed day when freezesLeft is 0', () => {
    const next = evaluateDailyStreak({
      state: {
        currentStreak: 5,
        longestStreak: 7,
        lastActiveDate: '2026-12-10',
        freezesLeft: 0,
        lastFreezeRefillMonth: '2026-12',
      },
      targetDateIst: '2026-12-11',
      solvedToday: false,
    });

    expect(next.currentStreak).toBe(0);
    expect(next.longestStreak).toBe(7);
    expect(next.freezesLeft).toBe(0);
  });

  it('refills 1 freeze per month up to max 2', () => {
    const refilledFromZero = evaluateDailyStreak({
      state: {
        currentStreak: 4,
        longestStreak: 4,
        lastActiveDate: '2026-12-31',
        freezesLeft: 0,
        lastFreezeRefillMonth: '2026-12',
      },
      targetDateIst: '2027-01-01',
      solvedToday: true,
    });
    expect(refilledFromZero.freezesLeft).toBe(1);
    expect(refilledFromZero.lastFreezeRefillMonth).toBe('2027-01');

    const cappedAtTwo = evaluateDailyStreak({
      state: {
        currentStreak: 4,
        longestStreak: 4,
        lastActiveDate: '2026-12-31',
        freezesLeft: 2,
        lastFreezeRefillMonth: '2026-12',
      },
      targetDateIst: '2027-01-01',
      solvedToday: true,
    });
    expect(cappedAtTwo.freezesLeft).toBe(2);
  });
});
