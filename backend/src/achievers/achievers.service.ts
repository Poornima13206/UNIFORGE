import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../auth/auth.types';
import { ExportsService } from '../common/services/exports.service';
import { PLATFORM_CONFIG } from '../config/platform.config';
import { DatabaseService } from '../database/database.service';
import { calculatePoints } from '../leaderboards/leaderboard.scoring';

export class ShortlistStudentDto {
  @IsString()
  academicYear!: string;

  @IsIn(['achievers_meet', 'best_outgoing'])
  listType!: 'achievers_meet' | 'best_outgoing';

  @IsUUID()
  studentId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class FinalizeListDto {
  @IsString()
  academicYear!: string;

  @IsIn(['achievers_meet', 'best_outgoing'])
  listType!: 'achievers_meet' | 'best_outgoing';

  @IsDateString()
  cutoffDate!: string;
}

export interface BestOutgoingBreakdown {
  studentId: string;
  fullName: string;
  usn: string;
  branch: string;
  batch: number;
  shortlisted: boolean;
  certificatesScore: number;
  codingScore: number;
  projectsScore: number;
  placementReadinessScore: number | null;
  totalScore: number;
  provisional: boolean;
  missingComponents: string[];
}

export function computeBestOutgoingScore(params: {
  certificatesScore: number; // 0..100
  codingScore: number; // 0..100
  projectsScore: number; // 0..100
  placementReadinessScore: number | null; // 0..100 or null before Phase 4/5
}): { totalScore: number; provisional: boolean; missingComponents: string[] } {
  const weights = PLATFORM_CONFIG.compositeWeights.bestOutgoing;
  const available: Array<{ value: number; weight: number }> = [
    { value: params.certificatesScore, weight: weights.certificates },
    { value: params.codingScore, weight: weights.coding },
    { value: params.projectsScore, weight: weights.projects },
  ];
  const missingComponents: string[] = [];

  if (params.placementReadinessScore !== null) {
    available.push({ value: params.placementReadinessScore, weight: weights.placementReadiness });
  } else {
    missingComponents.push('placement_readiness');
  }

  const totalWeight = available.reduce((sum, item) => sum + item.weight, 0);
  const weightedSum = available.reduce(
    (sum, item) => sum + item.value * (item.weight / totalWeight),
    0,
  );

  return {
    totalScore: Math.round(weightedSum * 100) / 100,
    provisional: missingComponents.length > 0,
    missingComponents,
  };
}

@Injectable()
export class AchieversService {
  constructor(
    private readonly db: DatabaseService,
    private readonly exportsService: ExportsService,
    private readonly auditService: AuditService,
  ) {}

  async listVerifiedAchievements(
    actor: AuthUser,
    filters: { academicYear?: string; category?: string; level?: string },
  ) {
    this.assertHodOrAdmin(actor);

    const params: unknown[] = [];
    const conditions: string[] = [
      `c.status = 'approved'`,
      `c.submission_type = 'certificate'`,
      `u.status = 'active'`,
    ];

    if (actor.role === 'faculty') {
      const facDept = await this.getFacultyDepartmentId(actor.userId);
      params.push(facDept);
      conditions.push(`s.department_id = $${params.length}`);
    }
    if (filters.academicYear) {
      params.push(filters.academicYear);
      conditions.push(`c.academic_year = $${params.length}`);
    }
    if (filters.category) {
      params.push(filters.category);
      conditions.push(`c.category = $${params.length}`);
    }
    if (filters.level) {
      params.push(filters.level);
      conditions.push(`c.level = $${params.length}`);
    }

    const res = await this.db.query(
      `SELECT c.id, c.title, c.category, c.level, c.result, TO_CHAR(c.issue_date, 'YYYY-MM-DD') AS issue_date,
              c.academic_year, s.user_id AS student_id, s.full_name AS student_name, s.usn,
              d.code AS branch, s.year, s.batch,
              EXISTS (
                SELECT 1 FROM achievers_shortlists sh
                WHERE sh.student_id = s.user_id AND sh.academic_year = c.academic_year AND sh.list_type = 'achievers_meet'
              ) AS shortlisted
       FROM certificates c
       JOIN students s ON s.user_id = c.student_id
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY c.academic_year DESC, c.issue_date DESC`,
      params,
    );

    return res.rows;
  }

