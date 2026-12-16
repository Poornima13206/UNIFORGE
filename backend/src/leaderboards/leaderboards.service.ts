import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { QueueService } from '../queue/queue.service';
import { toIstDateString } from '../streaks/streak.calculator';
import {
  calculateMostImprovedScore,
  calculatePeriodPoints,
  calculatePoints,
} from './leaderboard.scoring';

export type LeaderboardScope = 'college' | 'branch' | 'section' | 'batch';
export type LeaderboardPeriod = 'month' | 'all_time';

export interface LeaderboardEntry {
  rank: number;
  studentId: string;
  fullName: string;
  usn: string;
  branch: string;
  year: number;
  section: string;
  batch: number;
  score: number;
  easy: number;
  medium: number;
  hard: number;
  currentStreak: number;
}

interface StudentRawMetric {
  studentId: string;
  fullName: string;
  usn: string;
  branch: string;
  year: number;
  section: string;
  batch: number;
  hideFromLeaderboard: boolean;
  currentStreak: number;
  latestEasy: number;
  latestMedium: number;
  latestHard: number;
  allTimeScore: number;
  monthScore: number;
  mostImprovedEligible: boolean;
  mostImprovedDelta: number;
}

@Injectable()
export class LeaderboardsService {
  private readonly logger = new Logger(LeaderboardsService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly queueService: QueueService,
  ) {}

