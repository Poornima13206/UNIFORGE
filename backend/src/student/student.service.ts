import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { LeaderboardsService } from '../leaderboards/leaderboards.service';
import { toIstDateString } from '../streaks/streak.calculator';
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

export interface HeatmapDay {
  date: string;
  count: number;
  verifiedCount: number;
  manualCount: number;
  sources: string[];
}

function validateOptionalHttpUrl(raw: string | undefined, fieldLabel: string): string | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (!/^https?:\/\/.+/i.test(trimmed)) {
    throw new UnprocessableEntityException(`${fieldLabel} must start with http:// or https://`);
  }
  return trimmed;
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
      avatar_url: string;
      headline: string;
      skills: string[];
      interests: string[];
      github_url: string;
      linkedin_url: string;
      portfolio_url: string;
      profile_visibility: 'college' | 'connections' | 'private';
      portfolio_visibility: boolean;
      contact_visibility: boolean;
      cgpa: string | null;
      active_backlogs: number;
      cgpa_verified_at: string | null;
      active_backlogs_verified_at: string | null;
      cgpa_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      active_backlogs_verification_status: 'not_submitted' | 'pending' | 'verified' | 'rejected' | 'due';
      cgpa_submitted_at: string | null;
      active_backlogs_submitted_at: string | null;
      cgpa_verification_remark: string;
      active_backlogs_verification_remark: string;
    }>(
      `SELECT s.user_id, u.email, s.usn, s.full_name, d.code AS branch, d.name AS branch_name,
              s.year, s.current_semester, s.section, s.batch, f.full_name AS proctor_name,
              s.bio, s.hide_from_leaderboard,
              s.avatar_url, s.headline, s.skills, s.interests,
              s.github_url, s.linkedin_url, s.portfolio_url,
              s.profile_visibility, s.portfolio_visibility, s.contact_visibility
              ,
              s.cgpa, s.active_backlogs,
              s.cgpa_verified_at, s.active_backlogs_verified_at,
              s.cgpa_verification_status, s.active_backlogs_verification_status,
              s.cgpa_submitted_at, s.active_backlogs_submitted_at,
              s.cgpa_verification_remark, s.active_backlogs_verification_remark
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
        this.db.query<{
          public_repos: number;
          total_commits: number;
          languages: unknown;
          avatar_url: string;
          profile_bio: string;
          repositories: unknown;
          recent_activity: unknown;
          last_synced_at: string | null;
        }>(
          `SELECT public_repos, total_commits, languages, avatar_url, profile_bio, repositories, recent_activity, last_synced_at
           FROM github_stats WHERE student_id = $1`,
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
      collegeName: PLATFORM_CONFIG.collegeName,
      branch: row.branch,
      branchName: row.branch_name,
      year: row.year,
      currentSemester: row.current_semester,
      section: row.section,
      batch: row.batch,
      proctorName: row.proctor_name,
      bio: row.bio,
      hideFromLeaderboard: row.hide_from_leaderboard,
      avatarUrl: row.avatar_url || '',
      headline: row.headline || '',
      skills: Array.isArray(row.skills) ? row.skills : [],
      interests: Array.isArray(row.interests) ? row.interests : [],
      githubUrl: row.github_url || '',
      linkedinUrl: row.linkedin_url || '',
      portfolioUrl: row.portfolio_url || '',
      profileVisibility: row.profile_visibility || 'college',
      portfolioVisibility: row.portfolio_visibility ?? true,
      contactVisibility: row.contact_visibility ?? false,
      cgpa: row.cgpa ? Number(row.cgpa) : null,
      activeBacklogs: row.active_backlogs ?? 0,
      cgpaVerifiedAt: row.cgpa_verified_at,
      activeBacklogsVerifiedAt: row.active_backlogs_verified_at,
      cgpaVerificationStatus: row.cgpa_verification_status,
      activeBacklogsVerificationStatus: row.active_backlogs_verification_status,
      cgpaSubmittedAt: row.cgpa_submitted_at,
      activeBacklogsSubmittedAt: row.active_backlogs_submitted_at,
      cgpaVerificationRemark: row.cgpa_verification_remark,
      activeBacklogsVerificationRemark: row.active_backlogs_verification_remark,
      streak: {
        ...streak,
        milestones: PLATFORM_CONFIG.streakMilestones.map((days) => ({
          days,
          achieved: streak.longestStreak >= days || streak.currentStreak >= days,
        })),
      },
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
              connected: Boolean(github.verified_at || github.oauth_connected),
              oauthConnected: github.oauth_connected,
              verifiedAt: github.verified_at,
              lastSyncedAt: github.last_synced_at,
            }
          : null,
      },
    };
  }

  async updateOwnProfile(studentId: string, dto: UpdateStudentProfileDto): Promise<void> {
    const githubUrl = validateOptionalHttpUrl(dto.githubUrl, 'GitHub URL');
    const linkedinUrl = validateOptionalHttpUrl(dto.linkedinUrl, 'LinkedIn URL');
    const portfolioUrl = validateOptionalHttpUrl(dto.portfolioUrl, 'Portfolio URL');
    const avatarUrl = validateOptionalHttpUrl(dto.avatarUrl, 'Avatar URL');

    const skillsJson = dto.skills
      ? JSON.stringify(
          Array.from(new Set(dto.skills.map((s) => s.trim()).filter(Boolean))).slice(0, 30),
        )
      : null;
    const interestsJson = dto.interests
      ? JSON.stringify(
          Array.from(new Set(dto.interests.map((s) => s.trim()).filter(Boolean))).slice(0, 30),
        )
      : null;

    const res = await this.db.query(
      `UPDATE students
       SET full_name = COALESCE($1, full_name),
           bio = COALESCE($2, bio),
           hide_from_leaderboard = COALESCE($3, hide_from_leaderboard),
           headline = COALESCE($4, headline),
           avatar_url = COALESCE($5, avatar_url),
           skills = COALESCE($6::jsonb, skills),
           interests = COALESCE($7::jsonb, interests),
           github_url = COALESCE($8, github_url),
           linkedin_url = COALESCE($9, linkedin_url),
           portfolio_url = COALESCE($10, portfolio_url),
           profile_visibility = COALESCE($11, profile_visibility),
           portfolio_visibility = COALESCE($12, portfolio_visibility),
           contact_visibility = COALESCE($13, contact_visibility),
           updated_at = NOW()
       WHERE user_id = $14
       RETURNING user_id`,
      [
        dto.fullName?.trim() ?? null,
        dto.bio !== undefined ? dto.bio.trim() : null,
        dto.hideFromLeaderboard !== undefined ? dto.hideFromLeaderboard : null,
        dto.headline !== undefined ? dto.headline.trim() : null,
        avatarUrl,
        skillsJson,
        interestsJson,
        githubUrl,
        linkedinUrl,
        portfolioUrl,
        dto.profileVisibility ?? null,
        dto.portfolioVisibility !== undefined ? dto.portfolioVisibility : null,
        dto.contactVisibility !== undefined ? dto.contactVisibility : null,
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
      headline: string;
      avatar_url: string;
      skills: string[];
      github_url: string;
      linkedin_url: string;
      portfolio_url: string;
      profile_visibility: string;
      hide_from_leaderboard: boolean;
      current_streak: number | null;
      longest_streak: number | null;
    }>(
      `SELECT s.user_id, s.usn, s.full_name, d.code AS branch, d.name AS branch_name,
              s.year, s.current_semester, s.section, s.batch, s.bio,
              s.headline, s.avatar_url, s.skills, s.github_url, s.linkedin_url, s.portfolio_url,
              s.profile_visibility, s.hide_from_leaderboard,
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
      headline: row.headline || '',
      avatarUrl: row.avatar_url || '',
      skills: Array.isArray(row.skills) ? row.skills : [],
      githubUrl: row.github_url || '',
      linkedinUrl: row.linkedin_url || '',
      portfolioUrl: row.portfolio_url || '',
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

  async getStatsByRange(studentId: string, range: '7d' | '30d' | '90d' | 'all' = '30d') {
    const userCheck = await this.db.query(
      `SELECT s.user_id FROM students s JOIN users u ON u.id = s.user_id WHERE s.user_id = $1 AND u.status = 'active'`,
      [studentId],
    );
    if (userCheck.rows.length === 0) {
      throw new NotFoundException('Student not found');
    }

    const daysBack = range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : null;
    const params: unknown[] = [studentId];
    let dateFilter = '';
    if (daysBack !== null) {
      params.push(daysBack);
      dateFilter = `AND snapshot_date >= (CURRENT_DATE - ($2::int * INTERVAL '1 day'))`;
    }

    const [filteredSnapRes, yearSnapRes, accRes, roadmapRes, quizRes, ghRes, streakRes] =
      await Promise.all([
        this.db.query<{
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
        ),
        this.db.query<{
          snapshot_date: string;
          easy_count: number;
          medium_count: number;
          hard_count: number;
          source: 'synced' | 'manual';
        }>(
          `SELECT TO_CHAR(snapshot_date, 'YYYY-MM-DD') AS snapshot_date,
                easy_count, medium_count, hard_count, source
         FROM leetcode_snapshots
         WHERE student_id = $1
         ORDER BY snapshot_date ASC`,
          [studentId],
        ),
        this.db.query<{ last_synced_at: string | null }>(
          `SELECT last_synced_at FROM external_accounts WHERE student_id = $1 AND platform = 'leetcode'`,
          [studentId],
        ),
        this.db.query<{ day_ist: string; cnt: string }>(
          `SELECT TO_CHAR(completed_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day_ist,
                COUNT(*) AS cnt
         FROM student_roadmap_progress
         WHERE student_id = $1 AND completed_at >= NOW() - INTERVAL '365 days'
         GROUP BY day_ist`,
          [studentId],
        ),
        this.db.query<{ day_ist: string; cnt: string }>(
          `SELECT TO_CHAR(submitted_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day_ist,
                COUNT(*) AS cnt
         FROM quiz_attempts
         WHERE student_id = $1 AND submitted_at IS NOT NULL AND submitted_at >= NOW() - INTERVAL '365 days'
         GROUP BY day_ist`,
          [studentId],
        ),
        this.db.query<{ recent_activity: Array<{ date: string; count: number }> }>(
          `SELECT recent_activity FROM github_stats WHERE student_id = $1`,
          [studentId],
        ),
        this.db.query<{ current_streak: number; longest_streak: number }>(
          `SELECT current_streak, longest_streak FROM streaks WHERE student_id = $1`,
          [studentId],
        ),
      ]);

    const series: DailyActivityPoint[] = [];
    let prevTotal: number | null = null;
    for (const row of filteredSnapRes.rows) {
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

    // Build genuine 365-day activity map in IST without generating fake data
    const dayMap = new Map<
      string,
      { verifiedCount: number; manualCount: number; sources: Set<string> }
    >();
    const addDayActivity = (
      dateStr: string,
      amount: number,
      verified: boolean,
      sourceLabel: string,
    ) => {
      if (!dateStr || amount <= 0) return;
      const cur = dayMap.get(dateStr) ?? {
        verifiedCount: 0,
        manualCount: 0,
        sources: new Set<string>(),
      };
      if (verified) cur.verifiedCount += amount;
      else cur.manualCount += amount;
      cur.sources.add(sourceLabel);
      dayMap.set(dateStr, cur);
    };

    let yearPrevTotal: number | null = null;
    for (const s of yearSnapRes.rows) {
      const total = s.easy_count + s.medium_count + s.hard_count;
      const delta =
        yearPrevTotal === null ? (total > 0 ? 1 : 0) : Math.max(0, total - yearPrevTotal);
      yearPrevTotal = total;
      if (delta > 0) {
        addDayActivity(
          s.snapshot_date,
          delta,
          s.source === 'synced',
          s.source === 'synced' ? 'LeetCode (Verified)' : 'LeetCode (Manual)',
        );
      }
    }

    for (const r of roadmapRes.rows) {
      addDayActivity(r.day_ist, Number(r.cnt), true, 'DSA Roadmap');
    }
    for (const q of quizRes.rows) {
      addDayActivity(q.day_ist, Number(q.cnt), true, 'Quiz');
    }
    const ghActivity = ghRes.rows[0]?.recent_activity ?? [];
    if (Array.isArray(ghActivity)) {
      for (const item of ghActivity) {
        if (item?.date && Number(item.count) > 0) {
          addDayActivity(item.date, Number(item.count), true, 'GitHub');
        }
      }
    }

    const todayIst = toIstDateString(new Date());
    const [ty, tm, td] = todayIst.split('-').map(Number);
    const todayUtc = Date.UTC(ty, tm - 1, td);
    const heatmap: HeatmapDay[] = [];
    let totalActiveDays = 0;
    let verifiedActivityDays = 0;
    let manualActivityDays = 0;

    for (let offset = 364; offset >= 0; offset--) {
      const d = new Date(todayUtc - offset * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const entry = dayMap.get(d);
      const verifiedCount = entry?.verifiedCount ?? 0;
      const manualCount = entry?.manualCount ?? 0;
      const count = verifiedCount + manualCount;
      if (count > 0) {
        totalActiveDays += 1;
        if (verifiedCount > 0) verifiedActivityDays += 1;
        else manualActivityDays += 1;
      }
      heatmap.push({
        date: d,
        count,
        verifiedCount,
        manualCount,
        sources: entry ? Array.from(entry.sources) : [],
      });
    }

    const latestYear = yearSnapRes.rows[yearSnapRes.rows.length - 1];
    const totalProblemsSolved = latestYear
      ? latestYear.easy_count + latestYear.medium_count + latestYear.hard_count
      : 0;
    const currentStreak = streakRes.rows[0]?.current_streak ?? 0;
    const longestStreak = streakRes.rows[0]?.longest_streak ?? 0;

    return {
      range,
      lastUpdated: accRes.rows[0]?.last_synced_at ?? null,
      latest: series.length > 0 ? series[series.length - 1] : null,
      daily: series,
      monthly: Array.from(monthlyMap.values()),
      heatmap,
      totalActiveDays,
      verifiedActivityDays,
      manualActivityDays,
      totalProblemsSolved,
      currentStreak,
      longestStreak,
      milestones: PLATFORM_CONFIG.streakMilestones.map((days) => ({
        days,
        achieved: longestStreak >= days || currentStreak >= days,
      })),
    };
  }

  async getDashboardSummary(studentId: string) {
    const [
      weeklySnapRes,
      weeklyRoadmapRes,
      weeklyQuizRes,
      roadmapProgressRes,
      recentCertsRes,
      recentBadgesRes,
      contestsRes,
      quizzesRes,
      notificationsRes,
    ] = await Promise.all([
      this.db.query<{ easy_count: number; medium_count: number; hard_count: number }>(
        `SELECT easy_count, medium_count, hard_count
         FROM leetcode_snapshots
         WHERE student_id = $1 AND snapshot_date >= CURRENT_DATE - INTERVAL '7 days'
         ORDER BY snapshot_date ASC`,
        [studentId],
      ),
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM student_roadmap_progress
         WHERE student_id = $1 AND completed_at >= NOW() - INTERVAL '7 days'`,
        [studentId],
      ),
      this.db.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM quiz_attempts
         WHERE student_id = $1 AND submitted_at IS NOT NULL AND submitted_at >= NOW() - INTERVAL '7 days'`,
        [studentId],
      ),
      this.db.query<{ total: string; completed: string }>(
        `SELECT
           (SELECT COUNT(*) FROM roadmap_items WHERE track = 'dsa_sde') AS total,
           (SELECT COUNT(*) FROM student_roadmap_progress WHERE student_id = $1) AS completed`,
        [studentId],
      ),
      this.db.query<{
        id: string;
        title: string;
        category: string;
        level: string;
        issue_date: string;
      }>(
        `SELECT id, title, category, level, TO_CHAR(issue_date, 'YYYY-MM-DD') AS issue_date
         FROM certificates
         WHERE student_id = $1 AND status = 'approved' AND submission_type = 'certificate'
         ORDER BY review_time DESC NULLS LAST, uploaded_at DESC
         LIMIT 3`,
        [studentId],
      ),
      this.db.query<{ code: string; name: string; awarded_at: string }>(
        `SELECT b.code, b.name, sb.awarded_at
         FROM student_badges sb
         JOIN badges b ON b.id = sb.badge_id
         WHERE sb.student_id = $1
         ORDER BY sb.awarded_at DESC
         LIMIT 3`,
        [studentId],
      ),
      this.db.query<{ id: string; title: string; starts_at: string; ends_at: string }>(
        `SELECT id, title, starts_at, ends_at
         FROM contests
         WHERE ends_at >= NOW()
         ORDER BY starts_at ASC
         LIMIT 3`,
      ),
      this.db.query<{
        id: string;
        subject: string;
        score: number;
        total_questions: number;
        submitted_at: string;
      }>(
        `SELECT id, subject, score, total_questions, submitted_at
         FROM quiz_attempts
         WHERE student_id = $1 AND submitted_at IS NOT NULL
         ORDER BY submitted_at DESC
         LIMIT 3`,
        [studentId],
      ),
      this.db.query<{
        id: string;
        type: string;
        title: string;
        is_read: boolean;
        created_at: string;
      }>(
        `SELECT id, type, title, is_read, created_at
         FROM notifications
         WHERE recipient_id = $1
         ORDER BY created_at DESC
         LIMIT 4`,
        [studentId],
      ),
    ]);

    const firstSnap = weeklySnapRes.rows[0];
    const lastSnap = weeklySnapRes.rows[weeklySnapRes.rows.length - 1];
    const weeklySolvedDelta =
      firstSnap && lastSnap
        ? Math.max(
            0,
            lastSnap.easy_count +
              lastSnap.medium_count +
              lastSnap.hard_count -
              (firstSnap.easy_count + firstSnap.medium_count + firstSnap.hard_count),
          )
        : 0;

    const totalRoadmap = Number(roadmapProgressRes.rows[0]?.total ?? 0);
    const completedRoadmap = Number(roadmapProgressRes.rows[0]?.completed ?? 0);

    return {
      weeklyProgress: {
        problemsSolvedDelta: weeklySolvedDelta,
        roadmapItemsCompleted: Number(weeklyRoadmapRes.rows[0]?.cnt ?? 0),
        quizzesCompleted: Number(weeklyQuizRes.rows[0]?.cnt ?? 0),
      },
      roadmapCompletion: {
        totalCount: totalRoadmap,
        completedCount: completedRoadmap,
        percentage: totalRoadmap > 0 ? Math.round((completedRoadmap / totalRoadmap) * 100) : 0,
      },
      recentAchievements: {
        certificates: recentCertsRes.rows,
        badges: recentBadgesRes.rows,
      },
      upcomingContests: contestsRes.rows,
      recentQuizResults: quizzesRes.rows,
      recentNotifications: notificationsRes.rows,
    };
  }
}