  async shortlistStudent(actor: AuthUser, dto: ShortlistStudentDto) {
    this.assertHodOrAdmin(actor);
    await this.assertNotLocked(dto.academicYear, dto.listType);

    const stuRes = await this.db.query<{ user_id: string; department_id: string }>(
      `SELECT s.user_id, s.department_id FROM students s JOIN users u ON u.id = s.user_id WHERE s.user_id = $1 AND u.status = 'active'`,
      [dto.studentId],
    );
    const student = stuRes.rows[0];
    if (!student) {
      throw new NotFoundException('Student not found');
    }

    let shortlistedByFacultyId = actor.userId;
    if (actor.role === 'faculty') {
      const facDept = await this.getFacultyDepartmentId(actor.userId);
      if (facDept !== student.department_id) {
        throw new ForbiddenException('HOD can only shortlist students in their own department');
      }
    } else {
      // Admin shortlisting: attribute to student's proctor or first HOD in department if needed
      const facRes = await this.db.query<{ user_id: string }>(
        `SELECT user_id FROM faculty WHERE department_id = $1 LIMIT 1`,
        [student.department_id],
      );
      if (!facRes.rows[0]) {
        throw new UnprocessableEntityException('No faculty member exists in student department');
      }
      shortlistedByFacultyId = facRes.rows[0].user_id;
    }

    await this.db.query(
      `INSERT INTO achievers_shortlists (academic_year, list_type, student_id, department_id, shortlisted_by, notes)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (academic_year, list_type, student_id)
       DO UPDATE SET notes = EXCLUDED.notes`,
      [
        dto.academicYear,
        dto.listType,
        dto.studentId,
        student.department_id,
        shortlistedByFacultyId,
        dto.notes?.trim() ?? null,
      ],
    );

    await this.auditService.log({
      actorId: actor.userId,
      action: 'shortlist_achiever',
      entity: 'achievers_shortlists',
      entityId: dto.studentId,
      metadata: { academicYear: dto.academicYear, listType: dto.listType },
    });

    return { shortlisted: true };
  }

  async getBestOutgoingScores(
    actor: AuthUser,
    academicYear: string,
    includeAllYears = false,
  ): Promise<{
    academicYear: string;
    lockState: { isLocked: boolean; cutoffDate: string | null; finalizedAt: string | null };
    candidates: BestOutgoingBreakdown[];
  }> {
    this.assertHodOrAdmin(actor);

    const params: unknown[] = [];
    const conditions: string[] = [`u.status = 'active'`];
    if (!includeAllYears) {
      conditions.push(`s.year = 4`);
    }
    if (actor.role === 'faculty') {
      const facDept = await this.getFacultyDepartmentId(actor.userId);
      params.push(facDept);
      conditions.push(`s.department_id = $${params.length}`);
    }

    const studentsRes = await this.db.query<{
      user_id: string;
      full_name: string;
      usn: string;
      branch: string;
      batch: number;
      public_repos: number | null;
      total_commits: number | null;
    }>(
      `SELECT s.user_id, s.full_name, s.usn, d.code AS branch, s.batch,
              gs.public_repos, gs.total_commits
       FROM students s
       JOIN users u ON u.id = s.user_id
       JOIN departments d ON d.id = s.department_id
       LEFT JOIN github_stats gs ON gs.student_id = s.user_id
       WHERE ${conditions.join(' AND ')}`,
      params,
    );

    // Check if Phase 4 readiness_scores table exists yet (optional integration)
    const readinessTableRes = await this.db.query<{ exists: boolean }>(
      `SELECT to_regclass('public.readiness_scores') IS NOT NULL AS exists`,
    );
    const hasReadinessTable = Boolean(readinessTableRes.rows[0]?.exists);

    const candidates: BestOutgoingBreakdown[] = [];

    for (const stu of studentsRes.rows) {
      const [certsRes, snapRes, shortlistRes] = await Promise.all([
        this.db.query<{ level: string; result: string }>(
          `SELECT level, result FROM certificates
           WHERE student_id = $1 AND status = 'approved' AND submission_type = 'certificate'`,
          [stu.user_id],
        ),
        this.db.query<{ easy_count: number; medium_count: number; hard_count: number }>(
          `SELECT easy_count, medium_count, hard_count FROM leetcode_snapshots
           WHERE student_id = $1 ORDER BY snapshot_date DESC LIMIT 1`,
          [stu.user_id],
        ),
        this.db.query(
          `SELECT 1 FROM achievers_shortlists
           WHERE academic_year = $1 AND list_type = 'best_outgoing' AND student_id = $2`,
          [academicYear, stu.user_id],
        ),
      ]);

      let rawCertPts = 0;
      for (const c of certsRes.rows) {
        const base =
          PLATFORM_CONFIG.compositeWeights.certificateLevelPoints[
            c.level as keyof typeof PLATFORM_CONFIG.compositeWeights.certificateLevelPoints
          ] ?? 10;
        const mult =
          PLATFORM_CONFIG.compositeWeights.certificateResultMultiplier[
            c.result as keyof typeof PLATFORM_CONFIG.compositeWeights.certificateResultMultiplier
          ] ?? 1;
        rawCertPts += base * mult;
      }
      const certificatesScore = Math.min(100, Math.round(rawCertPts));

      const snap = snapRes.rows[0];
      const rawCoding = snap
        ? calculatePoints({
            easy: snap.easy_count,
            medium: snap.medium_count,
            hard: snap.hard_count,
          })
        : 0;
      const codingScore = Math.min(100, Math.round((rawCoding / 250) * 100));

      const projectPoints = (stu.public_repos ?? 0) * 15 + Math.min(40, stu.total_commits ?? 0);
      const projectsScore = Math.min(100, projectPoints);

      let placementReadinessScore: number | null = null;
      if (hasReadinessTable) {
        const rRes = await this.db.query<{ total_score: number }>(
          `SELECT total_score FROM readiness_scores WHERE student_id = $1`,
          [stu.user_id],
        );
        if (rRes.rows[0]) {
          placementReadinessScore = Number(rRes.rows[0].total_score);
        }
      }

      const composite = computeBestOutgoingScore({
        certificatesScore,
        codingScore,
        projectsScore,
        placementReadinessScore,
      });

      candidates.push({
        studentId: stu.user_id,
        fullName: stu.full_name,
        usn: stu.usn,
        branch: stu.branch,
        batch: stu.batch,
        shortlisted: shortlistRes.rows.length > 0,
        certificatesScore,
        codingScore,
        projectsScore,
        placementReadinessScore,
        ...composite,
      });
    }

    candidates.sort((a, b) => b.totalScore - a.totalScore);

    const lockRes = await this.db.query<{
      is_locked: boolean;
      cutoff_date: string;
      finalized_at: string | null;
    }>(
      `SELECT is_locked, TO_CHAR(cutoff_date, 'YYYY-MM-DD') AS cutoff_date, finalized_at
       FROM achievers_finalizations
       WHERE academic_year = $1 AND list_type = 'best_outgoing'`,
      [academicYear],
    );

    return {
      academicYear,
      lockState: {
        isLocked: Boolean(lockRes.rows[0]?.is_locked),
        cutoffDate: lockRes.rows[0]?.cutoff_date ?? null,
        finalizedAt: lockRes.rows[0]?.finalized_at ?? null,
      },
      candidates,
    };
  }

