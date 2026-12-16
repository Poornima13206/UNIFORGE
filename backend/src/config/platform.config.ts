/**
 * Tunable platform configuration (scoring, rate limits, schedules, streak freezes, storage, alerts,
 * coins, XP, character prices, and composite score weights).
 * Provisional defaults live here so values can be tuned without changing business logic.
 */
export const PLATFORM_CONFIG = {
  timezone: 'Asia/Kolkata',
  rateLimits: {
    loginWindowSeconds: 15 * 60,
    loginMaxAttempts: 10,
    manualSyncCooldownSeconds: 60 * 60,
    certificateUploadWindowSeconds: 60 * 60,
    certificateUploadMaxPerWindow: 20,
    searchWindowSeconds: 60,
    searchMaxPerWindow: 60,
    reportWindowSeconds: 60 * 60,
    reportMaxPerWindow: 10,
  },
  schedules: {
    dailySyncCron: '0 2 * * *',
    midnightStreakCron: '5 0 * * *',
    leaderboardRefreshCron: '15 2 * * *',
    inactivityAlertCron: '30 2 * * *',
  },
  scoring: {
    leetcodePoints: {
      easy: 1,
      medium: 3,
      hard: 5,
    },
    mostImproved: {
      minPoints: 20,
      minActiveDays: 5,
    },
    quizPointsPerCorrect: 2,
  },
  streakFreeze: {
    initial: 2,
    max: 2,
    monthlyRefill: 1,
  },
  storage: {
    maxFileSizeBytes: 5 * 1024 * 1024,
    allowedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg'] as readonly string[],
    signedUrlTtlSeconds: 300,
  },
  alerts: {
    inactivityWeeks: 3,
  },
  coins: {
    easy: 2,
    medium: 5,
    hard: 10,
    sevenDayStreak: 50,
  },
  xp: {
    easy: 10,
    medium: 25,
    hard: 50,
    sevenDayStreak: 100,
    levelStep: 250,
  },
  characterPrices: {
    common: 100,
    rare: 300,
    epic: 600,
    legendary: 1000,
  },
  compositeWeights: {
    bestOutgoing: {
      certificates: 0.35,
      coding: 0.25,
      projects: 0.2,
      placementReadiness: 0.2,
    },
    placementReadiness: {
      dsa: 0.35,
      interview: 0.25,
      projects: 0.25,
      certificates: 0.15,
    },
    certificateLevelPoints: {
      college: 10,
      state: 20,
      national: 35,
      international: 50,
    },
    certificateResultMultiplier: {
      participation: 1.0,
      'runner-up': 1.25,
      winner: 1.5,
    },
  },
  ai: {
    weeklyInterviewCap: 2,
    maxTurnsPerSession: 8,
    sessionTimeoutMinutes: 30,
    retrievalTopK: 8,
  },
} as const;
