import { Controller, Get, Injectable, Module, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { AuthUser } from '../auth/auth.types';
import { CurrentUser, Roles } from '../auth/decorators/auth.decorators';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ExportsService } from '../common/services/exports.service';
import { DatabaseService } from '../database/database.service';
import { PLATFORM_CONFIG } from '../config/platform.config';

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly exportsService: ExportsService,
  ) {}

  async getFacultyAnalytics(actor: AuthUser, period: '30d' | 'all' = '30d') {
    const activeWindowDays = period === '30d' ? 30 : 3650;
    const { easy, medium, hard } = PLATFORM_CONFIG.scoring.leetcodePoints;
    const params: unknown[] = [activeWindowDays, easy, medium, hard];
    let scopeFilter = '';

    if (actor.role === 'faculty') {
      const facRes = await this.db.query<{ department_id: string }>(
        `SELECT department_id FROM faculty WHERE user_id = $1`,
        [actor.userId],
      );
      const deptId = facRes.rows[0]?.department_id;
      if (actor.hodFlag && deptId) {
        params.push(deptId);
        scopeFilter = `AND s.department_id = $${params.length}`;
      } else {
        // Ordinary faculty scoped to their own proctee cohorts
        params.push(actor.userId);
        scopeFilter = `AND s.proctor_id = $${params.length}`;
      }
    }

    const cohortRes = await this.db.query<{
      branch: string;
      year: number;
      section: string;
      batch: number;
      total_students: string;
      active_students: string;
      avg_points: string;
      avg_streak: string;
      approved_certificates: string;
      avg_xp: string;
    }>(
      `SELECT d.code AS branch, s.year, s.section, s.batch,
              COUNT(DISTINCT s.user_id) AS total_students,
              COUNT(DISTINCT s.user_id) FILTER (
                WHERE st.last_active_date >= (CURRENT_DATE - ($1::int * INTERVAL '1 day'))
              ) AS active_students,
              COALESCE(AVG(
                COALESCE(ls.easy_count, 0) * $2
                + COALESCE(ls.medium_count, 0) * $3
                + COALESCE(ls.hard_count, 0) * $4
                + COALESCE(sx.total_xp, 0)
              ), 0) AS avg_points,
              COALESCE(AVG(COALESCE(st.current_streak, 0)), 0) AS avg_streak,
              COUNT(c.id) FILTER (WHERE c.status = 'approved' AND c.submission_type = 'certificate') AS approved_certificates
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       LEFT JOIN streaks st ON st.student_id = s.user_id
       LEFT JOIN LATERAL (
         SELECT easy_count, medium_count, hard_count
         FROM leetcode_snapshots
         WHERE student_id = s.user_id
         ORDER BY snapshot_date DESC
         LIMIT 1
       ) ls ON TRUE
       LEFT JOIN certificates c ON c.student_id = s.user_id
       LEFT JOIN student_xp sx ON sx.student_id = s.user_id
       WHERE u.status = 'active' ${scopeFilter}
       GROUP BY d.code, s.year, s.section, s.batch
       ORDER BY avg_points ASC, branch ASC, s.year DESC, s.section ASC`,
      params,
    );

    return {
      period,
      cohorts: cohortRes.rows.map((r) => {
        const total = Number(r.total_students);
        const active = Number(r.active_students);
        return {
          branch: r.branch,
          year: r.year,
          section: r.section,
          batch: r.batch,
          totalStudents: total,
          activeStudents: active,
          activeSharePercent: total > 0 ? Math.round((active / total) * 100) : 0,
          averagePoints: Math.round(Number(r.avg_points) * 10) / 10,
          averageStreak: Math.round(Number(r.avg_streak) * 10) / 10,
          approvedCertificates: Number(r.approved_certificates),
        };
      }),
    };
  }

  async getFacultyCohortActivity(actor: AuthUser) {
    let scopeClause = '';
    const params: unknown[] = [];
    if (actor.role === 'faculty') {
      if (actor.hodFlag) {
        const deptRes = await this.db.query<{ department_id: string }>(
          `SELECT department_id FROM faculty WHERE user_id=$1`,
          [actor.userId],
        );
        if (deptRes.rows[0]) {
          params.push(deptRes.rows[0].department_id);
          scopeClause = `AND s.department_id=$${params.length}`;
        }
      } else {
        params.push(actor.userId);
        scopeClause = `AND s.proctor_id=$${params.length}`;
      }
    }

    const res = await this.db.query<{
      student_id: string;
      student_name: string;
      usn: string;
      branch: string;
      batch: number;
      activity: string;
      activity_date: string;
      points: number;
    }>(
      `WITH scoped_students AS (
        SELECT s.user_id,s.full_name,s.usn,d.code AS branch,s.batch
        FROM students s
        JOIN users u ON u.id=s.user_id
        JOIN departments d ON d.id=s.department_id
        WHERE u.status='active' ${scopeClause}
      ),
      activities AS (
        SELECT s.user_id AS student_id,s.full_name AS student_name,s.usn,s.branch,s.batch,
               'Uploaded certificate: ' || c.title AS activity,
               c.uploaded_at AS activity_date,
               COALESCE((SELECT SUM(amount) FROM coin_ledger cl
                         WHERE cl.student_id=s.user_id
                           AND cl.reason LIKE '%' || c.title || '%'),0)::int AS points
        FROM scoped_students s
        JOIN certificates c ON c.student_id=s.user_id
        UNION ALL
        SELECT s.user_id,s.full_name,s.usn,s.branch,s.batch,
               'Completed quiz: ' || q.subject,
               q.submitted_at,
               COALESCE(q.points_awarded,0)::int
        FROM scoped_students s
        JOIN quiz_attempts q ON q.student_id=s.user_id
        WHERE q.submitted_at IS NOT NULL
        UNION ALL
        SELECT s.user_id,s.full_name,s.usn,s.branch,s.batch,
               'Completed roadmap: ' || r.problem_title,
               p.completed_at,
               CASE r.difficulty
                 WHEN 'easy' THEN 10
                 WHEN 'medium' THEN 20
                 WHEN 'hard' THEN 30
                 ELSE 10
               END::int
        FROM scoped_students s
        JOIN student_roadmap_progress p ON p.student_id=s.user_id
        JOIN roadmap_items r ON r.id=p.roadmap_item_id
      )
      SELECT student_id,student_name,usn,branch,batch,activity,
             activity_date,
             points
      FROM activities
      ORDER BY activity_date DESC
      LIMIT 250`,
      params,
    );
    return res.rows.map((r) => ({
      studentId: r.student_id,
      studentName: r.student_name,
      usn: r.usn,
      branch: r.branch,
      batch: r.batch,
      activity: r.activity,
      activityDate: r.activity_date,
      pointsEarned: Number(r.points),
    }));
  }

  async getAdminOverview() {
    const { easy, medium, hard } = PLATFORM_CONFIG.scoring.leetcodePoints;

    const [countsRes, topRes, monthlyRes] = await Promise.all([
      this.db.query<{
        students: string;
        faculty: string;
        admins: string;
        blocked: string;
        pending_certs: string;
        approved_certs: string;
      }>(
        `SELECT
           (SELECT COUNT(*) FROM users WHERE role = 'student' AND status = 'active') AS students,
           (SELECT COUNT(*) FROM users WHERE role = 'faculty' AND status = 'active') AS faculty,
           (SELECT COUNT(*) FROM users WHERE role = 'admin' AND status = 'active') AS admins,
           (SELECT COUNT(*) FROM users WHERE status = 'blocked') AS blocked,
           (SELECT COUNT(*) FROM certificates WHERE status = 'pending') AS pending_certs,
           (SELECT COUNT(*) FROM certificates WHERE status = 'approved' AND submission_type = 'certificate') AS approved_certs`,
      ),
      this.db.query<{
        user_id: string;
        full_name: string;
        usn: string;
        branch: string;
        points: string;
        current_streak: number;
      }>(
        `SELECT s.user_id, s.full_name, s.usn, d.code AS branch,
                COALESCE(ls.easy_count * $1 + ls.medium_count * $2 + ls.hard_count * $3, 0) AS points,
                COALESCE(st.current_streak, 0) AS current_streak
         FROM students s
         JOIN users u ON u.id = s.user_id
         JOIN departments d ON d.id = s.department_id
         LEFT JOIN streaks st ON st.student_id = s.user_id
         LEFT JOIN LATERAL (
           SELECT easy_count, medium_count, hard_count
           FROM leetcode_snapshots
           WHERE student_id = s.user_id
           ORDER BY snapshot_date DESC LIMIT 1
         ) ls ON TRUE
         WHERE u.status = 'active'
         ORDER BY points DESC
         LIMIT 5`,
        [easy, medium, hard],
      ),
      this.db.query<{ month: string; snapshots: string }>(
        `SELECT TO_CHAR(snapshot_date, 'YYYY-MM') AS month, COUNT(*) AS snapshots
         FROM leetcode_snapshots
         GROUP BY month
         ORDER BY month DESC
         LIMIT 6`,
      ),
    ]);

    return {
      totals: {
        students: Number(countsRes.rows[0]?.students ?? 0),
        faculty: Number(countsRes.rows[0]?.faculty ?? 0),
        admins: Number(countsRes.rows[0]?.admins ?? 0),
        blocked: Number(countsRes.rows[0]?.blocked ?? 0),
        pendingCertificates: Number(countsRes.rows[0]?.pending_certs ?? 0),
        approvedCertificates: Number(countsRes.rows[0]?.approved_certs ?? 0),
      },
      topPerformers: topRes.rows.map((r) => ({
        studentId: r.user_id,
        fullName: r.full_name,
        usn: r.usn,
        branch: r.branch,
        points: Number(r.points),
        currentStreak: r.current_streak,
      })),
      monthlyActivity: monthlyRes.rows.map((r) => ({
        month: r.month,
        snapshots: Number(r.snapshots),
      })),
    };
  }

  async exportAccreditation(
    actor: AuthUser,
    academicYear: string,
    format: 'excel' | 'pdf',
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const params: unknown[] = [academicYear];
    let deptFilter = '';
    if (actor.role === 'faculty') {
      const facRes = await this.db.query<{ department_id: string }>(
        `SELECT department_id FROM faculty WHERE user_id = $1`,
        [actor.userId],
      );
      if (facRes.rows[0]) {
        params.push(facRes.rows[0].department_id);
        deptFilter = `AND s.department_id = $2`;
      }
    }

    const [summaryRes, batchRes] = await Promise.all([
      this.db.query<{
        category: string;
        level: string;
        approved_count: string;
        participating_students: string;
      }>(
        `SELECT c.category, c.level,
                COUNT(*) AS approved_count,
                COUNT(DISTINCT c.student_id) AS participating_students
         FROM certificates c
         JOIN students s ON s.user_id = c.student_id
         WHERE c.status = 'approved' AND c.submission_type = 'certificate'
           AND c.academic_year = $1 ${deptFilter}
         GROUP BY c.category, c.level
         ORDER BY c.category, c.level`,
        params,
      ),
      this.db.query<{
        branch: string;
        batch: number;
        total_students: string;
        total_solved: string;
      }>(
        `SELECT d.code AS branch, s.batch,
                COUNT(DISTINCT s.user_id) AS total_students,
                COALESCE(SUM(ls.easy_count + ls.medium_count + ls.hard_count), 0) AS total_solved
         FROM students s
         JOIN users u ON u.id = s.user_id
         JOIN departments d ON d.id = s.department_id
         LEFT JOIN LATERAL (
           SELECT easy_count, medium_count, hard_count
           FROM leetcode_snapshots
           WHERE student_id = s.user_id
           ORDER BY snapshot_date DESC LIMIT 1
         ) ls ON TRUE
         WHERE u.status = 'active'
         GROUP BY d.code, s.batch
         ORDER BY d.code, s.batch`,
      ),
    ]);

    if (format === 'excel') {
      const buffer = await this.exportsService.buildExcelBuffer(
        'NBA-NAAC Accreditation',
        [
          { header: 'Category', key: 'category', width: 18 },
          { header: 'Level', key: 'level', width: 18 },
          { header: 'Approved Certificates', key: 'approved_count', width: 22 },
          { header: 'Distinct Students', key: 'participating_students', width: 20 },
        ],
        summaryRes.rows.map((r) => ({
          category: r.category,
          level: r.level,
          approved_count: Number(r.approved_count),
          participating_students: Number(r.participating_students),
        })),
      );
      return {
        buffer,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `accreditation-${academicYear}.xlsx`,
      };
    }

    const buffer = await this.exportsService.buildPdfBuffer({
      title: `Accreditation Report (NBA / NAAC) — AY ${academicYear}`,
      sections: [
        {
          heading: 'Verified Achievements by Category & Level',
          lines:
            summaryRes.rows.length === 0
              ? ['No verified achievements recorded for this academic year.']
              : summaryRes.rows.map(
                  (r) =>
                    `• ${r.category} (${r.level}): ${r.approved_count} certificates across ${r.participating_students} students`,
                ),
        },
        {
          heading: 'Coding Activity Summary by Batch',
          lines: batchRes.rows.map(
            (b) =>
              `• Branch ${b.branch} · Batch ${b.batch}: ${b.total_students} students, ${b.total_solved} cumulative solved problems`,
          ),
        },
      ],
    });
    return {
      buffer,
      mimeType: 'application/pdf',
      filename: `accreditation-${academicYear}.pdf`,
    };
  }
}

@Controller('analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('faculty')
  @Roles('faculty', 'admin')
  facultyAnalytics(@CurrentUser() actor: AuthUser, @Query('period') period: '30d' | 'all' = '30d') {
    return this.analyticsService.getFacultyAnalytics(actor, period);
  }

  @Get('faculty/cohort-activity')
  @Roles('faculty', 'admin')
  facultyCohortActivity(@CurrentUser() actor: AuthUser) {
    return this.analyticsService.getFacultyCohortActivity(actor);
  }

  @Get('admin-overview')
  @Roles('admin')
  adminOverview() {
    return this.analyticsService.getAdminOverview();
  }

  @Get('accreditation-export')
  @Roles('faculty', 'admin')
  async exportAccreditation(
    @CurrentUser() actor: AuthUser,
    @Res() res: Response,
    @Query('academicYear') academicYear = '2026-27',
    @Query('format') format: 'excel' | 'pdf' = 'pdf',
  ) {
    const file = await this.analyticsService.exportAccreditation(actor, academicYear, format);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.send(file.buffer);
  }
}

@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsService, ExportsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