  async finalizeList(adminId: string, dto: FinalizeListDto) {
    await this.assertNotLocked(dto.academicYear, dto.listType);

    const snapshot =
      dto.listType === 'best_outgoing'
        ? await this.getBestOutgoingScores(
            {
              userId: adminId,
              email: '',
              role: 'admin',
              hodFlag: false,
              permissions: [],
            },
            dto.academicYear,
            true,
          )
        : await this.listVerifiedAchievements(
            {
              userId: adminId,
              email: '',
              role: 'admin',
              hodFlag: false,
              permissions: [],
            },
            { academicYear: dto.academicYear },
          );

    await this.db.query(
      `INSERT INTO achievers_finalizations (academic_year, list_type, cutoff_date, is_locked, finalized_by, finalized_at, snapshot_data)
       VALUES ($1, $2, $3::date, TRUE, $4, NOW(), $5)
       ON CONFLICT (academic_year, list_type)
       DO UPDATE SET cutoff_date = EXCLUDED.cutoff_date,
                     is_locked = TRUE,
                     finalized_by = EXCLUDED.finalized_by,
                     finalized_at = NOW(),
                     snapshot_data = EXCLUDED.snapshot_data`,
      [
        dto.academicYear,
        dto.listType,
        dto.cutoffDate.slice(0, 10),
        adminId,
        JSON.stringify(snapshot),
      ],
    );

    await this.auditService.log({
      actorId: adminId,
      action: 'finalize_achievers_list',
      entity: 'achievers_finalizations',
      metadata: {
        academicYear: dto.academicYear,
        listType: dto.listType,
        cutoffDate: dto.cutoffDate,
      },
    });

    return { locked: true, academicYear: dto.academicYear, listType: dto.listType };
  }

