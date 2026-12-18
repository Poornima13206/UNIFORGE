import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Job, Queue, Worker } from 'bullmq';
import { AppConfigService } from '../config/app-config.service';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { ContestsService } from '../contests/contests.service';
import { DatabaseService } from '../database/database.service';
import { FacultyService } from '../faculty/faculty.service';
import { LeaderboardsService } from '../leaderboards/leaderboards.service';
import { RewardsService } from '../rewards/rewards.service';
import { previousIstDateString, toIstDateString } from '../streaks/streak.calculator';
import { StreaksService } from '../streaks/streaks.service';
import { SyncService } from '../sync/sync.service';
import { PlacementService } from '../placement/placement.service';

@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    private readonly config: AppConfigService,
    private readonly db: DatabaseService,
    private readonly syncService: SyncService,
    private readonly streaksService: StreaksService,
    private readonly leaderboardsService: LeaderboardsService,
    private readonly facultyService: FacultyService,
    private readonly contestsService: ContestsService,
    private readonly rewardsService: RewardsService,
    private readonly placementService: PlacementService,
  ) {}

  async onModuleInit(): Promise<void> {
    if (this.config.nodeEnv === 'test') {
      return;
    }

    const connection = {
      host: this.config.redisHost,
      port: this.config.redisPort,
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
      retryStrategy: (times: number) => Math.min(times * 500, 10000),
    };

    try {
      this.queue = new Queue('platform-jobs', { connection });
      this.queue.on('error', (err) => {
        this.logger.warn(`BullMQ jobs queue warning: ${err.message}`);
      });

      this.worker = new Worker('platform-jobs', async (job: Job) => this.handleJob(job.name), {
        connection,
      });
      this.worker.on('error', (err) => {
        this.logger.warn(`BullMQ jobs worker warning: ${err.message}`);
      });

      await Promise.race([
        this.registerSchedules(),
        new Promise<void>((_, reject) =>
          setTimeout(() => reject(new Error('Redis schedule timeout')), 2000),
        ),
      ]);
    } catch (error) {
      this.logger.warn(
        `Skipping BullMQ schedule registration at startup: ${
          error instanceof Error ? error.message : 'Redis unavailable'
        }`,
      );
    }
  }

  async registerSchedules(): Promise<void> {
    if (!this.queue) return;

    await this.queue.add(
      'daily-leetcode-sync',
      {},
      {
        repeat: {
          pattern: PLATFORM_CONFIG.schedules.dailySyncCron,
          tz: PLATFORM_CONFIG.timezone,
        },
        attempts: 3,
        backoff: { type: 'exponential', delay: 60000 },
        removeOnComplete: 20,
        removeOnFail: 20,
      },
    );

    await this.queue.add(
      'midnight-streak-evaluation',
      {},
      {
        repeat: {
          pattern: PLATFORM_CONFIG.schedules.midnightStreakCron,
          tz: PLATFORM_CONFIG.timezone,
        },
        attempts: 3,
        backoff: { type: 'exponential', delay: 30000 },
        removeOnComplete: 20,
        removeOnFail: 20,
      },
    );

    await this.queue.add(
      'leaderboard-refresh',
      {},
      {
        repeat: {
          pattern: PLATFORM_CONFIG.schedules.leaderboardRefreshCron,
          tz: PLATFORM_CONFIG.timezone,
        },
        attempts: 2,
        removeOnComplete: 20,
        removeOnFail: 20,
      },
    );

    await this.queue.add(
      'inactivity-alert-check',
      {},
      {
        repeat: {
          pattern: PLATFORM_CONFIG.schedules.inactivityAlertCron,
          tz: PLATFORM_CONFIG.timezone,
        },
        attempts: 2,
        removeOnComplete: 20,
        removeOnFail: 20,
      },
    );

    await this.queue.add(
      'academic-verification-expiry',
      {},
      {
        repeat: {
          pattern: PLATFORM_CONFIG.schedules.academicVerificationExpiryCron,
          tz: PLATFORM_CONFIG.timezone,
        },
        attempts: 2,
        removeOnComplete: 20,
        removeOnFail: 20,
      },
    );
  }

  async handleJob(name: string): Promise<void> {
    this.logger.log(`Running scheduled job: ${name}`);
    if (name === 'daily-leetcode-sync') {
      await this.syncService.syncAllVerifiedLeetCodeAccounts();
      await this.syncService.syncAllConnectedGitHubAccounts();
      await this.contestsService.refreshActiveContests();
      await this.awardDailySnapshotRewards();
      await this.leaderboardsService.recomputeAllLeaderboards();
      return;
    }

    if (name === 'midnight-streak-evaluation') {
      await this.streaksService.runMidnightEvaluation();
      await this.leaderboardsService.recomputeAllLeaderboards();
      return;
    }

    if (name === 'leaderboard-refresh') {
      await this.leaderboardsService.recomputeAllLeaderboards();
      return;
    }

    if (name === 'inactivity-alert-check') {
      await this.facultyService.runInactivityAlerts();
      return;
    }

    if (name === 'academic-verification-expiry') {
      await this.placementService.expireAcademicVerifications();
    }
  }

  private async awardDailySnapshotRewards(): Promise<void> {
    const todayIst = toIstDateString(new Date());
    const prevIst = previousIstDateString(todayIst);
    const res = await this.db.query<{
      student_id: string;
      easy_count: number;
      medium_count: number;
      hard_count: number;
      prev_easy: number | null;
      prev_medium: number | null;
      prev_hard: number | null;
      current_streak: number | null;
    }>(
      `SELECT today.student_id, today.easy_count, today.medium_count, today.hard_count,
              prev.easy_count AS prev_easy, prev.medium_count AS prev_medium, prev.hard_count AS prev_hard,
              st.current_streak
       FROM leetcode_snapshots today
       LEFT JOIN LATERAL (
         SELECT easy_count, medium_count, hard_count
         FROM leetcode_snapshots
         WHERE student_id = today.student_id AND snapshot_date <= $2::date
         ORDER BY snapshot_date DESC LIMIT 1
       ) prev ON TRUE
       LEFT JOIN streaks st ON st.student_id = today.student_id
       WHERE today.snapshot_date = $1::date`,
      [todayIst, prevIst],
    );

    for (const row of res.rows) {
      await this.rewardsService.awardDailyRewards({
        studentId: row.student_id,
        dateIst: todayIst,
        diffEasy: Math.max(0, row.easy_count - (row.prev_easy ?? 0)),
        diffMedium: Math.max(0, row.medium_count - (row.prev_medium ?? 0)),
        diffHard: Math.max(0, row.hard_count - (row.prev_hard ?? 0)),
        currentStreak: row.current_streak ?? 0,
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      this.worker ? this.worker.close() : Promise.resolve(),
      this.queue ? this.queue.close() : Promise.resolve(),
    ]);
  }
}