  async computeAllStudentMetrics(now = new Date()): Promise<StudentRawMetric[]> {
    const todayIst = toIstDateString(now);
    const [yearStr, monthStr] = todayIst.split('-');
    const currentMonthStart = `${yearStr}-${monthStr}-01`;
    const prevMonthDate = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 2, 1));
    const prevMonthStart = prevMonthDate.toISOString().slice(0, 10);

    const studentsRes = await this.db.query<{
      user_id: string;
      full_name: string;
      usn: string;
      branch: string;
      year: number;
      section: string;
      batch: number;
      hide_from_leaderboard: boolean;
      current_streak: number | null;
    }>(
      `SELECT s.user_id, s.full_name, s.usn, d.code AS branch, s.year, s.section, s.batch,
              s.hide_from_leaderboard, COALESCE(st.current_streak, 0) AS current_streak
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       LEFT JOIN streaks st ON st.student_id = s.user_id
       WHERE u.status = 'active'`,
    );

    const snapsRes = await this.db.query<{
      student_id: string;
      snapshot_date: string;
      easy_count: number;
      medium_count: number;
      hard_count: number;
    }>(
      `SELECT student_id, TO_CHAR(snapshot_date, 'YYYY-MM-DD') AS snapshot_date,
              easy_count, medium_count, hard_count
       FROM leetcode_snapshots
       ORDER BY snapshot_date ASC`,
    );

    const snapsByStudent = new Map<
      string,
      Array<{ date: string; easy: number; medium: number; hard: number }>
    >();
    for (const s of snapsRes.rows) {
      const list = snapsByStudent.get(s.student_id) ?? [];
      list.push({
        date: s.snapshot_date,
        easy: s.easy_count,
        medium: s.medium_count,
        hard: s.hard_count,
      });
      snapsByStudent.set(s.student_id, list);
    }

    return studentsRes.rows.map((stu) => {
      const snaps = snapsByStudent.get(stu.user_id) ?? [];
      const latest = snaps.length > 0 ? snaps[snaps.length - 1] : null;
      const beforeCurrentMonth = snaps.filter((s) => s.date < currentMonthStart);
      const baselineCurrentMonth =
        beforeCurrentMonth.length > 0 ? beforeCurrentMonth[beforeCurrentMonth.length - 1] : null;

      const beforePrevMonth = snaps.filter((s) => s.date < prevMonthStart);
      const baselinePrevMonth =
        beforePrevMonth.length > 0 ? beforePrevMonth[beforePrevMonth.length - 1] : null;

      const inCurrentMonth = snaps.filter((s) => s.date >= currentMonthStart);
      const latestInCurrentMonth =
        inCurrentMonth.length > 0 ? inCurrentMonth[inCurrentMonth.length - 1] : null;

      const allTimeScore = latest ? calculatePoints(latest) : 0;
      const monthScore = calculatePeriodPoints(latestInCurrentMonth, baselineCurrentMonth);
      const lastMonthScore = calculatePeriodPoints(baselineCurrentMonth, baselinePrevMonth);

      let activeDaysThisMonth = 0;
      let prevTotal = baselineCurrentMonth
        ? baselineCurrentMonth.easy + baselineCurrentMonth.medium + baselineCurrentMonth.hard
        : 0;
      for (const s of inCurrentMonth) {
        const curTotal = s.easy + s.medium + s.hard;
        if (curTotal > prevTotal) {
          activeDaysThisMonth += 1;
        }
        prevTotal = Math.max(prevTotal, curTotal);
      }

      const improved = calculateMostImprovedScore({
        pointsThisMonth: monthScore,
        pointsLastMonth: lastMonthScore,
        activeDaysThisMonth,
      });

      return {
        studentId: stu.user_id,
        fullName: stu.full_name,
        usn: stu.usn,
        branch: stu.branch,
        year: stu.year,
        section: stu.section,
        batch: stu.batch,
        hideFromLeaderboard: stu.hide_from_leaderboard,
        currentStreak: stu.current_streak ?? 0,
        latestEasy: latest?.easy ?? 0,
        latestMedium: latest?.medium ?? 0,
        latestHard: latest?.hard ?? 0,
        allTimeScore,
        monthScore,
        mostImprovedEligible: improved.eligible,
        mostImprovedDelta: improved.delta,
      };
    });
  }

  async recomputeAllLeaderboards(now = new Date()): Promise<void> {
    const metrics = await this.computeAllStudentMetrics(now);
    const redis = this.queueService.getRedisClient();
    if (!redis || redis.status !== 'ready') {
      return;
    }

    try {
      const existingKeys = await redis.keys('lb:*');
      const pipeline = redis.pipeline();
      if (existingKeys.length > 0) {
        pipeline.del(...existingKeys);
      }

      for (const m of metrics) {
        if (m.hideFromLeaderboard) continue;

        const addScopeKeys = (prefix: string, score: number) => {
          pipeline.zadd(`lb:${prefix}:college`, score, m.studentId);
          pipeline.zadd(`lb:${prefix}:branch:${m.branch}`, score, m.studentId);
          pipeline.zadd(
            `lb:${prefix}:section:${m.branch}:${m.year}:${m.section}`,
            score,
            m.studentId,
          );
          pipeline.zadd(`lb:${prefix}:batch:${m.batch}`, score, m.studentId);
        };

        addScopeKeys('all_time', m.allTimeScore);
        addScopeKeys('month', m.monthScore);

        if (m.mostImprovedEligible) {
          addScopeKeys('most_improved', m.mostImprovedDelta);
        }
      }

      await pipeline.exec();
    } catch (error) {
      this.logger.warn(
        `Failed to update Redis leaderboards: ${error instanceof Error ? error.message : 'unknown'}`,
      );
    }
  }

  async getBoard(params: {
    scope: LeaderboardScope;
    period: LeaderboardPeriod | 'most_improved';
    branch?: string;
    year?: number;
    section?: string;
    batch?: number;
  }): Promise<LeaderboardEntry[]> {
    const metrics = await this.computeAllStudentMetrics();
    const filtered = metrics.filter((m) => {
      if (m.hideFromLeaderboard) return false;
      if (params.period === 'most_improved' && !m.mostImprovedEligible) return false;
      if (params.scope === 'branch' && params.branch) {
        return m.branch.toUpperCase() === params.branch.toUpperCase();
      }
      if (params.scope === 'section' && params.branch && params.year && params.section) {
        return (
          m.branch.toUpperCase() === params.branch.toUpperCase() &&
          m.year === params.year &&
          m.section.toUpperCase() === params.section.toUpperCase()
        );
      }
      if (params.scope === 'batch' && params.batch) {
        return m.batch === params.batch;
      }
      return true;
    });

    const getScore = (m: StudentRawMetric) => {
      if (params.period === 'most_improved') return m.mostImprovedDelta;
      if (params.period === 'month') return m.monthScore;
      return m.allTimeScore;
    };

    const sorted = filtered.sort((a, b) => {
      const diff = getScore(b) - getScore(a);
      if (diff !== 0) return diff;
      return b.currentStreak - a.currentStreak || a.usn.localeCompare(b.usn);
    });

    // Ensure Redis stays warm when available
    const redisKey = this.buildRedisKey(params);
    const redis = this.queueService.getRedisClient();
    if (redis && redis.status === 'ready' && sorted.length > 0) {
      try {
        const pipe = redis.pipeline();
        pipe.del(redisKey);
        for (const item of sorted) {
          pipe.zadd(redisKey, getScore(item), item.studentId);
        }
        await pipe.exec();
      } catch {
        // Non-fatal fallback to SQL-computed order above
      }
    }

    return sorted.map((m, idx) => ({
      rank: idx + 1,
      studentId: m.studentId,
      fullName: m.fullName,
      usn: m.usn,
      branch: m.branch,
      year: m.year,
      section: m.section,
      batch: m.batch,
      score: getScore(m),
      easy: m.latestEasy,
      medium: m.latestMedium,
      hard: m.latestHard,
      currentStreak: m.currentStreak,
    }));
  }

  async getOwnRank(studentId: string): Promise<{
    hiddenFromLeaderboard: boolean;
    allTimePoints: number;
    monthPoints: number;
    collegeRank: number | null;
    branchRank: number | null;
    sectionRank: number | null;
    batchRank: number | null;
    totalStudents: number;
  }> {
    const metrics = await this.computeAllStudentMetrics();
    const me = metrics.find((m) => m.studentId === studentId);
    if (!me) {
      return {
        hiddenFromLeaderboard: false,
        allTimePoints: 0,
        monthPoints: 0,
        collegeRank: null,
        branchRank: null,
        sectionRank: null,
        batchRank: null,
        totalStudents: 0,
      };
    }

    const rankWithin = (cohort: StudentRawMetric[]) => {
      const sorted = [...cohort].sort(
        (a, b) =>
          b.allTimeScore - a.allTimeScore ||
          b.currentStreak - a.currentStreak ||
          a.usn.localeCompare(b.usn),
      );
      const index = sorted.findIndex((m) => m.studentId === studentId);
      return index >= 0 ? index + 1 : null;
    };

    return {
      hiddenFromLeaderboard: me.hideFromLeaderboard,
      allTimePoints: me.allTimeScore,
      monthPoints: me.monthScore,
      collegeRank: rankWithin(metrics),
      branchRank: rankWithin(metrics.filter((m) => m.branch === me.branch)),
      sectionRank: rankWithin(
        metrics.filter(
          (m) => m.branch === me.branch && m.year === me.year && m.section === me.section,
        ),
      ),
      batchRank: rankWithin(metrics.filter((m) => m.batch === me.batch)),
      totalStudents: metrics.length,
    };
  }

  async setVisibility(studentId: string, hideFromLeaderboard: boolean): Promise<void> {
    await this.db.query(
      `UPDATE students SET hide_from_leaderboard = $1, updated_at = NOW() WHERE user_id = $2`,
      [hideFromLeaderboard, studentId],
    );
    await this.recomputeAllLeaderboards();
  }

  private buildRedisKey(params: {
    scope: LeaderboardScope;
    period: LeaderboardPeriod | 'most_improved';
    branch?: string;
    year?: number;
    section?: string;
    batch?: number;
  }): string {
    if (params.scope === 'branch' && params.branch) {
      return `lb:${params.period}:branch:${params.branch.toUpperCase()}`;
    }
    if (params.scope === 'section' && params.branch && params.year && params.section) {
      return `lb:${params.period}:section:${params.branch.toUpperCase()}:${params.year}:${params.section.toUpperCase()}`;
    }
    if (params.scope === 'batch' && params.batch) {
      return `lb:${params.period}:batch:${params.batch}`;
    }
    return `lb:${params.period}:college`;
  }
}
