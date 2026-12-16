import {
  calculateMostImprovedScore,
  calculatePeriodPoints,
  calculatePoints,
} from './leaderboard.scoring';

describe('LeaderboardScoring', () => {
  it('computes points as easy=1, medium=3, hard=5', () => {
    expect(calculatePoints({ easy: 4, medium: 2, hard: 1 })).toBe(4 + 6 + 5);
  });

  it('counts new students without baseline from zero', () => {
    expect(calculatePeriodPoints({ easy: 10, medium: 5, hard: 0 }, null)).toBe(25);
    expect(
      calculatePeriodPoints({ easy: 12, medium: 5, hard: 1 }, { easy: 10, medium: 5, hard: 0 }),
    ).toBe(7);
  });

  it('enforces Most Improved thresholds (min 20 points and 5 active days)', () => {
    const belowPoints = calculateMostImprovedScore({
      pointsThisMonth: 19,
      pointsLastMonth: 0,
      activeDaysThisMonth: 6,
    });
    expect(belowPoints.eligible).toBe(false);

    const belowDays = calculateMostImprovedScore({
      pointsThisMonth: 40,
      pointsLastMonth: 5,
      activeDaysThisMonth: 4,
    });
    expect(belowDays.eligible).toBe(false);

    const eligible = calculateMostImprovedScore({
      pointsThisMonth: 35,
      pointsLastMonth: 10,
      activeDaysThisMonth: 5,
    });
    expect(eligible.eligible).toBe(true);
    expect(eligible.delta).toBe(25);
  });
});
