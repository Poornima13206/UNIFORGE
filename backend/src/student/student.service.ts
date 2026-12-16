import { Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { LeaderboardsService } from '../leaderboards/leaderboards.service';
import { StreaksService } from '../streaks/streaks.service';
import { SyncService } from '../sync/sync.service';
import { UpdateStudentProfileDto } from './dto/student.dto';

export interface DailyActivityPoint {
  date: string;
  easy: number;
  medium: number;
  hard: number;
  total: number;
  gainedToday: number;
  source: 'synced' | 'manual';
}

@Injectable()
export class StudentService {
  constructor(
    private readonly db: DatabaseService,
    private readonly streaksService: StreaksService,
    private readonly leaderboardsService: LeaderboardsService,
    private readonly syncService: SyncService,
  ) {}

  async getOwnProfile(studentId: string) {
    const res = await this.db.query<{
      user_id: string;
      email: string;
      usn: string;
      full_name: string;
      branch: string;
      branch_name: string;
      year: number;
      current_semester: number;
      section: string;
      batch: number;
      proctor_name: string | null;
      bio: string;
      hide_from_leaderboard: boolean;
    }>(
      `SELECT s.user_id, u.email, s.usn, s.full_name, d.code AS branch, d.name AS branch_name,
              s.year, s.current_semester, s.section, s.batch, f.full_name AS proctor_name,
              s.bio, s.hide_from_leaderboard
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       LEFT JOIN faculty f ON f.user_id = s.proctor_id
       WHERE s.user_id = $1`,
      [studentId],
    );

    const row = res.rows[0];
    if (!row) {
      throw new NotFoundException('Student profile not found');
    }

    const accountsRes = await this.db.query<{
      platform: 'leetcode' | 'github';
      username: string;
      external_user_id: string | null;
      verification_code: string | null;
      verified_at: string | null;
      last_synced_at: string | null;
      oauth_connected: boolean;
    }>(
      `SELECT platform, username, external_user_id, verification_code, verified_at, last_synced_at, oauth_connected
       FROM external_accounts
       WHERE student_id = $1`,
      [studentId],
    );

    const [streak, rank, latestSnapshot, certsRes, equippedCharRes, xpRes, githubRes] =
      await Promise.all([
        this.streaksService.getMyStreak(studentId),
        this.leaderboardsService.getOwnRank(studentId),
        this.syncService.getLatestSnapshot(studentId),
        this.db.query<{
          id: string;
          title: string;
          category: string;
          level: string;
          result: string;
          issue_date: string;
          academic_year: string;
        }>(
          `SELECT id, title, category, level, result, TO_CHAR(issue_date, 'YYYY-MM-DD') AS issue_date, academic_year
           FROM certificates
           WHERE student_id = $1 AND status = 'approved' AND submission_type = 'certificate'
           ORDER BY issue_date DESC`,
          [studentId],
        ),
        this.db.query<{ name: string; rarity: string; asset_key: string; is_placeholder: boolean }>(
          `SELECT ch.name, ch.rarity, ch.asset_key, ch.is_placeholder
           FROM student_characters sc
           JOIN characters ch ON ch.id = sc.character_id
           WHERE sc.student_id = $1 AND sc.is_equipped = TRUE
           LIMIT 1`,
          [studentId],
        ),
        this.db.query<{ total_xp: number; level: number }>(
          `SELECT total_xp, level FROM student_xp WHERE student_id = $1`,
          [studentId],
        ),
        this.db.query<{ public_repos: number; total_commits: number; languages: unknown }>(
          `SELECT public_repos, total_commits, languages FROM github_stats WHERE student_id = $1`,
          [studentId],
        ),
      ]);

    const leetcode = accountsRes.rows.find((a) => a.platform === 'leetcode');
    const github = accountsRes.rows.find((a) => a.platform === 'github');

    return {
      id: row.user_id,
      email: row.email,
      usn: row.usn,
      fullName: row.full_name,
      branch: row.branch,
      branchName: row.branch_name,
      year: row.year,
      currentSemester: row.current_semester,
      section: row.section,
      batch: row.batch,
      proctorName: row.proctor_name,
      bio: row.bio,
      hideFromLeaderboard: row.hide_from_leaderboard,
      streak,
      rank,
      latestStats: latestSnapshot,
      xp: xpRes.rows[0]
        ? { totalXp: xpRes.rows[0].total_xp, level: xpRes.rows[0].level }
        : { totalXp: 0, level: 1 },
      equippedCharacter: equippedCharRes.rows[0] ?? null,
      githubStats: githubRes.rows[0] ?? null,
      approvedCertificates: certsRes.rows.map((c) => ({
        id: c.id,
        title: c.title,
        category: c.category,
        level: c.level,
        result: c.result,
        issueDate: c.issue_date,
        academicYear: c.academic_year,
      })),
      accounts: {
        leetcode: leetcode
          ? {
              username: leetcode.username,
              verified: Boolean(leetcode.verified_at),
              verificationCode: leetcode.verified_at ? null : leetcode.verification_code,
              verifiedAt: leetcode.verified_at,
              lastSyncedAt: leetcode.last_synced_at,
            }
          : null,
        github: github
          ? {
              username: github.username,
              accountId: github.external_user_id,
              connected: github.oauth_connected,
              verifiedAt: github.verified_at,
            }
          : null,
      },
    };
  }

  async updateOwnProfile(studentId: string, dto: UpdateStudentProfileDto): Promise<void> {
    const res = await this.db.query(
      `UPDATE students
       SET full_name = COALESCE($1, full_name),
           bio = COALESCE($2, bio),
           hide_from_leaderboard = COALESCE($3, hide_from_leaderboard),
           updated_at = NOW()
       WHERE user_id = $4
       RETURNING user_id`,
      [
        dto.fullName?.trim() ?? null,
        dto.bio !== undefined ? dto.bio.trim() : null,
        dto.hideFromLeaderboard !== undefined ? dto.hideFromLeaderboard : null,
        studentId,
      ],
    );

    if (res.rows.length === 0) {
      throw new NotFoundException('Student profile not found');
    }

    if (dto.hideFromLeaderboard !== undefined) {
      await this.leaderboardsService.recomputeAllLeaderboards();
    }
  }

  async getPublicProfile(targetStudentId: string, viewerUserId: string) {
    const res = await this.db.query<{
      user_id: string;
      usn: string;
      full_name: string;
      branch: string;
      branch_name: string;
      year: number;
      current_semester: number;
      section: string;
      batch: number;
      bio: string;
      hide_from_leaderboard: boolean;
      current_streak: number | null;
      longest_streak: number | null;
    }>(
      `SELECT s.user_id, s.usn, s.full_name, d.code AS branch, d.name AS branch_name,
              s.year, s.current_semester, s.section, s.batch, s.bio, s.hide_from_leaderboard,
              st.current_streak, st.longest_streak
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       LEFT JOIN streaks st ON st.student_id = s.user_id
       WHERE s.user_id = $1 AND u.status = 'active'`,
      [targetStudentId],
    );

    const row = res.rows[0];
    if (!row) {
      throw new NotFoundException('Student not found');
    }

    const accountsRes = await this.db.query<{
      platform: 'leetcode' | 'github';
      username: string;
      verified_at: string | null;
      last_synced_at: string | null;
    }>(
      `SELECT platform, username, verified_at, last_synced_at
       FROM external_accounts
       WHERE student_id = $1 AND verified_at IS NOT NULL`,
      [targetStudentId],
    );

    const latestStats = await this.syncService.getLatestSnapshot(targetStudentId);
    const approvedCertsRes = await this.db.query<{
      id: string;
      title: string;
      category: string;
      level: string;
      result: string;
      issue_date: string;
      academic_year: string;
    }>(
      `SELECT id, title, category, level, result, TO_CHAR(issue_date, 'YYYY-MM-DD') AS issue_date, academic_year
       FROM certificates
       WHERE student_id = $1 AND status = 'approved' AND submission_type = 'certificate'
       ORDER BY issue_date DESC`,
      [targetStudentId],
    );
    const isSelf = targetStudentId === viewerUserId;
    const rank =
      isSelf || !row.hide_from_leaderboard
        ? await this.leaderboardsService.getOwnRank(targetStudentId)
        : null;

    const leetcode = accountsRes.rows.find((a) => a.platform === 'leetcode');
    const github = accountsRes.rows.find((a) => a.platform === 'github');

    return {
      id: row.user_id,
      usn: row.usn,
      fullName: row.full_name,
      branch: row.branch,
      branchName: row.branch_name,
      year: row.year,
      currentSemester: row.current_semester,
      section: row.section,
      batch: row.batch,
      bio: row.bio,
      streak: {
        currentStreak: row.current_streak ?? 0,
        longestStreak: row.longest_streak ?? 0,
      },
      rank: rank
        ? {
            collegeRank: rank.collegeRank,
            branchRank: rank.branchRank,
            allTimePoints: rank.allTimePoints,
          }
        : null,
      latestStats,
      approvedCertificates: approvedCertsRes.rows.map((c) => ({
        id: c.id,
        title: c.title,
        category: c.category,
        level: c.level,
        result: c.result,
        issueDate: c.issue_date,
        academicYear: c.academic_year,
      })),
      accounts: {
        leetcode: leetcode
          ? { username: leetcode.username, lastSyncedAt: leetcode.last_synced_at }
          : null,
        github: github ? { username: github.username } : null,
      },
    };
  }

  async getStatsByRange(studentId: string, range: '7d' | '30d' | 'all' = '30d') {
    const userCheck = await this.db.query(
      `SELECT s.user_id FROM students s JOIN users u ON u.id = s.user_id WHERE s.user_id = $1 AND u.status = 'active'`,
      [studentId],
    );
    if (userCheck.rows.length === 0) {
      throw new NotFoundException('Student not found');
    }

    const daysBack = range === '7d' ? 7 : range === '30d' ? 30 : null;
    const params: unknown[] = [studentId];
    let dateFilter = '';
    if (daysBack !== null) {
      params.push(daysBack);
      dateFilter = `AND snapshot_date >= (CURRENT_DATE - ($2::int * INTERVAL '1 day'))`;
    }

    const res = await this.db.query<{
      snapshot_date: string;
      easy_count: number;
      medium_count: number;
      hard_count: number;
      source: 'synced' | 'manual';
    }>(
      `SELECT TO_CHAR(snapshot_date, 'YYYY-MM-DD') AS snapshot_date,
              easy_count, medium_count, hard_count, source
       FROM leetcode_snapshots
       WHERE student_id = $1 ${dateFilter}
       ORDER BY snapshot_date ASC`,
      params,
    );

    const accRes = await this.db.query<{ last_synced_at: string | null }>(
      `SELECT last_synced_at FROM external_accounts WHERE student_id = $1 AND platform = 'leetcode'`,
      [studentId],
    );

    const series: DailyActivityPoint[] = [];
    let prevTotal: number | null = null;

    for (const row of res.rows) {
      const total = row.easy_count + row.medium_count + row.hard_count;
      const gainedToday = prevTotal === null ? 0 : Math.max(0, total - prevTotal);
      prevTotal = total;

      series.push({
        date: row.snapshot_date,
        easy: row.easy_count,
        medium: row.medium_count,
        hard: row.hard_count,
        total,
        gainedToday,
        source: row.source,
      });
    }

    const monthlyMap = new Map<string, { month: string; solvedDelta: number }>();
    for (const point of series) {
      const month = point.date.slice(0, 7);
      const entry = monthlyMap.get(month) ?? { month, solvedDelta: 0 };
      entry.solvedDelta += point.gainedToday;
      monthlyMap.set(month, entry);
    }

    const latest = series.length > 0 ? series[series.length - 1] : null;

    return {
      range,
      lastUpdated: accRes.rows[0]?.last_synced_at ?? null,
      latest,
      daily: series,
      monthly: Array.from(monthlyMap.values()),
    };
  }
}
