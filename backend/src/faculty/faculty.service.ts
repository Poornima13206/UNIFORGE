import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { calculatePoints } from '../leaderboards/leaderboard.scoring';
import { NotificationsService } from '../notifications/notifications.service';
import { toIstDateString } from '../streaks/streak.calculator';

export class NotifyProcteesDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  title!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  body!: string;
}

export function daysBetweenIstDates(olderIstDate: string, newerIstDate: string): number {
  const [y1, m1, d1] = olderIstDate.split('-').map(Number);
  const [y2, m2, d2] = newerIstDate.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((t2 - t1) / (24 * 60 * 60 * 1000));
}

@Injectable()
export class FacultyService {
  constructor(
    private readonly db: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

  async getDashboard(facultyId: string) {
    const facRes = await this.db.query<{
      user_id: string;
      full_name: string;
      designation: string;
      hod_flag: boolean;
      department_code: string;
      department_name: string;
    }>(
      `SELECT f.user_id, f.full_name, f.designation, f.hod_flag, d.code AS department_code, d.name AS department_name
       FROM faculty f
       JOIN departments d ON d.id = f.department_id
       WHERE f.user_id = $1`,
      [facultyId],
    );
    const faculty = facRes.rows[0];
    if (!faculty) {
      throw new NotFoundException('Faculty profile not found');
    }

    const procteesRes = await this.db.query<{
      user_id: string;
      usn: string;
      full_name: string;
      branch: string;
      year: number;
      current_semester: number;
      section: string;
      current_streak: number | null;
      last_active_date: string | null;
      easy_count: number | null;
      medium_count: number | null;
      hard_count: number | null;
      pending_certs: string;
      approved_certs: string;
    }>(
      `SELECT s.user_id, s.usn, s.full_name, d.code AS branch, s.year, s.current_semester, s.section,
              st.current_streak, TO_CHAR(st.last_active_date, 'YYYY-MM-DD') AS last_active_date,
              ls.easy_count, ls.medium_count, ls.hard_count,
              COUNT(c.id) FILTER (WHERE c.status = 'pending') AS pending_certs,
              COUNT(c.id) FILTER (WHERE c.status = 'approved') AS approved_certs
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
       WHERE s.proctor_id = $1 AND u.status = 'active'
       GROUP BY s.user_id, s.usn, s.full_name, d.code, s.year, s.current_semester, s.section,
                st.current_streak, st.last_active_date, ls.easy_count, ls.medium_count, ls.hard_count
       ORDER BY s.usn ASC`,
      [facultyId],
    );

    const queueRes = await this.db.query<{ pending_count: string }>(
      `SELECT COUNT(*) AS pending_count FROM certificates WHERE reviewer_id = $1 AND status = 'pending'`,
      [facultyId],
    );
    await this.db.query(
      `INSERT INTO academic_verification_requests (
        student_id, proctor_id, cgpa, active_backlogs, status, submitted_at
      )
      SELECT s.user_id, s.proctor_id, s.cgpa, s.active_backlogs, 'pending', NOW()
      FROM students s
      WHERE s.proctor_id = $1
        AND s.cgpa IS NOT NULL
        AND (
          s.cgpa_verification_status = 'pending'
          OR s.active_backlogs_verification_status = 'pending'
        )
        AND NOT EXISTS (
          SELECT 1 FROM academic_verification_requests r
          WHERE r.student_id = s.user_id AND r.status = 'pending'
        )`,
      [facultyId],
    );
    const academicQueueRes = await this.db.query<{ pending_count: string }>(
      `SELECT COUNT(*) AS pending_count
       FROM academic_verification_requests r
       JOIN students s ON s.user_id = r.student_id
       WHERE r.status = 'pending'
         AND r.proctor_id = $1
         AND s.proctor_id = $1`,
      [facultyId],
    );

    const alertsRes = await this.db.query<{
      id: string;
      title: string;
      body: string;
      reference_id: string | null;
      is_read: boolean;
      created_at: string;
    }>(
      `SELECT id, title, body, reference_id, is_read, created_at
       FROM notifications
       WHERE recipient_id = $1 AND type = 'proctor_alert'
       ORDER BY created_at DESC
       LIMIT 30`,
      [facultyId],
    );

    return {
      faculty: {
        userId: faculty.user_id,
        fullName: faculty.full_name,
        designation: faculty.designation,
        hodFlag: faculty.hod_flag,
        departmentCode: faculty.department_code,
        departmentName: faculty.department_name,
      },
      pendingReviewCount: Number(queueRes.rows[0]?.pending_count ?? 0),
      pendingAcademicReviewCount: Number(academicQueueRes.rows[0]?.pending_count ?? 0),
      proctees: procteesRes.rows.map((p) => ({
        userId: p.user_id,
        usn: p.usn,
        fullName: p.full_name,
        branch: p.branch,
        year: p.year,
        currentSemester: p.current_semester,
        section: p.section,
        currentStreak: p.current_streak ?? 0,
        lastActiveDate: p.last_active_date,
        points: calculatePoints({
          easy: p.easy_count ?? 0,
          medium: p.medium_count ?? 0,
          hard: p.hard_count ?? 0,
        }),
        pendingCertificates: Number(p.pending_certs),
        approvedCertificates: Number(p.approved_certs),
      })),
      alerts: alertsRes.rows,
    };
  }

  async notifyProctees(facultyId: string, dto: NotifyProcteesDto): Promise<{ sent: number }> {
    const res = await this.db.query<{ user_id: string }>(
      `SELECT s.user_id
       FROM students s
       JOIN users u ON u.id = s.user_id
       WHERE s.proctor_id = $1 AND u.status = 'active'`,
      [facultyId],
    );
    if (res.rows.length === 0) {
      throw new UnprocessableEntityException('You do not have any assigned proctees to notify');
    }

    await this.notifications.createMany(
      res.rows.map((r) => r.user_id),
      {
        type: 'proctee_message',
        title: dto.title.trim(),
        body: dto.body.trim(),
      },
    );

    return { sent: res.rows.length };
  }

  async runInactivityAlerts(now = new Date()): Promise<number> {
    const todayIst = toIstDateString(now);
    const thresholdDays = PLATFORM_CONFIG.alerts.inactivityWeeks * 7;

    const res = await this.db.query<{
      student_id: string;
      student_name: string;
      usn: string;
      proctor_id: string;
      last_activity_ist: string;
    }>(
      `SELECT s.user_id AS student_id, s.full_name AS student_name, s.usn, s.proctor_id,
              TO_CHAR(
                GREATEST(
                  COALESCE(st.last_active_date, '1970-01-01'::date),
                  COALESCE((SELECT MAX((c.uploaded_at AT TIME ZONE 'Asia/Kolkata')::date) FROM certificates c WHERE c.student_id = s.user_id), '1970-01-01'::date),
                  COALESCE((u.last_login AT TIME ZONE 'Asia/Kolkata')::date, '1970-01-01'::date),
                  (u.created_at AT TIME ZONE 'Asia/Kolkata')::date
                ),
                'YYYY-MM-DD'
              ) AS last_activity_ist
       FROM students s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN streaks st ON st.student_id = s.user_id
       WHERE u.status = 'active' AND s.proctor_id IS NOT NULL`,
    );

    let alertsCreated = 0;
    for (const row of res.rows) {
      const inactiveDays = daysBetweenIstDates(row.last_activity_ist, todayIst);
      if (inactiveDays >= thresholdDays) {
        const created = await this.notifications.create({
          recipientId: row.proctor_id,
          type: 'proctor_alert',
          title: `Inactive proctee: ${row.student_name} (${row.usn})`,
          body: `${row.student_name} has had no recorded coding, certificate, or login activity since ${row.last_activity_ist} (${inactiveDays} days).`,
          referenceId: row.student_id,
          inactivityPeriodKey: `inactive:${row.last_activity_ist}`,
        });
        if (created) alertsCreated += 1;
      }
    }

    return alertsCreated;
  }
}
