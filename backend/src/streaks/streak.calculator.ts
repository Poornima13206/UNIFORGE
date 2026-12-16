import { PLATFORM_CONFIG } from '../config/platform.config';

export interface StreakState {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  freezesLeft: number;
  lastFreezeRefillMonth: string | null;
}

export interface StreakEvaluationInput {
  state: StreakState;
  targetDateIst: string;
  solvedToday: boolean;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function toIstDateString(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return ist.toISOString().slice(0, 10);
}

export function previousIstDateString(istDate: string): string {
  const [y, m, d] = istDate.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d) - 24 * 60 * 60 * 1000);
  return utc.toISOString().slice(0, 10);
}

export function getIstMonthKey(istDate: string): string {
  return istDate.slice(0, 7);
}

export function evaluateDailyStreak(input: StreakEvaluationInput): StreakState {
  const { targetDateIst, solvedToday } = input;
  let { currentStreak, longestStreak, lastActiveDate, freezesLeft, lastFreezeRefillMonth } =
    input.state;

  const currentMonth = getIstMonthKey(targetDateIst);
  if (lastFreezeRefillMonth === null) {
    lastFreezeRefillMonth = currentMonth;
  } else if (lastFreezeRefillMonth !== currentMonth) {
    freezesLeft = Math.min(
      PLATFORM_CONFIG.streakFreeze.max,
      freezesLeft + PLATFORM_CONFIG.streakFreeze.monthlyRefill,
    );
    lastFreezeRefillMonth = currentMonth;
  }

  if (solvedToday) {
    if (lastActiveDate !== targetDateIst) {
      currentStreak = currentStreak + 1;
      longestStreak = Math.max(longestStreak, currentStreak);
      lastActiveDate = targetDateIst;
    }
  } else if (lastActiveDate !== targetDateIst && currentStreak > 0) {
    if (freezesLeft > 0) {
      freezesLeft -= 1;
    } else {
      currentStreak = 0;
    }
  }

  return {
    currentStreak,
    longestStreak,
    lastActiveDate,
    freezesLeft,
    lastFreezeRefillMonth,
  };
}