  async exportList(
    actor: AuthUser,
    params: {
      listType: 'achievers_meet' | 'best_outgoing';
      format: 'excel' | 'pdf';
      academicYear: string;
      category?: string;
      level?: string;
    },
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    this.assertHodOrAdmin(actor);

    if (params.listType === 'best_outgoing') {
      const data = await this.getBestOutgoingScores(actor, params.academicYear, true);
      if (params.format === 'excel') {
        const buffer = await this.exportsService.buildExcelBuffer(
          'Best Outgoing',
          [
            { header: 'USN', key: 'usn', width: 16 },
            { header: 'Name', key: 'fullName', width: 24 },
            { header: 'Branch', key: 'branch', width: 10 },
            { header: 'Certificates', key: 'certificatesScore', width: 14 },
            { header: 'Coding', key: 'codingScore', width: 12 },
            { header: 'Projects', key: 'projectsScore', width: 12 },
            { header: 'Readiness', key: 'placementReadinessScore', width: 12 },
            { header: 'Total Score', key: 'totalScore', width: 14 },
            { header: 'Shortlisted', key: 'shortlisted', width: 12 },
          ],
          data.candidates.map((c) => ({
            usn: c.usn,
            fullName: c.fullName,
            branch: c.branch,
            certificatesScore: c.certificatesScore,
            codingScore: c.codingScore,
            projectsScore: c.projectsScore,
            placementReadinessScore: c.placementReadinessScore ?? 'Pending',
            totalScore: c.totalScore,
            shortlisted: c.shortlisted ? 'Yes' : 'No',
          })),
        );
        return {
          buffer,
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          filename: `best-outgoing-${params.academicYear}.xlsx`,
        };
      }

      const buffer = await this.exportsService.buildPdfBuffer({
        title: `Best Outgoing Student Scores — AY ${params.academicYear}`,
        subtitle: `Locked: ${data.lockState.isLocked ? 'Yes' : 'No'}`,
        sections: [
          {
            heading: 'Candidate Score Breakdown',
            lines: data.candidates.map(
              (c, i) =>
                `${i + 1}. ${c.fullName} (${c.usn}, ${c.branch}) — Total: ${c.totalScore} | Cert: ${c.certificatesScore}, Coding: ${c.codingScore}, Projects: ${c.projectsScore}, Readiness: ${c.placementReadinessScore ?? 'Pending'}`,
            ),
          },
        ],
      });
      return {
        buffer,
        mimeType: 'application/pdf',
        filename: `best-outgoing-${params.academicYear}.pdf`,
      };
    }

    const rows = (await this.listVerifiedAchievements(actor, {
      academicYear: params.academicYear,
      category: params.category,
      level: params.level,
    })) as Array<{
      usn: string;
      student_name: string;
      branch: string;
      title: string;
      category: string;
      level: string;
      result: string;
      academic_year: string;
    }>;

    if (params.format === 'excel') {
      const buffer = await this.exportsService.buildExcelBuffer(
        'Achievers Meet',
        [
          { header: 'USN', key: 'usn', width: 16 },
          { header: 'Student', key: 'student_name', width: 24 },
          { header: 'Branch', key: 'branch', width: 10 },
          { header: 'Achievement', key: 'title', width: 30 },
          { header: 'Category', key: 'category', width: 14 },
          { header: 'Level', key: 'level', width: 14 },
          { header: 'Result', key: 'result', width: 14 },
          { header: 'Academic Year', key: 'academic_year', width: 14 },
        ],
        rows,
      );
      return {
        buffer,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `achievers-meet-${params.academicYear}.xlsx`,
      };
    }

    const buffer = await this.exportsService.buildPdfBuffer({
      title: `Achievers Meet Verified List — AY ${params.academicYear}`,
      sections: [
        {
          heading: 'Verified Achievements',
          lines:
            rows.length === 0
              ? ['No verified achievements matched the selected filters.']
              : rows.map(
                  (r, idx) =>
                    `${idx + 1}. ${r.student_name} (${r.usn}, ${r.branch}) — ${r.title} [${r.category} / ${r.level} / ${r.result}]`,
                ),
        },
      ],
    });
    return {
      buffer,
      mimeType: 'application/pdf',
      filename: `achievers-meet-${params.academicYear}.pdf`,
    };
  }

  private assertHodOrAdmin(actor: AuthUser) {
    if (actor.role === 'admin') return;
    if (actor.role === 'faculty' && actor.hodFlag) return;
    if (actor.permissions?.includes('achievers_committee')) return;
    throw new ForbiddenException(
      'HOD flag, Achievers Committee permission, or Admin role is required',
    );
  }

  private async getFacultyDepartmentId(facultyId: string): Promise<string> {
    const res = await this.db.query<{ department_id: string }>(
      `SELECT department_id FROM faculty WHERE user_id = $1`,
      [facultyId],
    );
    if (!res.rows[0]) {
      throw new ForbiddenException('Faculty department not found');
    }
    return res.rows[0].department_id;
  }

  private async assertNotLocked(academicYear: string, listType: string) {
    const res = await this.db.query<{ is_locked: boolean; cutoff_date: string }>(
      `SELECT is_locked, TO_CHAR(cutoff_date, 'YYYY-MM-DD') AS cutoff_date
       FROM achievers_finalizations
       WHERE academic_year = $1 AND list_type = $2`,
      [academicYear, listType],
    );
    const row = res.rows[0];
    if (row?.is_locked) {
      throw new ForbiddenException(
        `The ${listType} list for ${academicYear} is locked (cut-off ${row.cutoff_date}) and cannot be modified`,
      );
    }
  }
}
