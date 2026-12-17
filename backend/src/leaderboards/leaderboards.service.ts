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
export type LeaderboardCategory =
  | 'overall'
  | 'dsa'
  | 'leetcode'
  | 'github'
  | 'quizzes'
  | 'hackathons'
  | 'projects';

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
  progress: number;
  metricLabel: string;
  easy: number;
  medium: number;
  hard: number;
  currentStreak: number;
  equippedCharacter: { name: string; assetKey: string; rarity: string } | null;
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
  equippedCharacter: { name: string; assetKey: string; rarity: string } | null;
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
      char_name: string | null;
      char_asset_key: string | null;
      char_rarity: string | null;
    }>(
      `SELECT s.user_id, s.full_name, s.usn, d.code AS branch, s.year, s.section, s.batch,
              s.hide_from_leaderboard, COALESCE(st.current_streak, 0) AS current_streak,
              ch.name AS char_name, ch.asset_key AS char_asset_key, ch.rarity AS char_rarity
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       LEFT JOIN streaks st ON st.student_id = s.user_id
       LEFT JOIN student_characters sc ON sc.student_id = s.user_id AND sc.is_equipped = TRUE
       LEFT JOIN characters ch ON ch.id = sc.character_id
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
        equippedCharacter: stu.char_name
          ? {
              name: stu.char_name,
              assetKey: stu.char_asset_key ?? 'byte',
              rarity: stu.char_rarity ?? 'common',
            }
          : null,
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
    category?: LeaderboardCategory;
    branch?: string;
    year?: number;
    section?: string;
    batch?: number;
  }): Promise<LeaderboardEntry[]> {
    const category = params.category ?? 'overall';
    const metrics = await this.computeAllStudentMetrics();
    const filtered = metrics.filter((m) => {
      if (m.hideFromLeaderboard) return false;
      if (category === 'overall' && params.period === 'most_improved' && !m.mostImprovedEligible) {
        return false;
      }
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

    if (category !== 'overall') {
      return this.buildCategoryBoard(category, filtered);
    }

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

    const topScore = Math.max(
      1,
      getScore(
        sorted[0] ??
          ({
            allTimeScore: 1,
            monthScore: 1,
            mostImprovedDelta: 1,
          } as StudentRawMetric),
      ),
    );

    return sorted.map((m, idx) => {
      const score = getScore(m);
      return {
        rank: idx + 1,
        studentId: m.studentId,
        fullName: m.fullName,
        usn: m.usn,
        branch: m.branch,
        year: m.year,
        section: m.section,
        batch: m.batch,
        score,
        progress: Math.min(100, Math.round((score / topScore) * 100)),
        metricLabel: `${score} pts`,
        easy: m.latestEasy,
        medium: m.latestMedium,
        hard: m.latestHard,
        currentStreak: m.currentStreak,
        equippedCharacter: m.equippedCharacter,
      };
    });
  }

  private async buildCategoryBoard(
    category: Exclude<LeaderboardCategory, 'overall'>,
    cohorts: StudentRawMetric[],
  ): Promise<LeaderboardEntry[]> {
    const extraScores = new Map<string, { score: number; progress: number; label: string }>();

    if (category === 'dsa') {
      const [totRes, rowsRes] = await Promise.all([
        this.db.query<{ cnt: string }>(
          `SELECT COUNT(*) AS cnt FROM roadmap_items WHERE track = 'dsa_sde'`,
        ),
        this.db.query<{ student_id: string; cnt: string }>(
          `SELECT student_id, COUNT(*)::text AS cnt FROM student_roadmap_progress GROUP BY student_id`,
        ),
      ]);
      const totalItems = Math.max(1, Number(totRes.rows[0]?.cnt ?? 1));
      for (const r of rowsRes.rows) {
        const done = Number(r.cnt);
        const pct = Math.min(100, Math.round((done / totalItems) * 100));
        extraScores.set(r.student_id, {
          score: pct,
          progress: pct,
          label: `${done} tasks (${pct}%)`,
        });
      }
    } else if (category === 'leetcode') {
      for (const m of cohorts) {
        const total = m.latestEasy + m.latestMedium + m.latestHard;
        extraScores.set(m.studentId, {
          score: total,
          progress: Math.min(100, Math.round((total / 250) * 100)),
          label: `${total} solved`,
        });
      }
    } else if (category === 'github') {
      const res = await this.db.query<{
        student_id: string;
        public_repos: number;
        total_commits: number;
      }>(`SELECT student_id, public_repos, total_commits FROM github_stats`);
      for (const r of res.rows) {
        const score = Number(r.total_commits) + Number(r.public_repos) * 5;
        extraScores.set(r.student_id, {
          score,
          progress: Math.min(100, Math.round((score / 150) * 100)),
          label: `${r.total_commits} commits · ${r.public_repos} repos`,
        });
      }
    } else if (category === 'quizzes') {
      const res = await this.db.query<{
        student_id: string;
        attempts: string;
        avg_pct: string;
      }>(
        `SELECT student_id, COUNT(*)::text AS attempts,
                ROUND(AVG(CASE WHEN total_questions > 0 THEN (score::numeric / total_questions) * 100 ELSE 0 END))::text AS avg_pct
         FROM quiz_attempts
         WHERE submitted_at IS NOT NULL
         GROUP BY student_id`,
      );
      for (const r of res.rows) {
        const avg = Number(r.avg_pct ?? 0);
        const attempts = Number(r.attempts ?? 0);
        extraScores.set(r.student_id, {
          score: Math.round(avg * 10 + attempts * 15),
          progress: Math.min(100, avg),
          label: `${avg}% avg · ${attempts} quizzes`,
        });
      }
    } else if (category === 'hackathons') {
      const res = await this.db.query<{ student_id: string; pts: string; cnt: string }>(
        `SELECT student_id, SUM(pts)::text AS pts, COUNT(*)::text AS cnt
         FROM (
           SELECT student_id,
                  CASE WHEN result = 'winner' THEN 100 WHEN result = 'runner-up' THEN 60 ELSE 30 END AS pts
           FROM certificates
           WHERE status = 'approved'
           UNION ALL
           SELECT student_id, 40 AS pts
           FROM student_portfolio_items
           WHERE category = 'hackathon'
         ) h
         GROUP BY student_id`,
      );
      for (const r of res.rows) {
        const pts = Number(r.pts ?? 0);
        extraScores.set(r.student_id, {
          score: pts,
          progress: Math.min(100, Math.round((pts / 200) * 100)),
          label: `${r.cnt} hackathons (${pts} pts)`,
        });
      }
    } else if (category === 'projects') {
      const res = await this.db.query<{ student_id: string; cnt: string }>(
        `SELECT student_id, COUNT(*)::text AS cnt
         FROM (
           SELECT student_id FROM student_project_roadmap WHERE status = 'completed'
           UNION ALL
           SELECT student_id FROM student_portfolio_items WHERE category IN ('project', 'github_repo')
         ) p
         GROUP BY student_id`,
      );
      for (const r of res.rows) {
        const cnt = Number(r.cnt ?? 0);
        extraScores.set(r.student_id, {
          score: cnt * 50,
          progress: Math.min(100, cnt * 20),
          label: `${cnt} projects`,
        });
      }
    }

    const sorted = [...cohorts].sort((a, b) => {
      const sa = extraScores.get(a.studentId)?.score ?? 0;
      const sb = extraScores.get(b.studentId)?.score ?? 0;
      if (sb !== sa) return sb - sa;
      return b.allTimeScore - a.allTimeScore || a.usn.localeCompare(b.usn);
    });

    return sorted.map((m, idx) => {
      const entry = extraScores.get(m.studentId) ?? { score: 0, progress: 0, label: '0' };
      return {
        rank: idx + 1,
        studentId: m.studentId,
        fullName: m.fullName,
        usn: m.usn,
        branch: m.branch,
        year: m.year,
        section: m.section,
        batch: m.batch,
        score: entry.score,
        progress: entry.progress,
        metricLabel: entry.label,
        easy: m.latestEasy,
        medium: m.latestMedium,
        hard: m.latestHard,
        currentStreak: m.currentStreak,
        equippedCharacter: m.equippedCharacter,
      };
    });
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
