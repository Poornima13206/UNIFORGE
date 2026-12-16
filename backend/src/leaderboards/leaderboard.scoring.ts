import { PLATFORM_CONFIG } from '../config/platform.config';

export interface ProblemCounts {
  easy: number;
  medium: number;
  hard: number;
}

export function calculatePoints(counts: ProblemCounts): number {
  const { easy, medium, hard } = PLATFORM_CONFIG.scoring.leetcodePoints;
  return counts.easy * easy + counts.medium * medium + counts.hard * hard;
}

export function calculatePeriodPoints(
  latest: ProblemCounts | null,
  baseline: ProblemCounts | null,
): number {
  if (!latest) return 0;
  const latestPts = calculatePoints(latest);
  const baselinePts = baseline ? calculatePoints(baseline) : 0;
  return Math.max(0, latestPts - baselinePts);
}

export function calculateMostImprovedScore(params: {
  pointsThisMonth: number;
  pointsLastMonth: number;
  activeDaysThisMonth: number;
}): { eligible: boolean; delta: number } {
  const { minPoints, minActiveDays } = PLATFORM_CONFIG.scoring.mostImproved;
  const eligible =
    params.pointsThisMonth >= minPoints && params.activeDaysThisMonth >= minActiveDays;

  return {
    eligible,
    delta: params.pointsThisMonth - params.pointsLastMonth,
  };
}
